// Owner-only server handlers for the unified price-suggestion queue (cost/margin floor + daily rival prices).
// Enforces a strict owner/CEO-only wall on all reads and writes, applies approved prices via PriceRun audit trail,
// and stores applied/dismissed decision history in scoped server files (never leaked to non-owner snapshots).
import { minorDigits } from '@siso-blocks/bos'
import { isOwner, works } from '../base/line.ts'
import { newId, type Change, type Person, type Rival, type Row, type Table } from '../base/model.ts'
import type { ScopedFiles, ServerHere } from '../base/server-kind.ts'
import { centsIn, marginFloorFor } from '../goods/door.ts'
import type { PriceMove, PriceRun } from './batch.ts'
import { DEFAULT_LIMIT, costFor, currencyOf, valid } from './guard.ts'
import { maxAge, readings } from './rivals.ts'
import {
  DEFAULT_FLOOR_BPS,
  MAX_BPS,
  SUGGESTION_REASONS,
  buildPriceSuggestionQueue,
  computeMarginFloor,
  emptyReasonCounts,
  suggestPrice,
  type PriceSuggestion,
  type RivalQuote,
  type SuggestionInput,
  type SuggestionOptions,
  type SuggestionReason,
  type SuggestionStatus,
} from './suggest.ts'

const STATE_KEY = 'state.json'
const MAX_HISTORY = 2000
const SEARCH_FRESH_MS = 14 * 86_400_000
const REASON_SET = new Set<string>(SUGGESTION_REASONS)
const STATUS_SET = new Set<string>(['pending', 'applied', 'dismissed', 'all'])

export interface SuggestionDecision {
  id: string
  row: string
  table: string
  name: string
  code: string
  currency: string
  reason: SuggestionReason | 'manual'
  status: 'applied' | 'dismissed'
  fingerprint: string
  priorPrice: number | null
  appliedPrice?: number
  suggestedPrice: number | null
  cost: number | null
  floorPrice: number | null
  rivalMin: number | null
  runId?: string
  actor: string
  note: string
  at: number
}

interface StoredState {
  version: 1
  decisions: SuggestionDecision[]
}

export interface PriceSuggestionView extends PriceSuggestion {
  decision?: {
    status: 'applied' | 'dismissed'
    actor: string
    reason: string
    at: number
    priorPrice: number | null
    appliedPrice?: number
    runId?: string
  }
}

/** Strict owner/CEO-only wall: never allows seller, staff, viewer, deputy, guest, or agent. */
export function canManagePriceSuggestions(me: Person | undefined): boolean {
  return !!me && works(me) && !me.agent && isOwner(me)
}

const reply = (data: object, status = 200) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store' } })

const nameOfRow = (table: Table, row: Row): string => {
  const first = table.fields[0]
  const raw = first ? row.values[first.id] : undefined
  return typeof raw === 'string' && raw.trim() ? raw.trim() : row.id
}

const codeOfRow = (table: Table, row: Row): string => {
  const field = table.sell?.code
  if (!field) return ''
  const raw = row.values[field]
  return typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() : ''
}

const setPriceValue = (row: Row, field: string, cents: number, currency: string): Record<string, unknown> => ({
  ...row.values,
  [field]: cents / 10 ** minorDigits(currency),
})

const makeRunId = () => `PB-${newId().slice(0, 12).toLowerCase().replace(/[^a-z0-9]/g, '0').padEnd(12, '0')}`

function parseOptionalInt(raw: unknown, min: number, max: number): number | undefined | 'invalid' {
  if (raw === undefined || raw === null || raw === '') return undefined
  const n = typeof raw === 'string' ? Number(raw) : raw
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < min || n > max) return 'invalid'
  return n
}

async function readState(files: ScopedFiles | undefined): Promise<StoredState> {
  if (!files) return { version: 1, decisions: [] }
  const kept = await files.get(STATE_KEY)
  if (!kept) return { version: 1, decisions: [] }
  try {
    const parsed = JSON.parse(new TextDecoder().decode(kept.bytes)) as Partial<StoredState>
    if (parsed && Array.isArray(parsed.decisions)) {
      return { version: 1, decisions: parsed.decisions }
    }
  } catch { /* corrupt file falls back to clean state */ }
  return { version: 1, decisions: [] }
}

