// Pure domain engine for marketing lead attribution (first-touch / last-touch UTM & channel),
// lead assignment & first-response SLA evaluation, and deterministic Seller EOD / Channel rollups.
// All revenue/spend math uses exact integer minor units (bigint); all timestamps are ISO-8601 UTC
// with an explicit injectable clock (`nowIso`) so calculations are 100% deterministic.
import { computeRoasAndCpa } from './attribution.ts'
import {
  assertIdentifier,
  assertIsoCurrency,
  assertIsoDate,
  assertNonNegativeMinor,
  parseIsoTimestampMs,
  rollupAdSpend,
} from './ingestion.ts'
import {
  AD_CHANNELS,
  AdAttributionError,
  MAX_BPS,
  type AdChannel,
  type AdSpendLedgerState,
  type NormalizedAdSpendEntry,
} from './model.ts'

export const DEFAULT_SLA_MINUTES = 15
export const MAX_SLA_MINUTES = 14_400 // 10 days
export const DEFAULT_AT_RISK_THRESHOLD_BPS = 7_500 // 75% of SLA window elapsed

export const LEAD_SLA_STATUSES = [
  'on_time',
  'at_risk',
  'breached',
  'unassigned',
  'converted',
] as const
export type LeadSlaStatus = (typeof LEAD_SLA_STATUSES)[number]

export type LeadSlaOutcome = 'on_time' | 'at_risk' | 'breached' | 'unassigned'
export type AttributionMode = 'first_touch' | 'last_touch'

const AD_CHANNEL_SET = new Set<string>(AD_CHANNELS)
const EMAIL_RE = /[^\s@/?#&=]+@[^\s@/?#&=]+\.[a-z]{2,}/i
const PHONE_RE = /(?<!\d)(?:\+|00|0)(?:\)\s?|[\s._/-])?\d(?:[\s._/-]?\d){7,12}(?!\d)/
const ABROAD_PHONE_RE = /(?<!\d)\d{1,3}([ .-])\d{2,4}\1\d{3,4}\1\d{3,4}(?!\d)/

const CLICK_CHANNELS: Readonly<Record<string, string>> = {
  fbclid: 'meta',
  gclid: 'google',
  gbraid: 'google',
  wbraid: 'google',
  ttclid: 'tiktok',
}

const CHANNEL_ALIASES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(?:fb|facebook|meta|ig|instagram)/, 'meta'],
  [/^(?:google|adwords|gads|pmax|youtube|yt)/, 'google'],
  [/^(?:tt|tiktok)/, 'tiktok'],
  [/^(?:zalo)/, 'zalo'],
  [/^(?:x|twitter|t\.co)$/, 'x'],
  [/^(?:organic|seo|search)$/, 'organic'],
  [/^(?:direct|none|\(direct\))$/, 'direct'],
  [/^(?:referral|partner|friend)$/, 'referral'],
]

export interface LeadAttributionTouch {
  readonly channel: string
  readonly campaignId?: string
  readonly adId?: string
  readonly utmSource?: string
  readonly utmMedium?: string
  readonly utmCampaign?: string
  readonly utmContent?: string
  readonly touchedAtIso: string
}

export interface WorkspaceCameLike {
  readonly first?: {
    readonly at: number
    readonly net?: string
    readonly source?: string
    readonly medium?: string
    readonly campaign?: string
    readonly content?: string
    readonly ad?: string
  }
  readonly last?: {
    readonly at: number
    readonly net?: string
    readonly source?: string
    readonly medium?: string
    readonly campaign?: string
    readonly content?: string
    readonly ad?: string
  }
}

export interface LeadRecordInput {
  readonly leadId: string
  readonly threadId?: string
  readonly customerId?: string
  readonly displayLabel: string
  readonly createdAtIso: string
  readonly firstTouch?: LeadAttributionTouch | null
  readonly lastTouch?: LeadAttributionTouch | null
  readonly assignedTo?: string | null
  readonly assignedBy?: string | null
  readonly assignedAtIso?: string | null
  readonly firstReplyAtIso?: string | null
  readonly slaMinutes?: number
  readonly convertedOrderId?: string | null
  readonly convertedAtIso?: string | null
  readonly attributedRevenueMinor?: bigint | number
  readonly currency?: string
}

export interface LeadAssignmentEvent {
  readonly type: 'assigned' | 'reassigned' | 'first_reply'
  readonly by: string
  readonly atIso: string
  readonly to?: string
  readonly from?: string | null
  readonly slaMinutes?: number
  readonly note?: string
}

