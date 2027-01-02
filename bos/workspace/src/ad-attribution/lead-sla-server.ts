// Server handlers for Marketing Lead Attribution, Lead Assignment & First-Response SLA,
// and Seller EOD / Channel Attribution reports.
// Enforces strict server-side authentication, RBAC walls (owner/manager/marketing = team + assign;
// seller = own leads & own SLA only; viewer/guest/agent = 403), cost-blind gating, and zero PII leakage.
import { isOwner, works } from '../base/line.ts'
import { newId, type Advert, type Change, type Order, type Person, type Thread, type Turn } from '../base/model.ts'
import type { ScopedFiles, ServerHere } from '../base/server-kind.ts'
import { ledBy } from '../base/teams.ts'
import { returned, sumOf } from '../order-rules/api.ts'
import { seesCosts } from '../profit/door.ts'
import { closedTo, limitsOf } from '../roles/api.ts'
import { emptyAdSpendLedger, ingestAdSpendRows } from './ingestion.ts'
import {
  DEFAULT_SLA_MINUTES,
  applyLeadAssignment,
  applyLeadFirstReply,
  assertSlaMinutes,
  buildLeadEodSlaReport,
  containsContactPii,
  normalizeAttributionChannel,
  parseUtmAttribution,
  sanitizeAttributionToken,
  sanitizeLeadDisplayLabel,
  touchesFromWorkspaceCame,
  type AttributionMode,
  type ChannelAttributionRow,
  type EvaluatedLead,
  type LeadAssignmentState,
  type LeadAttributionTouch,
  type LeadEodSlaReport,
  type LeadRecordInput,
  type SellerEodRow,
} from './lead-sla.ts'
import { AD_CHANNELS, AdAttributionError, type AdChannel, type AdSpendRowInput } from './model.ts'

const STATE_KEY = 'state.json'
const MAX_STORED_LEADS = 5_000
const AD_CHANNEL_SET = new Set<string>(AD_CHANNELS)

export type LeadSlaScope = 'team' | 'own' | 'denied'

export interface LeadSlaAccess {
  readonly scope: LeadSlaScope
  readonly canAssign: boolean
  readonly canSeeSpend: boolean
}

export interface CapturedLeadEntry {
  readonly leadId: string
  readonly threadId?: string
  readonly customerId?: string
  readonly displayLabel: string
  readonly createdAtIso: string
  readonly firstTouch?: LeadAttributionTouch | null
  readonly lastTouch?: LeadAttributionTouch | null
}

interface StoredLeadSlaState {
  version: 1
  assignments: Record<string, LeadAssignmentState>
  captured: Record<string, CapturedLeadEntry>
}

export interface SerializedEvaluatedLead extends Omit<EvaluatedLead, 'attributedRevenueMinor'> {
  readonly attributedRevenueMinor: number
  readonly assignedToName: string | null
}

export interface SerializedSellerEodRow extends Omit<SellerEodRow, 'attributedRevenueMinor'> {
  readonly sellerName: string
  readonly attributedRevenueMinor: number
}

export interface SerializedChannelRow
  extends Omit<ChannelAttributionRow, 'attributedRevenueMinor' | 'spendMinor' | 'roasBps' | 'cpaMinor'> {
  readonly attributedRevenueMinor: number
  readonly spendMinor?: number
  readonly roasBps?: number | null
  readonly cpaMinor?: number | null
}

export interface LeadSlaApiResponse {
  readonly scope: 'team' | 'own'
  readonly canAssign: boolean
  readonly canSeeSpend: boolean
  readonly evaluatedAtIso: string
  readonly fromDate: string | null
  readonly toDate: string | null
  readonly attributionMode: AttributionMode
  readonly currency: string | null
  readonly sellers: readonly { readonly id: string; readonly name: string }[]
  readonly leads: readonly SerializedEvaluatedLead[]
  readonly bySeller: readonly SerializedSellerEodRow[]
  readonly byChannel: readonly SerializedChannelRow[]
  readonly totals: {
    readonly totalLeads: number
    readonly assignedLeads: number
    readonly unassignedLeads: number
    readonly repliedWithinSla: number
    readonly slaAtRisk: number
    readonly slaBreached: number
    readonly uncontactedCount: number
    readonly slaHitRateBps: number | null
    readonly medianResponseSec: number | null
    readonly ordersClosed: number
    readonly conversionRateBps: number | null
    readonly attributedRevenueMinor: number
    readonly totalSpendMinor?: number
  }
}