async function writeState(files: ScopedFiles | undefined, state: StoredState, by: string): Promise<void> {
  if (!files) return
  const trimmed: StoredState = {
    version: 1,
    decisions: state.decisions.slice(-MAX_HISTORY),
  }
  const bytes = new TextEncoder().encode(JSON.stringify(trimmed)) as Uint8Array<ArrayBuffer>
  await files.put(STATE_KEY, { bytes, type: 'application/json', by })
}

/** Collect fresh, eligible comparable rival quotes for one product row from both `rival` records and counted search results. */
export function collectRivalQuotes(
  row: Row,
  rivals: readonly Rival[],
  currency: string,
  now: number,
): RivalQuote[] {
  const quotes: RivalQuote[] = []
  for (const one of rivals) {
    if (one.row !== row.id) continue
    if (one.said?.same === false) continue
    if (one.needsReview && !one.said?.same) continue
    const seen = readings(one)
    const last = seen.at(-1)
    const failed = !!one.failed && (!last || one.failed.at >= last.at)
    if (failed || !last || !valid(last.cents) || last.cents <= 0) continue
    if (last.currency !== currency) continue
    if (now - last.at > maxAge(one)) continue
    quotes.push({
      shop: one.shop,
      cents: last.cents,
      currency: last.currency,
      at: last.at,
      ...(one.url ? { url: one.url } : {}),
    })
  }
  const searchResults = row.rivalSearch?.results
  if (Array.isArray(searchResults)) {
    for (const hit of searchResults) {
      if (!hit || !hit.counted || !valid(hit.price) || hit.price <= 0) continue
      if (now - hit.at > SEARCH_FRESH_MS) continue
      quotes.push({
        shop: hit.domain,
        cents: hit.price,
        currency,
        at: hit.at,
        ...(hit.url ? { url: hit.url } : {}),
      })
    }
  }
  return quotes
}

function buildInputForRow(
  here: ServerHere,
  table: Table,
  row: Row,
  rivalsByRow: ReadonlyMap<string, Rival[]>,
  now: number,
): SuggestionInput | null {
  const priceField = table.sell?.price
  if (!priceField) return null
  const house = here.one('house', 'house')
  const currency = currencyOf(here, table)
  const rawPrice = centsIn(row.values[priceField], currency)
  const currentPrice = rawPrice !== undefined && Number.isSafeInteger(rawPrice) && rawPrice >= 0 ? rawPrice : null
  const rawCost = costFor(here, table, row)
  const cost = rawCost !== undefined && Number.isSafeInteger(rawCost) && rawCost > 0 ? rawCost : null
  const resolvedFloor = marginFloorFor(house, table, row)
  const floorBps = Math.round(resolvedFloor.pct * 100)
  const staticFloor = row.priceRule && valid(row.priceRule.floor) && row.priceRule.floor > 0 ? row.priceRule.floor : null
  const rivals = collectRivalQuotes(row, rivalsByRow.get(row.id) ?? [], currency, now)
  return {
    row: row.id,
    table: table.id,
    name: nameOfRow(table, row),
    code: codeOfRow(table, row),
    currency,
    currentPrice,
    cost,
    floorBps,
    floorSource: resolvedFloor.source,
    staticFloor,
    rivals,
  }
}

function indexRivals(here: ServerHere): Map<string, Rival[]> {
  const byRow = new Map<string, Rival[]>()
  for (const one of here.all('rival')) {
    const list = byRow.get(one.row)
    if (list) list.push(one)
    else byRow.set(one.row, [one])
  }
  return byRow
}