export interface LeadAssignmentState {
  readonly leadId: string
  readonly assignedTo: string | null
  readonly assignedBy: string | null
  readonly assignedAtIso: string | null
  readonly firstReplyAtIso: string | null
  readonly firstReplyBy: string | null
  readonly slaMinutes: number
  readonly history: readonly LeadAssignmentEvent[]
}

export interface LeadSlaClassification {
  readonly status: LeadSlaStatus
  readonly slaOutcome: LeadSlaOutcome
  readonly slaMinutes: number
  readonly slaStartIso: string
  readonly slaDeadlineIso: string
  readonly responseSec: number | null
  readonly remainingSec: number | null
  readonly uncontacted: boolean
}

export interface EvaluatedLead {
  readonly leadId: string
  readonly threadId: string | null
  readonly displayLabel: string
  readonly createdAtIso: string
  readonly channel: string
  readonly campaignId: string
  readonly adId: string | null
  readonly utmSource: string | null
  readonly utmMedium: string | null
  readonly utmCampaign: string | null
  readonly assignedTo: string | null
  readonly assignedBy: string | null
  readonly assignedAtIso: string | null
  readonly firstReplyAtIso: string | null
  readonly slaMinutes: number
  readonly slaDeadlineIso: string
  readonly responseSec: number | null
  readonly remainingSec: number | null
  readonly status: LeadSlaStatus
  readonly slaOutcome: LeadSlaOutcome
  readonly uncontacted: boolean
  readonly converted: boolean
  readonly convertedOrderId: string | null
  readonly attributedRevenueMinor: bigint
}

export interface SellerEodRow {
  readonly sellerId: string
  readonly leadsAssigned: number
  readonly repliedWithinSla: number
  readonly slaAtRisk: number
  readonly slaBreached: number
  readonly uncontactedCount: number
  /** Integer basis points (`0..10000`), or `null` when no SLA outcome is decided yet. */
  readonly slaHitRateBps: number | null
  /** Deterministic integer median response time in seconds, or `null` when no replies recorded. */
  readonly medianResponseSec: number | null
  readonly ordersClosed: number
  /** Integer basis points (`0..10000`), or `null` when `leadsAssigned === 0`. */
  readonly conversionRateBps: number | null
  readonly attributedRevenueMinor: bigint
}

export interface ChannelAttributionRow {
  readonly channel: string
  readonly campaignId: string
  readonly leadsCount: number
  readonly assignedCount: number
  readonly unassignedCount: number
  readonly repliedWithinSla: number
  readonly slaBreached: number
  readonly ordersClosed: number
  readonly conversionRateBps: number | null
  readonly attributedRevenueMinor: bigint
  /** Present ONLY when cost/spend visibility is granted and spend ledger is supplied. */
  readonly spendMinor?: bigint
  readonly roasBps?: bigint | null
  readonly cpaMinor?: bigint | null
}

export interface LeadEodSlaReport {
  readonly evaluatedAtIso: string
  readonly fromDate: string | null
  readonly toDate: string | null
  readonly attributionMode: AttributionMode
  readonly currency: string | null
  readonly leads: readonly EvaluatedLead[]
  readonly bySeller: readonly SellerEodRow[]
  readonly byChannel: readonly ChannelAttributionRow[]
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
    readonly attributedRevenueMinor: bigint
    readonly totalSpendMinor?: bigint
  }
}

export interface BuildLeadEodSlaReportInput {
  readonly leads: readonly LeadRecordInput[]
  readonly nowIso: string
  readonly attributionMode?: AttributionMode
  readonly fromDate?: string
  readonly toDate?: string
  readonly channelFilter?: string
  readonly sellerFilter?: string
  readonly defaultSlaMinutes?: number
  readonly atRiskThresholdBps?: number
  /** Optional spend ledger — caller MUST pass ONLY when cost/spend visibility is allowed. */
  readonly spendLedger?: AdSpendLedgerState | readonly NormalizedAdSpendEntry[]
  readonly currency?: string
}

/** Returns true if text contains an email address or phone number. */
export function containsContactPii(raw: string): boolean {
  let decoded = raw
  for (let i = 0; i < 4; i += 1) {
    let next: string
    try {
      next = decodeURIComponent(decoded)
    } catch {
      break
    }
    if (next === decoded) break
    decoded = next
  }
  const normalized = decoded.normalize('NFKC').replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, '')
  return EMAIL_RE.test(normalized) || PHONE_RE.test(normalized) || ABROAD_PHONE_RE.test(normalized)
}

/** Sanitizes free-text labels / UTM tokens and drops any string containing email or phone PII. */
export function sanitizeAttributionToken(raw: string | null | undefined, maxLen = 120): string | undefined {
  if (typeof raw !== 'string') return undefined
  const clean = raw.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen)
  if (!clean || containsContactPii(clean)) return undefined
  return clean
}