const reply = (data: object, status = 200) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store' } })

function minorToSafeInt(value: bigint): number {
  const n = Number(value)
  if (!Number.isSafeInteger(n)) {
    throw new AdAttributionError('INVALID_MONEY', `integer minor amount ${value.toString()} exceeds safe JSON integer range`)
  }
  return n
}

/**
 * Evaluates server-side RBAC for Lead Attribution + Seller EOD/SLA endpoints.
 * - Owner, Deputy, Manager (team lead with change rights), Marketing editor: `team` + `canAssign: true`.
 * - Marketing reader (`parts.marketing.sees === 'all'`): `team` + `canAssign: false`.
 * - Seller (`parts.orders` or `parts.customers` visible, or active unroled member): `own` + `canAssign: false`.
 * - Viewer with no marketing/orders/customers parts, guest, agent, departed: `denied` (403).
 * - Spend/ROAS/CPA visibility (`canSeeSpend`): strictly `team` AND `seesCosts` AND (`isOwner` or `!house.costClosed`).
 */
export function resolveLeadSlaAccess(here: ServerHere, me: Person | undefined): LeadSlaAccess {
  if (!me || !works(me) || me.agent || me.access === 'guest') {
    return { scope: 'denied', canAssign: false, canSeeSpend: false }
  }
  const house = here.one('house', 'house')
  if (isOwner(me)) {
    return { scope: 'team', canAssign: true, canSeeSpend: true }
  }

  const limits = limitsOf(here, me)
  const roles = limits.flatMap((limit) => limit.roles)
  const hasExplicitRoles = (me.roles?.length ?? 0) > 0

  if (hasExplicitRoles && roles.length === 0) {
    return { scope: 'denied', canAssign: false, canSeeSpend: false }
  }

  const isDeputy = roles.some((role) => Boolean(role.deputy))
  const hasMarketingEdit = roles.some(
    (role) => role.parts.marketing?.sees === 'all' && Boolean(role.parts.marketing?.change),
  )
  const hasMarketingRead =
    roles.some((role) => role.parts.marketing?.sees === 'all') && !closedTo(here, me).has('adverts')
  const isManager =
    ledBy(here, me.id).size > 0 &&
    roles.some((role) =>
      Boolean(role.parts.orders?.change || role.parts.customers?.change || role.parts.marketing?.change),
    )

  const canAssign = isDeputy || hasMarketingEdit || isManager
  const canViewTeam = canAssign || hasMarketingRead

  if (canViewTeam) {
    const canSeeSpend = !house?.costClosed && seesCosts(here, me.id)
    return { scope: 'team', canAssign, canSeeSpend }
  }

  const hasSellerParts =
    !hasExplicitRoles ||
    roles.some(
      (role) =>
        (role.parts.orders?.sees !== undefined && role.parts.orders.sees !== 'none') ||
        (role.parts.customers?.sees !== undefined && role.parts.customers.sees !== 'none'),
    )

  if (hasSellerParts) {
    return { scope: 'own', canAssign: false, canSeeSpend: false }
  }

  return { scope: 'denied', canAssign: false, canSeeSpend: false }
}

export function canAssignLeads(here: ServerHere, me: Person | undefined): boolean {
  return resolveLeadSlaAccess(here, me).canAssign
}

async function readState(files: ScopedFiles | undefined): Promise<StoredLeadSlaState> {
  if (!files) return { version: 1, assignments: {}, captured: {} }
  const raw = await files.get(STATE_KEY)
  if (!raw) return { version: 1, assignments: {}, captured: {} }
  try {
    const parsed = JSON.parse(new TextDecoder().decode(raw.bytes)) as Partial<StoredLeadSlaState>
    return {
      version: 1,
      assignments: parsed.assignments && typeof parsed.assignments === 'object' ? parsed.assignments : {},
      captured: parsed.captured && typeof parsed.captured === 'object' ? parsed.captured : {},
    }
  } catch {
    return { version: 1, assignments: {}, captured: {} }
  }
}