function decisionToView(decision: SuggestionDecision): PriceSuggestionView {
  const reason: SuggestionReason = decision.reason === 'manual' ? 'below_margin_floor' : decision.reason
  return {
    row: decision.row,
    table: decision.table,
    name: decision.name,
    code: decision.code,
    currency: decision.currency,
    reason,
    action: decision.reason === 'below_margin_floor'
      ? 'raise_to_floor'
      : decision.reason === 'rival_below_floor'
        ? 'hold_floor'
        : decision.reason === 'overpriced_vs_rival'
          ? 'match_rival'
          : decision.reason === 'underpriced_vs_rival'
            ? 'raise_toward_rival'
            : 'review_cost',
    status: decision.status,
    fingerprint: decision.fingerprint,
    currentPrice: decision.priorPrice,
    cost: decision.cost,
    currentMarginBps: null,
    suggestedMarginBps: null,
    floorBps: 0,
    floorSource: 'default',
    marginFloor: decision.floorPrice,
    floorPrice: decision.floorPrice,
    rivalCount: decision.rivalMin !== null ? 1 : 0,
    rivalMin: decision.rivalMin,
    rivalMinShop: null,
    rivalMedian: decision.rivalMin,
    rivalMax: decision.rivalMin,
    rivalLatestAt: null,
    rivalBelowFloor: decision.floorPrice !== null && decision.rivalMin !== null && decision.rivalMin < decision.floorPrice,
    suggestedPrice: decision.suggestedPrice,
    deltaMinor: decision.suggestedPrice !== null && decision.priorPrice !== null
      ? decision.suggestedPrice - decision.priorPrice
      : null,
    gapVsRivalBps: null,
    decision: {
      status: decision.status,
      actor: decision.actor,
      reason: decision.note,
      at: decision.at,
      priorPrice: decision.priorPrice,
      ...(decision.appliedPrice !== undefined ? { appliedPrice: decision.appliedPrice } : {}),
      ...(decision.runId ? { runId: decision.runId } : {}),
    },
  }
}

/** GET /modules/goods/price-suggestions — strictly owner-only. */
export async function listPriceSuggestions(
  here: ServerHere,
  who: string,
  query: URLSearchParams,
  files: ScopedFiles | undefined,
  now = Date.now(),
): Promise<Response> {
  const me = here.one('person', who)
  if (!canManagePriceSuggestions(me)) return reply({ error: 'forbidden' }, 403)

  const statusParam = (query.get('status') ?? 'pending').trim()
  if (!STATUS_SET.has(statusParam)) return reply({ error: 'invalid_status' }, 422)
  const reasonParam = query.get('reason')?.trim() || undefined
  if (reasonParam && !REASON_SET.has(reasonParam)) return reply({ error: 'invalid_reason' }, 422)

  const floorBpsOverride = parseOptionalInt(query.get('floorBps') ?? undefined, 0, MAX_BPS)
  const overpricedBps = parseOptionalInt(query.get('overpricedBps') ?? undefined, 0, MAX_BPS)
  const underpricedBps = parseOptionalInt(query.get('underpricedBps') ?? undefined, 0, MAX_BPS)
  const undercutMinor = parseOptionalInt(query.get('undercutMinor') ?? undefined, 0, Number.MAX_SAFE_INTEGER)
  if (floorBpsOverride === 'invalid' || overpricedBps === 'invalid' || underpricedBps === 'invalid' || undercutMinor === 'invalid') {
    return reply({ error: 'invalid_query' }, 422)
  }

  const opts: SuggestionOptions = {
    ...(floorBpsOverride !== undefined ? { floorBpsOverride } : {}),
    ...(overpricedBps !== undefined ? { overpricedBps } : {}),
    ...(underpricedBps !== undefined ? { underpricedBps } : {}),
    ...(undercutMinor !== undefined ? { undercutMinor } : {}),
  }

  const tables = new Map(here.all('table').filter((t) => !!t.sell?.price).map((t) => [t.id, t]))
  const rivalsByRow = indexRivals(here)
  const inputs: SuggestionInput[] = []
  for (const row of here.all('row')) {
    if (row.bin || row.joined) continue
    const table = tables.get(row.table)
    if (!table) continue
    const input = buildInputForRow(here, table, row, rivalsByRow, now)
    if (input) inputs.push(input)
  }

  const state = await readState(files)
  const handledFingerprints = new Set(state.decisions.map((d) => d.fingerprint))
  const queue = buildPriceSuggestionQueue(inputs, opts)

  const pendingItems: PriceSuggestionView[] = []
  const byReason = emptyReasonCounts()
  for (const item of queue.items) {
    if (handledFingerprints.has(item.fingerprint)) continue
    pendingItems.push(item)
    byReason[item.reason] += 1
  }

  const appliedDecisions = state.decisions.filter((d) => d.status === 'applied').slice().reverse()
  const dismissedDecisions = state.decisions.filter((d) => d.status === 'dismissed').slice().reverse()

  let items: PriceSuggestionView[]
  if (statusParam === 'pending') {
    items = pendingItems
  } else if (statusParam === 'applied') {
    items = appliedDecisions.map(decisionToView)
  } else if (statusParam === 'dismissed') {
    items = dismissedDecisions.map(decisionToView)
  } else {
    items = [
      ...pendingItems,
      ...state.decisions.slice().reverse().map(decisionToView),
    ]
  }

  if (reasonParam) {
    items = items.filter((item) => item.reason === reasonParam)
  }

  return reply({
    summary: {
      total: pendingItems.length,
      pending: pendingItems.length,
      applied: appliedDecisions.length,
      dismissed: dismissedDecisions.length,
      byReason,
    },
    items,
    generatedAt: now,
  })
}