/** Strips phone/email PII from a lead display label, falling back to an opaque safe label. */
export function sanitizeLeadDisplayLabel(raw: string | null | undefined, leadId: string): string {
  const clean = sanitizeAttributionToken(raw, 80)
  if (clean) return clean
  const short = leadId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 8) || 'lead'
  return `Lead #${short}`
}

export function normalizeAttributionChannel(raw: string | null | undefined): string {
  const token = sanitizeAttributionToken(raw, 64)?.toLowerCase()
  if (!token) return 'organic'
  for (const [pattern, normalized] of CHANNEL_ALIASES) {
    if (pattern.test(token)) return normalized
  }
  return token
}

export function assertSlaMinutes(value: unknown, field = 'slaMinutes'): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 || value > MAX_SLA_MINUTES) {
    throw new AdAttributionError('INVALID_INPUT', `${field} must be an integer in 1..${MAX_SLA_MINUTES}`)
  }
  return value
}

export function computeRateBps(numerator: number, denominator: number): number | null {
  if (!Number.isSafeInteger(numerator) || numerator < 0) {
    throw new AdAttributionError('INVALID_INPUT', 'numerator must be a non-negative integer')
  }
  if (!Number.isSafeInteger(denominator) || denominator < 0) {
    throw new AdAttributionError('INVALID_INPUT', 'denominator must be a non-negative integer')
  }
  if (denominator === 0) return null
  return Math.floor((numerator * MAX_BPS) / denominator)
}

export function computeMedianInteger(values: readonly number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[mid]!
  return Math.floor((sorted[mid - 1]! + sorted[mid]!) / 2)
}

/**
 * Parses UTM / ad-click parameters into a PII-safe `LeadAttributionTouch`.
 * Returns `null` when no known marketing/attribution parameters are present.
 */
export function parseUtmAttribution(
  params: URLSearchParams | Readonly<Record<string, string | undefined>>,
  touchedAtIso: string,
): LeadAttributionTouch | null {
  const { iso } = parseIsoTimestampMs(touchedAtIso, 'touchedAtIso')
  const bag = new Map<string, string>()
  if (params instanceof URLSearchParams) {
    for (const [k, v] of params.entries()) bag.set(k.toLowerCase(), v)
  } else if (params && typeof params === 'object') {
    for (const [k, v] of Object.entries(params)) {
      if (typeof v === 'string') bag.set(k.toLowerCase(), v)
    }
  }

  const utmSource = sanitizeAttributionToken(bag.get('utm_source'))
  const utmMedium = sanitizeAttributionToken(bag.get('utm_medium'))
  const utmCampaign = sanitizeAttributionToken(bag.get('utm_campaign') ?? bag.get('utm_id'))
  const utmContent = sanitizeAttributionToken(bag.get('utm_content'))
  const adId = sanitizeAttributionToken(bag.get('ad_id'))
  const clickKey = Object.keys(CLICK_CHANNELS).find((key) => Boolean(bag.get(key)?.trim()))
  const clickChannel = clickKey ? CLICK_CHANNELS[clickKey] : undefined

  if (!utmSource && !utmMedium && !utmCampaign && !utmContent && !adId && !clickChannel) {
    return null
  }

  const channel = normalizeAttributionChannel(utmSource ?? clickChannel)
  return Object.freeze({
    channel,
    ...(utmCampaign ? { campaignId: utmCampaign, utmCampaign } : {}),
    ...(adId ? { adId } : {}),
    ...(utmSource ? { utmSource } : {}),
    ...(utmMedium ? { utmMedium } : {}),
    ...(utmContent ? { utmContent } : {}),
    touchedAtIso: iso,
  })
}

/** Converts a workspace `Came` (`first` / `last` touch) into PII-safe `LeadAttributionTouch` records. */
export function touchesFromWorkspaceCame(
  came: WorkspaceCameLike | undefined,
): { readonly firstTouch: LeadAttributionTouch | null; readonly lastTouch: LeadAttributionTouch | null } {
  const convert = (raw: WorkspaceCameLike['first']): LeadAttributionTouch | null => {
    if (!raw || !Number.isFinite(raw.at)) return null
    const touchedAtIso = new Date(raw.at).toISOString()
    const utmSource = sanitizeAttributionToken(raw.source)
    const utmMedium = sanitizeAttributionToken(raw.medium)
    const utmCampaign = sanitizeAttributionToken(raw.campaign)
    const utmContent = sanitizeAttributionToken(raw.content)
    const adId = sanitizeAttributionToken(raw.ad)
    const channel = normalizeAttributionChannel(raw.net ?? utmSource)
    return Object.freeze({
      channel,
      ...(utmCampaign ? { campaignId: utmCampaign, utmCampaign } : {}),
      ...(adId ? { adId } : {}),
      ...(utmSource ? { utmSource } : {}),
      ...(utmMedium ? { utmMedium } : {}),
      ...(utmContent ? { utmContent } : {}),
      touchedAtIso,
    })
  }
  const firstTouch = convert(came?.first)
  const lastTouch = convert(came?.last) ?? firstTouch
  return Object.freeze({ firstTouch, lastTouch })
}