async function writeState(files: ScopedFiles | undefined, by: string, state: StoredLeadSlaState): Promise<void> {
  if (!files) return
  // Bound stored history to MAX_STORED_LEADS newest entries.
  const capturedEntries = Object.entries(state.captured)
  if (capturedEntries.length > MAX_STORED_LEADS) {
    capturedEntries.sort(([, a], [, b]) => b.createdAtIso.localeCompare(a.createdAtIso))
    state.captured = Object.fromEntries(capturedEntries.slice(0, MAX_STORED_LEADS))
  }
  const bytes = new TextEncoder().encode(JSON.stringify(state))
  await files.put(STATE_KEY, { bytes, type: 'application/json', by })
}

function buildSpendLedgerFromAdverts(
  adverts: readonly Advert[],
  currency: string,
  nowIso: string,
) {
  const rows: AdSpendRowInput[] = []
  for (const advert of adverts) {
    if (advert.off || advert.currency !== currency) continue
    const normalized = normalizeAttributionChannel(advert.net)
    if (!AD_CHANNEL_SET.has(normalized)) continue
    const channel = normalized as AdChannel
    const campaignId = sanitizeAttributionToken(advert.name, 120) ?? advert.id
    for (const day of advert.days) {
      if (!day.day || !Number.isSafeInteger(day.spent) || day.spent < 0) continue
      rows.push({
        channel,
        date: day.day,
        campaignId,
        adId: advert.id,
        spendMinor: BigInt(day.spent),
        currency,
      })
    }
  }
  if (!rows.length) return emptyAdSpendLedger()
  return ingestAdSpendRows(emptyAdSpendLedger(), rows, { ingestedAtIso: nowIso }).state
}

function firstOutboundTurnMs(turns: readonly Turn[], threadId: string, afterMs: number): number | null {
  let earliest: number | null = null
  for (const turn of turns) {
    if (turn.thread !== threadId || turn.way !== 'out') continue
    if (turn.at < afterMs) continue
    if (earliest === null || turn.at < earliest) earliest = turn.at
  }
  return earliest
}

function settledOrderNetMinor(order: Order): bigint {
  const gross = sumOf(order).net
  const back = returned(order).net
  const net = Math.max(0, gross - back)
  return BigInt(net)
}

function findConvertedOrder(
  orders: readonly Order[],
  currency: string,
  threadId: string | undefined,
  customerId: string | undefined,
  createdAtMs: number,
): { orderId: string; convertedAtIso: string; revenueMinor: bigint } | null {
  let best: { orderId: string; at: number; revenueMinor: bigint } | null = null
  for (const order of orders) {
    if (order.state !== 'over' || order.currency !== currency) continue
    const matchesThread = Boolean(threadId && (order.thread === threadId || order.placed?.thread === threadId))
    const matchesCustomer = Boolean(!matchesThread && customerId && order.row === customerId && order.at >= createdAtMs)
    if (!matchesThread && !matchesCustomer) continue
    const revenueMinor = settledOrderNetMinor(order)
    if (revenueMinor <= 0n) continue
    const overStep = order.steps.findLast((step) => step.to === 'over')
    const at = overStep?.at ?? order.at
    if (!best || at < best.at || (at === best.at && order.id < best.orderId)) {
      best = { orderId: order.id, at, revenueMinor }
    }
  }
  if (!best) return null
  return {
    orderId: best.orderId,
    convertedAtIso: new Date(best.at).toISOString(),
    revenueMinor: best.revenueMinor,
  }
}