/** POST /modules/goods/price-suggestions/approve — strictly owner-only, audited via PriceRun. */
export async function approvePriceSuggestion(
  here: ServerHere,
  who: string,
  body: Record<string, unknown>,
  files: ScopedFiles | undefined,
  commit: (changes: Change[]) => Promise<boolean>,
  now = Date.now(),
): Promise<Response> {
  const me = here.one('person', who)
  if (!canManagePriceSuggestions(me)) return reply({ error: 'forbidden' }, 403)

  const rowId = typeof body.row === 'string' ? body.row.trim() : ''
  if (!rowId) return reply({ error: 'invalid_row' }, 422)
  const row = here.one('row', rowId)
  if (!row || row.bin || row.joined) return reply({ error: 'row_not_found' }, 404)
  const table = here.one('table', row.table)
  const priceField = table?.sell?.price
  if (!table || !priceField) return reply({ error: 'no_price_field' }, 422)

  const floorBpsOverride = parseOptionalInt(body.floorBps, 0, MAX_BPS)
  if (floorBpsOverride === 'invalid') return reply({ error: 'invalid_floor_bps' }, 422)

  const input = buildInputForRow(here, table, row, indexRivals(here), now)
  if (!input) return reply({ error: 'no_price_field' }, 422)
  const suggestion = suggestPrice(input, floorBpsOverride !== undefined ? { floorBpsOverride } : {})

  let nextPrice: number
  if (body.price !== undefined) {
    if (typeof body.price !== 'number' || !Number.isSafeInteger(body.price) || body.price <= 0) {
      return reply({ error: 'invalid_price' }, 422)
    }
    nextPrice = body.price
  } else if (suggestion?.suggestedPrice !== null && suggestion?.suggestedPrice !== undefined) {
    nextPrice = suggestion.suggestedPrice
  } else {
    return reply({ error: 'price_required' }, 422)
  }

  const note = typeof body.reason === 'string' ? body.reason.trim() : ''
  if (note.length > 250) return reply({ error: 'reason_too_long' }, 422)

  // Safety checks: never silently sell below cost or floor.
  if (input.cost !== null && nextPrice < input.cost) {
    return reply({ error: 'below_cost', cost: input.cost, price: nextPrice }, 422)
  }
  if (row.priceRule && !row.priceRule.soft && nextPrice < row.priceRule.floor) {
    return reply({ error: 'below_static_floor', floor: row.priceRule.floor, price: nextPrice }, 422)
  }
  const effectiveFloorBps = floorBpsOverride !== undefined ? floorBpsOverride : (Number.isSafeInteger(input.floorBps) && input.floorBps >= 0 ? input.floorBps : DEFAULT_FLOOR_BPS)
  const computedMarginFloor = input.cost !== null ? computeMarginFloor(input.cost, effectiveFloorBps) : null
  const staticFloor = input.staticFloor ?? null
  const effectiveFloor = suggestion?.floorPrice
    ?? (computedMarginFloor !== null && staticFloor !== null
      ? Math.max(computedMarginFloor, staticFloor)
      : computedMarginFloor ?? staticFloor)
  if (effectiveFloor !== null && nextPrice < effectiveFloor && !(body.allowBelowFloor === true && note.length > 0)) {
    return reply({ error: 'below_margin_floor', floorPrice: effectiveFloor, price: nextPrice }, 422)
  }

  const previous = input.currentPrice
  if (previous === nextPrice) {
    return reply({ error: 'unchanged' }, 409)
  }

  const limit = row.priceRule?.limit ?? DEFAULT_LIMIT
  const isLarge = previous !== null && previous > 0
    && BigInt(Math.abs(nextPrice - previous)) * 100n > BigInt(previous) * BigInt(limit)

  const auditReason = note || (suggestion ? `Price suggestion (${suggestion.reason})` : 'Owner price suggestion approval')
  const runId = makeRunId()
  const line: PriceMove = {
    row: row.id,
    field: priceField,
    currency: input.currency,
    previous,
    next: nextPrice,
    before: previous,
    after: nextPrice,
    prior: row.priceSign?.id ?? null,
  }
  const run: PriceRun = {
    id: runId,
    by: who,
    at: now,
    lines: [line],
    reason: auditReason,
    large: isLarge || body.confirmLarge === true,
  }
  const nextRow: Row = {
    ...row,
    values: setPriceValue(row, priceField, nextPrice, input.currency),
    at: now,
    by: who,
    priceSign: {
      id: runId,
      field: priceField,
      large: run.large,
    },
  }
  const changes: Change[] = [
    { id: newId(), of: 'priceRun', item: run.id, was: null, now: run, by: who, at: now },
    { id: newId(), of: 'row', item: row.id, was: row, now: nextRow, by: who, at: now },
  ]
  await commit(changes)

  const state = await readState(files)
  const decision: SuggestionDecision = {
    id: newId(),
    row: row.id,
    table: table.id,
    name: input.name,
    code: input.code,
    currency: input.currency,
    reason: suggestion?.reason ?? 'manual',
    status: 'applied',
    fingerprint: suggestion?.fingerprint ?? `${row.id}|manual|${previous ?? 'null'}|${nextPrice}`,
    priorPrice: previous,
    appliedPrice: nextPrice,
    suggestedPrice: suggestion?.suggestedPrice ?? null,
    cost: input.cost,
    floorPrice: effectiveFloor,
    rivalMin: suggestion?.rivalMin ?? null,
    runId,
    actor: who,
    note: auditReason,
    at: now,
  }
  state.decisions.push(decision)
  await writeState(files, state, who)

  return reply({
    ok: true,
    status: 'applied' as SuggestionStatus,
    row: row.id,
    priorPrice: previous,
    appliedPrice: nextPrice,
    runId,
    actor: who,
    reason: auditReason,
    at: now,
  })
}