export function resolveLeadTouch(
  firstTouch: LeadAttributionTouch | null | undefined,
  lastTouch: LeadAttributionTouch | null | undefined,
  mode: AttributionMode = 'last_touch',
): {
  readonly channel: string
  readonly campaignId: string
  readonly adId: string | null
  readonly utmSource: string | null
  readonly utmMedium: string | null
  readonly utmCampaign: string | null
} {
  const picked = mode === 'first_touch' ? (firstTouch ?? lastTouch ?? null) : (lastTouch ?? firstTouch ?? null)
  if (!picked) {
    return Object.freeze({
      channel: 'organic',
      campaignId: 'unassigned',
      adId: null,
      utmSource: null,
      utmMedium: null,
      utmCampaign: null,
    })
  }
  const channel = normalizeAttributionChannel(picked.channel || picked.utmSource)
  const campaign = sanitizeAttributionToken(picked.campaignId ?? picked.utmCampaign) ?? 'unassigned'
  return Object.freeze({
    channel,
    campaignId: campaign,
    adId: sanitizeAttributionToken(picked.adId) ?? null,
    utmSource: sanitizeAttributionToken(picked.utmSource) ?? null,
    utmMedium: sanitizeAttributionToken(picked.utmMedium) ?? null,
    utmCampaign: sanitizeAttributionToken(picked.utmCampaign ?? picked.campaignId) ?? null,
  })
}

/** Pure deterministic SLA classification for a single lead using an explicit `nowIso` clock. */
export function classifyLeadSla(params: {
  readonly createdAtIso: string
  readonly assignedTo?: string | null
  readonly assignedAtIso?: string | null
  readonly firstReplyAtIso?: string | null
  readonly slaMinutes?: number
  readonly converted?: boolean
  readonly nowIso: string
  readonly atRiskThresholdBps?: number
}): LeadSlaClassification {
  const { ms: createdAtMs, iso: createdIso } = parseIsoTimestampMs(params.createdAtIso, 'createdAtIso')
  const { ms: nowMs } = parseIsoTimestampMs(params.nowIso, 'nowIso')
  const slaMinutes = assertSlaMinutes(params.slaMinutes ?? DEFAULT_SLA_MINUTES, 'slaMinutes')
  const thresholdBps = params.atRiskThresholdBps ?? DEFAULT_AT_RISK_THRESHOLD_BPS
  if (!Number.isSafeInteger(thresholdBps) || thresholdBps < 0 || thresholdBps > MAX_BPS) {
    throw new AdAttributionError('INVALID_BPS', `atRiskThresholdBps must be an integer in 0..${MAX_BPS}`)
  }

  const assignedTo = params.assignedTo ? assertIdentifier(params.assignedTo, 'assignedTo') : null
  const assignedParsed = params.assignedAtIso ? parseIsoTimestampMs(params.assignedAtIso, 'assignedAtIso') : null
  const replyParsed = params.firstReplyAtIso ? parseIsoTimestampMs(params.firstReplyAtIso, 'firstReplyAtIso') : null
  const converted = Boolean(params.converted)

  const startMs = assignedParsed ? Math.max(createdAtMs, assignedParsed.ms) : createdAtMs
  const slaStartIso = assignedParsed && assignedParsed.ms >= createdAtMs ? assignedParsed.iso : createdIso
  const slaMs = slaMinutes * 60_000
  const deadlineMs = startMs + slaMs
  const slaDeadlineIso = new Date(deadlineMs).toISOString()

  if (!assignedTo) {
    const responseSec = replyParsed ? Math.max(0, Math.floor((replyParsed.ms - startMs) / 1000)) : null
    return Object.freeze({
      status: converted ? 'converted' : 'unassigned',
      slaOutcome: 'unassigned',
      slaMinutes,
      slaStartIso,
      slaDeadlineIso,
      responseSec,
      remainingSec: null,
      uncontacted: replyParsed === null,
    })
  }

  if (replyParsed) {
    const responseSec = Math.max(0, Math.floor((replyParsed.ms - startMs) / 1000))
    const slaOutcome: LeadSlaOutcome = replyParsed.ms <= deadlineMs ? 'on_time' : 'breached'
    return Object.freeze({
      status: converted ? 'converted' : slaOutcome,
      slaOutcome,
      slaMinutes,
      slaStartIso,
      slaDeadlineIso,
      responseSec,
      remainingSec: null,
      uncontacted: false,
    })
  }

  const elapsedMs = Math.max(0, nowMs - startMs)
  const remainingSec = Math.floor((deadlineMs - nowMs) / 1000)
  let slaOutcome: LeadSlaOutcome
  if (nowMs > deadlineMs) {
    slaOutcome = 'breached'
  } else if (elapsedMs * MAX_BPS >= slaMs * thresholdBps) {
    slaOutcome = 'at_risk'
  } else {
    slaOutcome = 'on_time'
  }

  return Object.freeze({
    status: converted ? 'converted' : slaOutcome,
    slaOutcome,
    slaMinutes,
    slaStartIso,
    slaDeadlineIso,
    responseSec: null,
    remainingSec,
    uncontacted: true,
  })
}