function collectLeads(
  here: ServerHere,
  state: StoredLeadSlaState,
  currency: string,
): LeadRecordInput[] {
  const threads = here.all('thread')
  const turns = here.all('turn')
  const orders = here.all('order')
  const out: LeadRecordInput[] = []
  const seen = new Set<string>()

  for (const thread of threads) {
    if (thread.unwanted) continue
    seen.add(thread.id)
    const saved = state.assignments[thread.id]
    const createdAtMs = thread.made || thread.at
    const createdAtIso = new Date(createdAtMs).toISOString()
    const { firstTouch, lastTouch } = touchesFromWorkspaceCame(thread.came)
    const assignedTo = saved?.assignedTo ?? thread.whose ?? null
    const assignedBy = saved?.assignedBy ?? null
    const assignedAtIso = saved?.assignedAtIso ?? (assignedTo ? createdAtIso : null)
    const startMs = assignedAtIso ? Math.max(createdAtMs, Date.parse(assignedAtIso)) : createdAtMs

    const turnReplyMs = firstOutboundTurnMs(turns, thread.id, startMs)
    const savedReplyMs = saved?.firstReplyAtIso ? Date.parse(saved.firstReplyAtIso) : null
    let firstReplyAtIso: string | null = null
    if (turnReplyMs !== null && savedReplyMs !== null) {
      firstReplyAtIso = new Date(Math.min(turnReplyMs, savedReplyMs)).toISOString()
    } else if (turnReplyMs !== null) {
      firstReplyAtIso = new Date(turnReplyMs).toISOString()
    } else if (savedReplyMs !== null && Number.isFinite(savedReplyMs)) {
      firstReplyAtIso = saved!.firstReplyAtIso
    }

    const conversion = findConvertedOrder(orders, currency, thread.id, thread.row, createdAtMs)

    out.push({
      leadId: thread.id,
      threadId: thread.id,
      ...(thread.row ? { customerId: thread.row } : {}),
      displayLabel: sanitizeLeadDisplayLabel(thread.who.name, thread.id),
      createdAtIso,
      firstTouch,
      lastTouch,
      assignedTo,
      assignedBy,
      assignedAtIso,
      firstReplyAtIso,
      slaMinutes: saved?.slaMinutes ?? DEFAULT_SLA_MINUTES,
      convertedOrderId: conversion?.orderId ?? null,
      convertedAtIso: conversion?.convertedAtIso ?? null,
      attributedRevenueMinor: conversion?.revenueMinor ?? 0n,
      currency,
    })
  }

  for (const captured of Object.values(state.captured)) {
    if (seen.has(captured.leadId)) continue
    seen.add(captured.leadId)
    const saved = state.assignments[captured.leadId]
    const createdAtMs = Date.parse(captured.createdAtIso)
    const conversion = findConvertedOrder(
      orders,
      currency,
      captured.threadId,
      captured.customerId,
      Number.isFinite(createdAtMs) ? createdAtMs : 0,
    )
    out.push({
      leadId: captured.leadId,
      ...(captured.threadId ? { threadId: captured.threadId } : {}),
      ...(captured.customerId ? { customerId: captured.customerId } : {}),
      displayLabel: sanitizeLeadDisplayLabel(captured.displayLabel, captured.leadId),
      createdAtIso: captured.createdAtIso,
      firstTouch: captured.firstTouch ?? null,
      lastTouch: captured.lastTouch ?? null,
      assignedTo: saved?.assignedTo ?? null,
      assignedBy: saved?.assignedBy ?? null,
      assignedAtIso: saved?.assignedAtIso ?? null,
      firstReplyAtIso: saved?.firstReplyAtIso ?? null,
      slaMinutes: saved?.slaMinutes ?? DEFAULT_SLA_MINUTES,
      convertedOrderId: conversion?.orderId ?? null,
      convertedAtIso: conversion?.convertedAtIso ?? null,
      attributedRevenueMinor: conversion?.revenueMinor ?? 0n,
      currency,
    })
  }

  return out
}

function safePersonName(person: Person | undefined, fallbackId: string): string {
  if (!person) return fallbackId
  const name = sanitizeAttributionToken(person.name, 60)
  return name && !containsContactPii(name) ? name : person.id
}