/** POST /modules/goods/price-suggestions/dismiss — strictly owner-only, records reason. */
export async function dismissPriceSuggestion(
  here: ServerHere,
  who: string,
  body: Record<string, unknown>,
  files: ScopedFiles | undefined,
  now = Date.now(),
): Promise<Response> {
  const me = here.one('person', who)
  if (!canManagePriceSuggestions(me)) return reply({ error: 'forbidden' }, 403)

  const rowId = typeof body.row === 'string' ? body.row.trim() : ''
  if (!rowId) return reply({ error: 'invalid_row' }, 422)
  const row = here.one('row', rowId)
  if (!row || row.bin || row.joined) return reply({ error: 'row_not_found' }, 404)
  const table = here.one('table', row.table)
  if (!table || !table.sell?.price) return reply({ error: 'no_price_field' }, 422)

  const note = typeof body.reason === 'string' ? body.reason.trim() : ''
  if (!note) return reply({ error: 'reason_required' }, 422)
  if (note.length > 300) return reply({ error: 'reason_too_long' }, 422)

  const floorBpsOverride = parseOptionalInt(body.floorBps, 0, MAX_BPS)
  if (floorBpsOverride === 'invalid') return reply({ error: 'invalid_floor_bps' }, 422)

  const input = buildInputForRow(here, table, row, indexRivals(here), now)
  if (!input) return reply({ error: 'no_price_field' }, 422)
  const suggestion = suggestPrice(input, floorBpsOverride !== undefined ? { floorBpsOverride } : {})
  if (!suggestion) return reply({ error: 'no_suggestion' }, 404)

  const state = await readState(files)
  const decision: SuggestionDecision = {
    id: newId(),
    row: row.id,
    table: table.id,
    name: input.name,
    code: input.code,
    currency: input.currency,
    reason: suggestion.reason,
    status: 'dismissed',
    fingerprint: suggestion.fingerprint,
    priorPrice: suggestion.currentPrice,
    suggestedPrice: suggestion.suggestedPrice,
    cost: suggestion.cost,
    floorPrice: suggestion.floorPrice,
    rivalMin: suggestion.rivalMin,
    actor: who,
    note,
    at: now,
  }
  state.decisions.push(decision)
  await writeState(files, state, who)

  return reply({
    ok: true,
    status: 'dismissed' as SuggestionStatus,
    row: row.id,
    suggestionReason: suggestion.reason,
    actor: who,
    reason: note,
    at: now,
  })
}