/** Pure state transition: assign or reassign a lead to a seller with full audit history. */
export function applyLeadAssignment(
  current: LeadAssignmentState | null | undefined,
  input: {
    readonly leadId: string
    readonly assignedTo: string
    readonly assignedBy: string
    readonly assignedAtIso: string
    readonly slaMinutes?: number
    readonly note?: string
  },
): LeadAssignmentState {
  const leadId = assertIdentifier(input.leadId, 'leadId')
  const assignedTo = assertIdentifier(input.assignedTo, 'assignedTo')
  const assignedBy = assertIdentifier(input.assignedBy, 'assignedBy')
  const { iso: assignedAtIso } = parseIsoTimestampMs(input.assignedAtIso, 'assignedAtIso')
  const slaMinutes = assertSlaMinutes(input.slaMinutes ?? current?.slaMinutes ?? DEFAULT_SLA_MINUTES, 'slaMinutes')
  const note = sanitizeAttributionToken(input.note, 200)

  const priorAssignee = current?.assignedTo ?? null
  const isReassign = priorAssignee !== null && priorAssignee !== assignedTo
  const event: LeadAssignmentEvent = Object.freeze({
    type: isReassign ? 'reassigned' : 'assigned',
    by: assignedBy,
    to: assignedTo,
    ...(isReassign ? { from: priorAssignee } : {}),
    atIso: assignedAtIso,
    slaMinutes,
    ...(note ? { note } : {}),
  })

  return Object.freeze({
    leadId,
    assignedTo,
    assignedBy,
    assignedAtIso,
    firstReplyAtIso: current?.firstReplyAtIso ?? null,
    firstReplyBy: current?.firstReplyBy ?? null,
    slaMinutes,
    history: Object.freeze([...(current?.history ?? []), event]),
  })
}

/** Pure state transition: record the first seller contact/reply timestamp (idempotent on earlier reply). */
export function applyLeadFirstReply(
  current: LeadAssignmentState | null | undefined,
  input: {
    readonly leadId: string
    readonly repliedBy: string
    readonly repliedAtIso: string
    readonly slaMinutes?: number
  },
): LeadAssignmentState {
  const leadId = assertIdentifier(input.leadId, 'leadId')
  const repliedBy = assertIdentifier(input.repliedBy, 'repliedBy')
  const { iso: repliedAtIso, ms: repliedAtMs } = parseIsoTimestampMs(input.repliedAtIso, 'repliedAtIso')
  const slaMinutes = assertSlaMinutes(input.slaMinutes ?? current?.slaMinutes ?? DEFAULT_SLA_MINUTES, 'slaMinutes')

  if (current?.firstReplyAtIso) {
    const existingMs = parseIsoTimestampMs(current.firstReplyAtIso, 'current.firstReplyAtIso').ms
    if (existingMs <= repliedAtMs) {
      return current
    }
  }

  const event: LeadAssignmentEvent = Object.freeze({
    type: 'first_reply',
    by: repliedBy,
    atIso: repliedAtIso,
  })

  return Object.freeze({
    leadId,
    assignedTo: current?.assignedTo ?? null,
    assignedBy: current?.assignedBy ?? null,
    assignedAtIso: current?.assignedAtIso ?? null,
    firstReplyAtIso: repliedAtIso,
    firstReplyBy: repliedBy,
    slaMinutes,
    history: Object.freeze([...(current?.history ?? []), event]),
  })
}

/**
 * Pure daily/range Seller EOD + SLA + Marketing Channel Attribution Report.
 * Deterministic for any fixed `nowIso`. Only attaches spend/ROAS/CPA when `spendLedger` is provided.
 */