function serializeReport(
  report: LeadEodSlaReport,
  access: LeadSlaAccess,
  peopleById: ReadonlyMap<string, Person>,
  assignableSellers: readonly { readonly id: string; readonly name: string }[],
): LeadSlaApiResponse {
  return {
    scope: access.scope as 'team' | 'own',
    canAssign: access.canAssign,
    canSeeSpend: access.canSeeSpend,
    evaluatedAtIso: report.evaluatedAtIso,
    fromDate: report.fromDate,
    toDate: report.toDate,
    attributionMode: report.attributionMode,
    currency: report.currency,
    sellers: assignableSellers,
    leads: report.leads.map((lead) => ({
      ...lead,
      attributedRevenueMinor: minorToSafeInt(lead.attributedRevenueMinor),
      assignedToName: lead.assignedTo ? safePersonName(peopleById.get(lead.assignedTo), lead.assignedTo) : null,
    })),
    bySeller: report.bySeller.map((row) => ({
      ...row,
      sellerName: safePersonName(peopleById.get(row.sellerId), row.sellerId),
      attributedRevenueMinor: minorToSafeInt(row.attributedRevenueMinor),
    })),
    byChannel: report.byChannel.map((row) => ({
      channel: row.channel,
      campaignId: row.campaignId,
      leadsCount: row.leadsCount,
      assignedCount: row.assignedCount,
      unassignedCount: row.unassignedCount,
      repliedWithinSla: row.repliedWithinSla,
      slaBreached: row.slaBreached,
      ordersClosed: row.ordersClosed,
      conversionRateBps: row.conversionRateBps,
      attributedRevenueMinor: minorToSafeInt(row.attributedRevenueMinor),
      ...(access.canSeeSpend && row.spendMinor !== undefined
        ? {
            spendMinor: minorToSafeInt(row.spendMinor),
            roasBps: row.roasBps === null || row.roasBps === undefined ? null : minorToSafeInt(row.roasBps),
            cpaMinor: row.cpaMinor === null || row.cpaMinor === undefined ? null : minorToSafeInt(row.cpaMinor),
          }
        : {}),
    })),
    totals: {
      totalLeads: report.totals.totalLeads,
      assignedLeads: report.totals.assignedLeads,
      unassignedLeads: report.totals.unassignedLeads,
      repliedWithinSla: report.totals.repliedWithinSla,
      slaAtRisk: report.totals.slaAtRisk,
      slaBreached: report.totals.slaBreached,
      uncontactedCount: report.totals.uncontactedCount,
      slaHitRateBps: report.totals.slaHitRateBps,
      medianResponseSec: report.totals.medianResponseSec,
      ordersClosed: report.totals.ordersClosed,
      conversionRateBps: report.totals.conversionRateBps,
      attributedRevenueMinor: minorToSafeInt(report.totals.attributedRevenueMinor),
      ...(access.canSeeSpend && report.totals.totalSpendMinor !== undefined
        ? { totalSpendMinor: minorToSafeInt(report.totals.totalSpendMinor) }
        : {}),
    },
  }
}

/**
 * `GET /modules/marketing/lead-sla`
 * Returns Seller EOD / SLA metrics, lead assignment states, and channel attribution rollups.
 */
export async function getLeadSlaReport(
  here: ServerHere,
  who: string,
  query: URLSearchParams,
  files: ScopedFiles | undefined,
  options?: { nowIso?: string },
): Promise<Response> {
  const me = here.one('person', who)
  const access = resolveLeadSlaAccess(here, me)
  if (access.scope === 'denied' || !me) {
    return reply({ ok: false, error: 'forbidden' }, 403)
  }

  const requestedSeller = query.get('seller')?.trim() || undefined
  if (access.scope === 'own' && requestedSeller && requestedSeller !== me.id) {
    return reply({ ok: false, error: 'forbidden_seller_scope' }, 403)
  }

  const fromDate = query.get('from')?.trim() || undefined
  const toDate = query.get('to')?.trim() || undefined
  const channelFilter = query.get('channel')?.trim() || undefined
  const modeRaw = query.get('mode')?.trim() || 'last_touch'
  if (modeRaw !== 'first_touch' && modeRaw !== 'last_touch') {
    return reply({ ok: false, error: 'invalid_mode' }, 400)
  }

  const nowIso = options?.nowIso ?? new Date().toISOString()
  const house = here.one('house', 'house')
  const currency = house?.currency ?? 'VND'
  const state = await readState(files)
  const leads = collectLeads(here, state, currency)

  const sellerFilter = access.scope === 'own' ? me.id : requestedSeller
  const spendLedger = access.canSeeSpend
    ? buildSpendLedgerFromAdverts(here.all('advert'), currency, nowIso)
    : undefined

  let report: LeadEodSlaReport
  try {
    report = buildLeadEodSlaReport({
      leads,
      nowIso,
      attributionMode: modeRaw,
      ...(fromDate ? { fromDate } : {}),
      ...(toDate ? { toDate } : {}),
      ...(channelFilter ? { channelFilter } : {}),
      ...(sellerFilter ? { sellerFilter } : {}),
      ...(spendLedger ? { spendLedger } : {}),
      currency,
    })
  } catch (error) {
    if (error instanceof AdAttributionError) {
      return reply({ ok: false, error: error.code, message: error.message }, 400)
    }
    throw error
  }

  const allPeople = here.all('person')
  const peopleById = new Map<string, Person>(allPeople.map((p) => [p.id, p]))
  const assignableSellers = access.canAssign
    ? allPeople
        .filter((p) => works(p) && !p.agent && p.access !== 'guest')
        .map((p) => ({ id: p.id, name: safePersonName(p, p.id) }))
        .sort((a, b) => a.name.localeCompare(b.name))
    : [{ id: me.id, name: safePersonName(me, me.id) }]

  return reply(serializeReport(report, access, peopleById, assignableSellers))
}

/**
 * `POST /modules/marketing/lead-sla/capture`
 * Captures an attributed marketing lead (with UTM params / ad touch) into the lead-SLA queue.
 * Owner / Manager / Marketing editors only (`403` for sellers, viewers, guests, agents).
 */
export async function captureAttributedLead(
  here: ServerHere,
  who: string,
  body: Record<string, unknown>,
  files: ScopedFiles | undefined,
  options?: { nowIso?: string },
): Promise<Response> {
  const me = here.one('person', who)
  const access = resolveLeadSlaAccess(here, me)
  if (!access.canAssign || !me) {
    return reply({ ok: false, error: 'forbidden' }, 403)
  }

  const leadId = typeof body.leadId === 'string' ? body.leadId.trim() : ''
  if (!leadId || leadId.length > 120) {
    return reply({ ok: false, error: 'invalid_lead_id' }, 400)
  }
  const nowIso = options?.nowIso ?? new Date().toISOString()
  const createdAtIso = typeof body.createdAtIso === 'string' && body.createdAtIso.trim()
    ? body.createdAtIso.trim()
    : nowIso

  const utmRaw = body.utm && typeof body.utm === 'object' ? (body.utm as Record<string, string | undefined>) : {}
  let touch: LeadAttributionTouch | null = null
  try {
    touch = parseUtmAttribution(utmRaw, createdAtIso)
  } catch (error) {
    if (error instanceof AdAttributionError) {
      return reply({ ok: false, error: error.code, message: error.message }, 400)
    }
    throw error
  }

  const state = await readState(files)
  const existing = state.captured[leadId]
  const displayLabel = sanitizeLeadDisplayLabel(
    typeof body.displayLabel === 'string' ? body.displayLabel : existing?.displayLabel,
    leadId,
  )
  const entry: CapturedLeadEntry = {
    leadId,
    ...(typeof body.threadId === 'string' && body.threadId.trim() ? { threadId: body.threadId.trim() } : {}),
    ...(typeof body.customerId === 'string' && body.customerId.trim() ? { customerId: body.customerId.trim() } : {}),
    displayLabel,
    createdAtIso: existing?.createdAtIso ?? createdAtIso,
    firstTouch: existing?.firstTouch ?? touch,
    lastTouch: touch ?? existing?.lastTouch ?? null,
  }
  state.captured[leadId] = entry
  await writeState(files, me.id, state)

  return reply({ ok: true, lead: entry }, 201)
}

/**
 * `POST /modules/marketing/lead-sla/assign`
 * Assigns or reassigns a lead to an active seller, recording actor, timestamp, and SLA target.
 * Strictly gated to Owner / Manager / Marketing editors (`403` for sellers, viewers, guests, agents).
 */