export function buildLeadEodSlaReport(input: BuildLeadEodSlaReportInput): LeadEodSlaReport {
  if (!input || typeof input !== 'object') {
    throw new AdAttributionError('INVALID_INPUT', 'input is required')
  }
  if (!Array.isArray(input.leads)) {
    throw new AdAttributionError('INVALID_INPUT', 'leads must be an array')
  }
  const { iso: evaluatedAtIso } = parseIsoTimestampMs(input.nowIso, 'nowIso')
  const attributionMode: AttributionMode = input.attributionMode ?? 'last_touch'
  if (attributionMode !== 'first_touch' && attributionMode !== 'last_touch') {
    throw new AdAttributionError('INVALID_INPUT', `unsupported attributionMode "${String(attributionMode)}"`)
  }
  const fromDate = input.fromDate ? assertIsoDate(input.fromDate, 'fromDate') : null
  const toDate = input.toDate ? assertIsoDate(input.toDate, 'toDate') : null
  if (fromDate && toDate && fromDate > toDate) {
    throw new AdAttributionError('INVALID_DATE', `fromDate (${fromDate}) must not be after toDate (${toDate})`)
  }
  const defaultSlaMinutes = assertSlaMinutes(input.defaultSlaMinutes ?? DEFAULT_SLA_MINUTES, 'defaultSlaMinutes')
  const atRiskThresholdBps = input.atRiskThresholdBps ?? DEFAULT_AT_RISK_THRESHOLD_BPS
  const channelFilter = input.channelFilter ? normalizeAttributionChannel(input.channelFilter) : null
  const sellerFilter = input.sellerFilter ? assertIdentifier(input.sellerFilter, 'sellerFilter') : null

  const currencies = new Set<string>()
  if (input.currency) currencies.add(assertIsoCurrency(input.currency, 'currency'))

  const includeSpend = input.spendLedger !== undefined
  const spendSummary = includeSpend
    ? rollupAdSpend(input.spendLedger!, {
        ...(fromDate ? { fromDate } : {}),
        ...(toDate ? { toDate } : {}),
        ...(channelFilter && AD_CHANNEL_SET.has(channelFilter) ? { channel: channelFilter as AdChannel } : {}),
      })
    : null
  if (spendSummary?.currency) currencies.add(spendSummary.currency)

  const seenLeadIds = new Set<string>()
  const evaluatedLeads: EvaluatedLead[] = []

  for (let i = 0; i < input.leads.length; i += 1) {
    const raw = input.leads[i]!
    const leadId = assertIdentifier(raw.leadId, `leads[${i}].leadId`)
    if (seenLeadIds.has(leadId)) {
      throw new AdAttributionError('INVALID_INPUT', `duplicate leadId "${leadId}"`)
    }
    seenLeadIds.add(leadId)

    const createdParsed = parseIsoTimestampMs(raw.createdAtIso, `leads[${i}].createdAtIso`)
    const leadDate = createdParsed.iso.slice(0, 10)
    if (fromDate && leadDate < fromDate) continue
    if (toDate && leadDate > toDate) continue

    const resolved = resolveLeadTouch(raw.firstTouch, raw.lastTouch, attributionMode)
    if (channelFilter && resolved.channel !== channelFilter) continue

    const assignedTo = raw.assignedTo ? assertIdentifier(raw.assignedTo, `leads[${i}].assignedTo`) : null
    if (sellerFilter && assignedTo !== sellerFilter) continue

    const assignedBy = raw.assignedBy ? assertIdentifier(raw.assignedBy, `leads[${i}].assignedBy`) : null
    const convertedOrderId = raw.convertedOrderId
      ? assertIdentifier(raw.convertedOrderId, `leads[${i}].convertedOrderId`)
      : null
    const converted = Boolean(convertedOrderId || raw.convertedAtIso)
    const attributedRevenueMinor =
      raw.attributedRevenueMinor === undefined
        ? 0n
        : assertNonNegativeMinor(raw.attributedRevenueMinor, `leads[${i}].attributedRevenueMinor`)
    if (raw.currency) currencies.add(assertIsoCurrency(raw.currency, `leads[${i}].currency`))

    const sla = classifyLeadSla({
      createdAtIso: createdParsed.iso,
      assignedTo,
      assignedAtIso: raw.assignedAtIso ?? null,
      firstReplyAtIso: raw.firstReplyAtIso ?? null,
      slaMinutes: raw.slaMinutes ?? defaultSlaMinutes,
      converted,
      nowIso: evaluatedAtIso,
      atRiskThresholdBps,
    })

    evaluatedLeads.push(
      Object.freeze({
        leadId,
        threadId: raw.threadId ? assertIdentifier(raw.threadId, `leads[${i}].threadId`) : null,
        displayLabel: sanitizeLeadDisplayLabel(raw.displayLabel, leadId),
        createdAtIso: createdParsed.iso,
        channel: resolved.channel,
        campaignId: resolved.campaignId,
        adId: resolved.adId,
        utmSource: resolved.utmSource,
        utmMedium: resolved.utmMedium,
        utmCampaign: resolved.utmCampaign,
        assignedTo,
        assignedBy,
        assignedAtIso: raw.assignedAtIso ? parseIsoTimestampMs(raw.assignedAtIso, `leads[${i}].assignedAtIso`).iso : null,
        firstReplyAtIso: raw.firstReplyAtIso
          ? parseIsoTimestampMs(raw.firstReplyAtIso, `leads[${i}].firstReplyAtIso`).iso
          : null,
        slaMinutes: sla.slaMinutes,
        slaDeadlineIso: sla.slaDeadlineIso,
        responseSec: sla.responseSec,
        remainingSec: sla.remainingSec,
        status: sla.status,
        slaOutcome: sla.slaOutcome,
        uncontacted: sla.uncontacted,
        converted,
        convertedOrderId,
        attributedRevenueMinor,
      }),
    )
  }

  if (currencies.size > 1) {
    throw new AdAttributionError(
      'MIXED_CURRENCY_SUM',
      `cannot rollup leads across mixed currencies (${[...currencies].sort().join(', ')})`,
    )
  }
  const currency = currencies.size === 1 ? [...currencies][0]! : null

  evaluatedLeads.sort(
    (a, b) => b.createdAtIso.localeCompare(a.createdAtIso) || a.leadId.localeCompare(b.leadId),
  )

  const sellerMap = new Map<
    string,
    {
      sellerId: string
      leadsAssigned: number
      repliedWithinSla: number
      slaAtRisk: number
      slaBreached: number
      uncontactedCount: number
      responseSecs: number[]
      ordersClosed: number
      attributedRevenueMinor: bigint
    }
  >()

  const channelMap = new Map<
    string,
    {
      channel: string
      campaignId: string
      leadsCount: number
      assignedCount: number
      unassignedCount: number
      repliedWithinSla: number
      slaBreached: number
      ordersClosed: number
      attributedRevenueMinor: bigint
      spendMinor: bigint
    }
  >()

  if (spendSummary) {
    for (const row of spendSummary.byCampaign) {
      const key = `${row.channel}|${row.campaignId}`
      channelMap.set(key, {
        channel: row.channel,
        campaignId: row.campaignId,
        leadsCount: 0,
        assignedCount: 0,
        unassignedCount: 0,
        repliedWithinSla: 0,
        slaBreached: 0,
        ordersClosed: 0,
        attributedRevenueMinor: 0n,
        spendMinor: row.totalSpendMinor,
      })
    }
  }

  let assignedLeads = 0
  let unassignedLeads = 0
  let totalRepliedWithinSla = 0
  let totalSlaAtRisk = 0
  let totalSlaBreached = 0
  let totalUncontacted = 0
  let totalOrdersClosed = 0
  let totalRevenueMinor = 0n
  const allResponseSecs: number[] = []

  for (const lead of evaluatedLeads) {
    const repliedOnTime = lead.firstReplyAtIso !== null && lead.slaOutcome === 'on_time'
    const breached = lead.slaOutcome === 'breached'
    const atRisk = lead.slaOutcome === 'at_risk'

    if (lead.assignedTo) {
      assignedLeads += 1
      let seller = sellerMap.get(lead.assignedTo)
      if (!seller) {
        seller = {
          sellerId: lead.assignedTo,
          leadsAssigned: 0,
          repliedWithinSla: 0,
          slaAtRisk: 0,
          slaBreached: 0,
          uncontactedCount: 0,
          responseSecs: [],
          ordersClosed: 0,
          attributedRevenueMinor: 0n,
        }
        sellerMap.set(lead.assignedTo, seller)
      }
      seller.leadsAssigned += 1
      if (repliedOnTime) seller.repliedWithinSla += 1
      if (atRisk) seller.slaAtRisk += 1
      if (breached) seller.slaBreached += 1
      if (lead.uncontacted) seller.uncontactedCount += 1
      if (lead.responseSec !== null) seller.responseSecs.push(lead.responseSec)
      if (lead.converted) seller.ordersClosed += 1
      seller.attributedRevenueMinor += lead.attributedRevenueMinor
    } else {
      unassignedLeads += 1
    }

    if (repliedOnTime) totalRepliedWithinSla += 1
    if (atRisk) totalSlaAtRisk += 1
    if (breached) totalSlaBreached += 1
    if (lead.uncontacted) totalUncontacted += 1
    if (lead.responseSec !== null) allResponseSecs.push(lead.responseSec)
    if (lead.converted) totalOrdersClosed += 1
    totalRevenueMinor += lead.attributedRevenueMinor

    const chKey = `${lead.channel}|${lead.campaignId}`
    let ch = channelMap.get(chKey)
    if (!ch) {
      ch = {
        channel: lead.channel,
        campaignId: lead.campaignId,
        leadsCount: 0,
        assignedCount: 0,
        unassignedCount: 0,
        repliedWithinSla: 0,
        slaBreached: 0,
        ordersClosed: 0,
        attributedRevenueMinor: 0n,
        spendMinor: 0n,
      }
      channelMap.set(chKey, ch)
    }
    ch.leadsCount += 1
    if (lead.assignedTo) ch.assignedCount += 1
    else ch.unassignedCount += 1
    if (repliedOnTime) ch.repliedWithinSla += 1
    if (breached) ch.slaBreached += 1
    if (lead.converted) ch.ordersClosed += 1
    ch.attributedRevenueMinor += lead.attributedRevenueMinor
  }

  const bySeller: SellerEodRow[] = [...sellerMap.values()]
    .sort(
      (a, b) =>
        (b.attributedRevenueMinor > a.attributedRevenueMinor
          ? 1
          : b.attributedRevenueMinor < a.attributedRevenueMinor
            ? -1
            : 0) ||
        b.leadsAssigned - a.leadsAssigned ||
        a.sellerId.localeCompare(b.sellerId),
    )
    .map((s) => {
      const slaDecided = s.repliedWithinSla + s.slaBreached
      return Object.freeze({
        sellerId: s.sellerId,
        leadsAssigned: s.leadsAssigned,
        repliedWithinSla: s.repliedWithinSla,
        slaAtRisk: s.slaAtRisk,
        slaBreached: s.slaBreached,
        uncontactedCount: s.uncontactedCount,
        slaHitRateBps: computeRateBps(s.repliedWithinSla, slaDecided),
        medianResponseSec: computeMedianInteger(s.responseSecs),
        ordersClosed: s.ordersClosed,
        conversionRateBps: computeRateBps(s.ordersClosed, s.leadsAssigned),
        attributedRevenueMinor: s.attributedRevenueMinor,
      })
    })

  const byChannel: ChannelAttributionRow[] = [...channelMap.values()]
    .sort(
      (a, b) =>
        (b.attributedRevenueMinor > a.attributedRevenueMinor
          ? 1
          : b.attributedRevenueMinor < a.attributedRevenueMinor
            ? -1
            : 0) ||
        b.leadsCount - a.leadsCount ||
        a.channel.localeCompare(b.channel) ||
        a.campaignId.localeCompare(b.campaignId),
    )
    .map((c) => {
      const base: ChannelAttributionRow = {
        channel: c.channel,
        campaignId: c.campaignId,
        leadsCount: c.leadsCount,
        assignedCount: c.assignedCount,
        unassignedCount: c.unassignedCount,
        repliedWithinSla: c.repliedWithinSla,
        slaBreached: c.slaBreached,
        ordersClosed: c.ordersClosed,
        conversionRateBps: computeRateBps(c.ordersClosed, c.leadsCount),
        attributedRevenueMinor: c.attributedRevenueMinor,
      }
      if (!includeSpend) return Object.freeze(base)
      const metrics = computeRoasAndCpa(c.spendMinor, c.attributedRevenueMinor, c.ordersClosed)
      return Object.freeze({
        ...base,
        spendMinor: c.spendMinor,
        roasBps: metrics.roasBps,
        cpaMinor: metrics.cpaMinor,
      })
    })

  const totalSlaDecided = totalRepliedWithinSla + totalSlaBreached
  return Object.freeze({
    evaluatedAtIso,
    fromDate,
    toDate,
    attributionMode,
    currency,
    leads: Object.freeze(evaluatedLeads),
    bySeller: Object.freeze(bySeller),
    byChannel: Object.freeze(byChannel),
    totals: Object.freeze({
      totalLeads: evaluatedLeads.length,
      assignedLeads,
      unassignedLeads,
      repliedWithinSla: totalRepliedWithinSla,
      slaAtRisk: totalSlaAtRisk,
      slaBreached: totalSlaBreached,
      uncontactedCount: totalUncontacted,
      slaHitRateBps: computeRateBps(totalRepliedWithinSla, totalSlaDecided),
      medianResponseSec: computeMedianInteger(allResponseSecs),
      ordersClosed: totalOrdersClosed,
      conversionRateBps: computeRateBps(totalOrdersClosed, evaluatedLeads.length),
      attributedRevenueMinor: totalRevenueMinor,
      ...(includeSpend ? { totalSpendMinor: spendSummary!.totalSpendMinor } : {}),
    }),
  })
}