export async function assignLeadToSeller(
  here: ServerHere,
  who: string,
  body: Record<string, unknown>,
  files: ScopedFiles | undefined,
  commit: ((changes: Change[]) => Promise<boolean>) | undefined,
  options?: { nowIso?: string },
): Promise<Response> {
  const me = here.one('person', who)
  const access = resolveLeadSlaAccess(here, me)
  if (!access.canAssign || !me) {
    return reply({ ok: false, error: 'forbidden' }, 403)
  }

  const leadId = typeof body.leadId === 'string' ? body.leadId.trim() : ''
  const assignedTo = typeof body.assignedTo === 'string' ? body.assignedTo.trim() : ''
  if (!leadId || !assignedTo) {
    return reply({ ok: false, error: 'missing_fields' }, 400)
  }

  const targetSeller = here.one('person', assignedTo)
  if (!targetSeller || !works(targetSeller) || targetSeller.agent || targetSeller.access === 'guest') {
    return reply({ ok: false, error: 'invalid_seller' }, 400)
  }

  const state = await readState(files)
  const thread = here.one('thread', leadId)
  if (!thread && !state.captured[leadId]) {
    return reply({ ok: false, error: 'lead_not_found' }, 404)
  }

  // Persist a PII-free lead snapshot when assigning a live thread so the assigned seller
  // always sees their assigned lead in EOD/SLA reports even if marketing lacks thread-write rights.
  if (thread && !state.captured[leadId]) {
    const createdAtMs = thread.made || thread.at
    const { firstTouch, lastTouch } = touchesFromWorkspaceCame(thread.came)
    state.captured[leadId] = {
      leadId: thread.id,
      threadId: thread.id,
      ...(thread.row ? { customerId: thread.row } : {}),
      displayLabel: sanitizeLeadDisplayLabel(thread.who.name, thread.id),
      createdAtIso: new Date(createdAtMs).toISOString(),
      firstTouch,
      lastTouch,
    }
  }

  let slaMinutes: number | undefined
  if (body.slaMinutes !== undefined && body.slaMinutes !== null && body.slaMinutes !== '') {
    try {
      slaMinutes = assertSlaMinutes(Number(body.slaMinutes), 'slaMinutes')
    } catch (error) {
      if (error instanceof AdAttributionError) {
        return reply({ ok: false, error: error.code, message: error.message }, 400)
      }
      throw error
    }
  }

  const nowIso = options?.nowIso ?? new Date().toISOString()
  const next = applyLeadAssignment(state.assignments[leadId], {
    leadId,
    assignedTo: targetSeller.id,
    assignedBy: me.id,
    assignedAtIso: nowIso,
    ...(slaMinutes !== undefined ? { slaMinutes } : {}),
    ...(typeof body.note === 'string' ? { note: body.note } : {}),
  })
  state.assignments[leadId] = next
  await writeState(files, me.id, state)

  // Keep Inbox thread assignment synced when the lead is a live thread and caller may write it.
  if (thread && commit && thread.whose !== targetSeller.id) {
    const at = Date.parse(nowIso)
    const updatedThread: Thread = { ...thread, whose: targetSeller.id, at }
    await commit([{ id: newId(), of: 'thread', item: thread.id, was: thread, now: updatedThread, by: me.id, at }]).catch(() => false)
  }

  return reply({ ok: true, assignment: next })
}

/**
 * `POST /modules/marketing/lead-sla/reply`
 * Records a seller's first contact/reply timestamp on a lead (idempotent).
 * Allowed for Owner / Manager / Marketing editors OR the seller currently assigned to the lead (`403` otherwise).
 */
export async function recordLeadFirstReply(
  here: ServerHere,
  who: string,
  body: Record<string, unknown>,
  files: ScopedFiles | undefined,
  options?: { nowIso?: string },
): Promise<Response> {
  const me = here.one('person', who)
  const access = resolveLeadSlaAccess(here, me)
  if (access.scope === 'denied' || !me) {
    return reply({ ok: false, error: 'forbidden' }, 403)
  }

  const leadId = typeof body.leadId === 'string' ? body.leadId.trim() : ''
  if (!leadId) {
    return reply({ ok: false, error: 'missing_lead_id' }, 400)
  }

  const state = await readState(files)
  const thread = here.one('thread', leadId)
  const saved = state.assignments[leadId]
  const currentAssignee = saved?.assignedTo ?? thread?.whose ?? null

  if (!access.canAssign && currentAssignee !== me.id) {
    return reply({ ok: false, error: 'forbidden_not_assignee' }, 403)
  }
  if (!thread && !state.captured[leadId] && !saved) {
    return reply({ ok: false, error: 'lead_not_found' }, 404)
  }

  const nowIso = options?.nowIso ?? new Date().toISOString()
  const next = applyLeadFirstReply(saved, {
    leadId,
    repliedBy: me.id,
    repliedAtIso: nowIso,
  })
  state.assignments[leadId] = next
  await writeState(files, me.id, state)

  return reply({ ok: true, assignment: next })
}
