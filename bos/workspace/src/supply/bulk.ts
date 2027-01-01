// Bulk approval, refusal and persistent undo for supplier code matches, plus the recent-matches undo list.
// Every decision appends to Pair.steps with a shared batch id so a whole run can be undone later without deleting history.
import type { Box } from '../base/box.ts'
import { works, type World } from '../base/line.ts'
import { rowName } from '../base/links.ts'
import { newId, type Change, type Pair, type PairStep, type Person } from '../base/model.ts'
import type { ServerHere } from '../base/server-kind.ts'
import { codeOf, shelves } from '../buying/find.ts'
import { knowsNoSuppliers, limitsOf } from '../roles/rights.ts'
import { tableLot } from '../roles/things.ts'
import type { Chip } from './match/score.ts'
import { pairId, standsAt } from './pairs.ts'
import { canReview } from './review.ts'
import { pointsFor, workOf, type Their, type Work } from './work.ts'

export const DEFAULT_RECENT_DAYS = 7
export const MAX_BULK = 500
export const MAX_RECENT = 200
const DAY = 86_400_000
const BATCH_ID = /^[\w-]{6,64}$/
const batchOf = (raw: unknown): string | undefined => (typeof raw === 'string' && BATCH_ID.test(raw.trim()) ? raw.trim() : undefined)
const VALID_CHIPS = new Set<Chip>(['colour', 'size', 'kind', 'model', 'brand'])
const EXACT_HOW = new Set<PairStep['how']>(['barcode', 'model', 'code'])
const VARIANT_DIFFS = new Set(['brand', 'colour', 'size', 'kind', 'model', 'length', 'volume', 'weight', 'power', 'storage', 'charge', 'box', 'set', 'pieces', 'unit', 'pack'])

/** True when any scoring point disagrees on brand, model, kind, or a variant/pack fact (colour, size, pieces, set, unit, pack, box, etc.). */
export const hasVariantMismatch = (points: readonly { is: string; of: string; fact?: string }[]): boolean =>
  points.some((p) => p.is === 'differs' && VARIANT_DIFFS.has(p.fact ?? p.of))

export type MatchWhy =
  | 'invalid'
  | 'duplicate'
  | 'gone'
  | 'name_unconfirmed'
  | 'brand_mismatch'
  | 'variant_mismatch'
  | 'already_matched'
  | 'already_held'
  | 'conflict'
  | 'duplicate_target'
  | 'not_active'
  | 'not_matched'

export interface BulkItemInput { seller: string; code: string; row?: string; how?: PairStep['how']; score?: number }
export interface BulkItemOutcome { key: string; seller: string; code: string; row?: string; ok: boolean; stepId?: string; why?: MatchWhy; by?: string }
export interface BulkApproveResult { batch: string; approved: number; items: BulkItemOutcome[] }
export interface BulkExactResult { batch?: string; dryRun: boolean; count: number; approved: number; kept: Partial<Record<MatchWhy, number>>; items: BulkItemOutcome[] }
export interface BulkRefuseResult { batch: string; refused: number; items: BulkItemOutcome[] }
export interface BulkKeepResult { batch: string; kept: number; items: BulkItemOutcome[] }
export interface BulkUndoResult { batch: string; undone: number; items: BulkItemOutcome[] }
export interface RecentMatch {
  key: string
  pairId: string
  stepId: string
  seller: string
  who: string
  code: string
  supplierName: string
  row: string
  rowName: string
  rowCode: string
  how: NonNullable<PairStep['how']>
  score?: number
  by: string
  at: number
  batch?: string
}
export interface RecentBatch { batch: string; by: string; at: number; count: number; kind?: 'held' | 'kept' | 'refused' }
export interface RecentResult { scope: 'mine' | 'all'; days: number; truncated: boolean; items: RecentMatch[]; batches: RecentBatch[] }

export function mayManageMatches(here: World, me: Person | undefined): boolean {
  if (!me || !works(me) || me.agent || me.access === 'guest') return false
  // Changing products is not enough: these answers name the supplier.
  if (knowsNoSuppliers(here, me)) return false
  const limits = limitsOf(here, me), tables = shelves(here)
  return limits.every(({ roles }) => !tables.length || tables.some((table) => roles.some((role) => tableLot(role, table.id).change)))
}

export const mayViewAllRecent = (here: World, me: Person | undefined): boolean => canReview(here, me)

const normCode = (code: string) => code.trim().toUpperCase()
const keyOf = (seller: string, code: string) => `${seller}/${code.trim()}`
const asBox = (here: World): Box => here as unknown as Box

function buildChanges(before: Map<string, Pair | undefined>, after: Map<string, Pair>, who: string, at: number): Change[] {
  const changes: Change[] = []
  for (const [id, now] of after) {
    const was = before.get(id) ?? null
    changes.push({ id: newId(), of: 'pair', item: id, was, now, by: who, at })
  }
  return changes
}

function appendStep(
  here: World,
  before: Map<string, Pair | undefined>,
  after: Map<string, Pair>,
  seller: string,
  code: string,
  step: PairStep,
  who: string,
  at: number,
): Pair {
  const id = pairId(seller, code)
  const current = after.get(id) ?? here.one('pair', id)
  if (!before.has(id)) before.set(id, here.one('pair', id))
  const next: Pair = current
    ? { ...current, steps: [...current.steps, step], at }
    : { id, seller, code: code.trim(), steps: [step], by: who, at }
  after.set(id, next)
  return next
}

/** Approve a chosen list of supplier match suggestions in one audited batch. */
export function planBulkApprove(
  here: World,
  who: string,
  input: { items: readonly BulkItemInput[]; confirmName?: boolean; replace?: boolean; batch?: string },
  now = Date.now(),
  knownWork?: Work,
): { changes: Change[]; result: BulkApproveResult } {
  const work = knownWork ?? workOf(asBox(here), now)
  const batch = batchOf(input.batch) ?? newId()
  const before = new Map<string, Pair | undefined>(), after = new Map<string, Pair>()
  // Track which supplier code currently holds (seller, row), updated as this batch proceeds.
  const heldByRow = new Map<string, Pair>()
  for (const pair of here.all('pair')) {
    const row = standsAt(pair).held?.row
    if (row) heldByRow.set(`${pair.seller} ${row}`, pair)
  }
  const seen = new Set<string>()
  const items: BulkItemOutcome[] = []
  let approved = 0

  for (const raw of input.items) {
    const seller = typeof raw?.seller === 'string' ? raw.seller.trim() : ''
    const code = typeof raw?.code === 'string' ? raw.code.trim() : ''
    const row = typeof raw?.row === 'string' ? raw.row.trim() : ''
    const key = keyOf(seller, code)
    if (!seller || !code || !row) { items.push({ key, seller, code, row, ok: false, why: 'invalid' }); continue }
    const dedup = `${seller}\0${normCode(code)}`
    if (seen.has(dedup)) { items.push({ key, seller, code, row, ok: false, why: 'duplicate' }); continue }
    seen.add(dedup)

    const target = here.one('row', row)
    if (!target || target.bin) { items.push({ key, seller, code, row, ok: false, why: 'gone' }); continue }

    const pair = after.get(pairId(seller, code)) ?? here.one('pair', pairId(seller, code))
    const current = standsAt(pair).held
    if (current?.row === row) { items.push({ key, seller, code, row, ok: false, why: 'already_matched' }); continue }
    if (current && current.row !== row && !input.replace) {
      items.push({ key, seller, code, row, ok: false, why: 'already_held', by: current.row })
      continue
    }

    const rowKey = `${seller} ${row}`
    const conflict = heldByRow.get(rowKey)
    // Report an existing match on this product before variant mismatch (unless replacing it,
    // in which case all mismatch/confirmation checks must pass before detaching the old code).
    if (conflict && normCode(conflict.code) !== normCode(code) && !input.replace) {
      items.push({ key, seller, code, row, ok: false, why: 'conflict', by: conflict.code })
      continue
    }

    // Re-weigh against live supplier sheets to enforce brand and name-guess guards server-side.
    const their = work.byKey.get(key) ?? work.theirs.find((one) => one.seller === seller && normCode(one.code) === normCode(code))
    const how: NonNullable<PairStep['how']> = raw.how ?? (their?.found?.row === row ? their.found.how : 'hand')
    const effectiveHow: NonNullable<PairStep['how']> = their?.found?.row === row && their.found.how === 'name' && raw.how !== 'hand' ? 'name' : how
    if (their && effectiveHow !== 'hand') {
      const points = their.found?.row === row ? their.points : pointsFor(work, their, row)
      if (points.some((p) => p.is === 'differs' && p.of === 'brand')) {
        items.push({ key, seller, code, row, ok: false, why: 'brand_mismatch' })
        continue
      }
      if (hasVariantMismatch(points)) {
        items.push({ key, seller, code, row, ok: false, why: 'variant_mismatch' })
        continue
      }
    }
    if (effectiveHow === 'name' && !input.confirmName) {
      items.push({ key, seller, code, row, ok: false, why: 'name_unconfirmed' })
      continue
    }

    if (conflict && normCode(conflict.code) !== normCode(code)) {
      const offStep: PairStep = { id: newId(), to: 'off', row, by: who, at: now, batch, note: 'replaced' }
      appendStep(here, before, after, conflict.seller, conflict.code, offStep, who, now)
    }

    if (current && current.row !== row && input.replace) {
      heldByRow.delete(`${seller} ${current.row}`)
    }
    const score = raw.score ?? (their?.found?.row === row ? their.found.score : undefined)
    const step: PairStep = { id: newId(), to: 'held', row, by: who, at: now, how: effectiveHow, ...(score === undefined ? {} : { score }), batch }
    const nextPair = appendStep(here, before, after, seller, code, step, who, now)
    heldByRow.set(rowKey, nextPair)
    approved += 1
    items.push({ key, seller, code, row, ok: true, stepId: step.id })
  }

  return { changes: buildChanges(before, after, who, now), result: { batch, approved, items } }
}

/** Re-evaluate today's catalogue and approve every proven-exact (barcode/model/code) waiting match without touching name guesses or conflicts. */
export function planExactApprove(
  here: World,
  who: string,
  input: { seller?: string; dryRun?: boolean },
  now = Date.now(),
  knownWork?: Work,
): { changes: Change[]; result: BulkExactResult } {
  const work = knownWork ?? workOf(asBox(here), now)
  const kept: Partial<Record<MatchWhy, number>> = {}
  const bump = (why: MatchWhy) => { kept[why] = (kept[why] ?? 0) + 1 }
  const heldByRow = new Map<string, string>()
  for (const pair of here.all('pair')) {
    const row = standsAt(pair).held?.row
    if (row) heldByRow.set(`${pair.seller} ${row}`, pair.code)
  }

  const candidates: Their[] = []
  const targetCount = new Map<string, number>()

  for (const one of work.theirs) {
    if (input.seller && one.seller !== input.seller) continue
    if (one.held) continue
    if (one.found?.reason?.why === 'rivals') { bump('duplicate_target'); continue }
    if (one.heap !== 'sure' || !one.found) continue
    if (!EXACT_HOW.has(one.found.how)) { bump('name_unconfirmed'); continue }
    const row = here.one('row', one.found.row)
    if (!row || row.bin) { bump('gone'); continue }
    const pair = here.one('pair', pairId(one.seller, one.code))
    if (standsAt(pair).held) { bump('already_held'); continue }
    if (one.points.some((p) => p.is === 'differs' && p.of === 'brand')) { bump('brand_mismatch'); continue }
    if (hasVariantMismatch(one.points)) { bump('variant_mismatch'); continue }
    const rowKey = `${one.seller} ${one.found.row}`
    if (heldByRow.has(rowKey)) { bump('conflict'); continue }
    targetCount.set(rowKey, (targetCount.get(rowKey) ?? 0) + 1)
    candidates.push(one)
  }

  const ready: Their[] = []
  for (const one of candidates) {
    const rowKey = `${one.seller} ${one.found!.row}`
    if ((targetCount.get(rowKey) ?? 0) > 1) { bump('duplicate_target'); continue }
    ready.push(one)
  }

  if (input.dryRun) {
    return {
      changes: [],
      result: {
        dryRun: true,
        count: ready.length,
        approved: 0,
        kept,
        items: ready.slice(0, 50).map((one) => ({ key: one.key, seller: one.seller, code: one.code, row: one.found!.row, ok: true })),
      },
    }
  }

  const batch = newId()
  const before = new Map<string, Pair | undefined>(), after = new Map<string, Pair>()
  const items: BulkItemOutcome[] = []
  for (const one of ready.slice(0, MAX_BULK)) {
    const step: PairStep = { id: newId(), to: 'held', row: one.found!.row, by: who, at: now, how: one.found!.how, score: one.found!.score, batch }
    appendStep(here, before, after, one.seller, one.code, step, who, now)
    items.push({ key: one.key, seller: one.seller, code: one.code, row: one.found!.row, ok: true, stepId: step.id })
  }
  return {
    changes: buildChanges(before, after, who, now),
    result: { batch, dryRun: false, count: ready.length, approved: items.length, kept, items },
  }
}

/** Refuse a chosen list of match suggestions with one required reason (chips and/or text note). */
export function planBulkRefuse(
  here: World,
  who: string,
  input: { items: readonly BulkItemInput[]; why?: readonly Chip[]; note?: string; batch?: string },
  now = Date.now(),
): { changes: Change[]; result: BulkRefuseResult } {
  const batch = batchOf(input.batch) ?? newId()
  const why = (input.why ?? []).filter((c): c is Chip => VALID_CHIPS.has(c))
  const note = input.note?.trim() ?? ''
  const before = new Map<string, Pair | undefined>(), after = new Map<string, Pair>()
  const seen = new Set<string>()
  const items: BulkItemOutcome[] = []
  let refused = 0

  for (const raw of input.items) {
    const seller = typeof raw?.seller === 'string' ? raw.seller.trim() : ''
    const code = typeof raw?.code === 'string' ? raw.code.trim() : ''
    const row = typeof raw?.row === 'string' ? raw.row.trim() : ''
    const key = keyOf(seller, code)
    if (!seller || !code || !row) { items.push({ key, seller, code, row, ok: false, why: 'invalid' }); continue }
    const dedup = `${seller}\0${normCode(code)}\0${row}`
    if (seen.has(dedup)) { items.push({ key, seller, code, row, ok: false, why: 'duplicate' }); continue }
    seen.add(dedup)
    const step: PairStep = { id: newId(), to: 'refused', row, by: who, at: now, ...(why.length ? { why } : {}), ...(note ? { note } : {}), batch }
    appendStep(here, before, after, seller, code, step, who, now)
    refused += 1
    items.push({ key, seller, code, row, ok: true, stepId: step.id })
  }

  return { changes: buildChanges(before, after, who, now), result: { batch, refused, items } }
}

/** Another code of the same supplier that stands on one of their lists and is this thing of ours as well. */
export function twinOf(here: World, seller: string, code: string, row: string): string | undefined {
  const lists = here.all('supply').filter((one) => one.seller === seller && !one.off), mine = normCode(code)
  return here.all('pair').find((pair) => pair.seller === seller && normCode(pair.code) !== mine && standsAt(pair).held?.row === row && lists.some((list) => list.lines.some((line) => normCode(line.code) === normCode(pair.code))))?.code
}
/** Has another code of that supplier been given the thing this one would have again? */
export function givenSince(here: World, pair: Pair, at: number): boolean {
  const row = standsAt(pair).held?.row
  return !!row && here.all('pair').some((one) => { const held = one.seller === pair.seller && one.id !== pair.id ? standsAt(one).held : undefined; return held?.row === row && held.at > at })
}
/** Looked at again, and right: one step for each, in a batch that can be taken back. Two codes of one supplier on one thing are not both right, so neither is kept until one is parted. */
export function planBulkKeep(
  here: World,
  who: string,
  input: { items: readonly BulkItemInput[]; batch?: string },
  now = Date.now(),
): { changes: Change[]; result: BulkKeepResult } {
  const batch = batchOf(input.batch) ?? newId(), before = new Map<string, Pair | undefined>(), after = new Map<string, Pair>(), seen = new Set<string>(), items: BulkItemOutcome[] = []
  let kept = 0
  for (const raw of input.items) {
    const seller = typeof raw?.seller === 'string' ? raw.seller.trim() : '', code = typeof raw?.code === 'string' ? raw.code.trim() : '', row = typeof raw?.row === 'string' ? raw.row.trim() : '', key = keyOf(seller, code)
    const no = (why: MatchWhy, by?: string) => { items.push({ key, seller, code, row, ok: false, why, ...(by ? { by } : {}) }) }
    if (!seller || !code || !row) { no('invalid'); continue }
    if (seen.has(`${seller}\0${normCode(code)}`)) { no('duplicate'); continue }
    seen.add(`${seller}\0${normCode(code)}`)
    // It was parted, or matched to something else, while this page stood open.
    if (standsAt(here.one('pair', pairId(seller, code))).held?.row !== row) { no('not_matched'); continue }
    const target = here.one('row', row); if (!target || target.bin) { no('gone'); continue }
    const twin = twinOf(here, seller, code, row); if (twin) { no('duplicate_target', twin); continue }
    const step: PairStep = { id: newId(), to: 'kept', row, by: who, at: now, batch }
    appendStep(here, before, after, seller, code, step, who, now); kept += 1
    items.push({ key, seller, code, row, ok: true, stepId: step.id })
  }
  return { changes: buildChanges(before, after, who, now), result: { batch, kept, items } }
}

/** Undo an entire bulk match batch (by `batch` id) or a chosen list of active matches, appending `'off'` steps so history stays intact. */
export function planBulkUndo(
  here: World,
  who: string,
  input: { batch?: string; items?: readonly { seller: string; code: string }[]; note?: string },
  now = Date.now(),
): { changes: Change[]; result: BulkUndoResult } {
  const undoBatch = newId()
  const note = input.note?.trim() || 'undo'
  const before = new Map<string, Pair | undefined>(), after = new Map<string, Pair>()
  const items: BulkItemOutcome[] = []
  let undone = 0

  if (input.batch) {
    const targetBatch = input.batch.trim()
    const pairs = here.all('pair').filter((pair) => pair.steps.some((step) => step.batch === targetBatch && !step.undoes))
    // New matches go first: what stood on the thing before may then have it again.
    const lastOf = (pair: Pair) => pair.steps.at(-1)!, order = [...pairs].sort((a, z) => Number(lastOf(z).to === 'held') - Number(lastOf(a).to === 'held'))
    const taken = new Map<string, { code: string; at: number }>(); for (const pair of here.all('pair')) { const held = standsAt(pair).held; if (held && held.at >= (taken.get(`${pair.seller} ${held.row}`)?.at ?? 0)) taken.set(`${pair.seller} ${held.row}`, { code: pair.code, at: held.at }) }
    for (const pair of order) {
      const key = keyOf(pair.seller, pair.code), last = lastOf(pair), no = (why: MatchWhy, by?: string) => { items.push({ key, seller: pair.seller, code: pair.code, ok: false, why, ...(by ? { by } : {}) }) }
      if (last.batch !== targetBatch || last.undoes || now >= last.at + 7 * DAY) { no('not_active'); continue }
      const step: PairStep = { id: newId(), to: 'off', row: last.row, by: who, at: now, batch: undoBatch, undoes: last.id, note }
      const back = standsAt({ steps: [...pair.steps, step] }).held?.row, place = `${pair.seller} ${back}`, other = back && last.to !== 'kept' ? taken.get(place) : undefined
      // Another code was given the thing since. Two that had it both before are put back as they were, for somebody to settle.
      if (other && normCode(other.code) !== normCode(pair.code) && other.at > last.at) { no('conflict', other.code); continue }
      if (last.to === 'held') taken.delete(`${pair.seller} ${last.row}`)
      if (back) taken.set(place, { code: pair.code, at: last.at })
      appendStep(here, before, after, pair.seller, pair.code, step, who, now)
      undone += 1
      items.push({ key, seller: pair.seller, code: pair.code, row: last.row, ok: true, stepId: step.id })
    }
  } else {
    const seen = new Set<string>()
    for (const raw of input.items ?? []) {
      const seller = typeof raw?.seller === 'string' ? raw.seller.trim() : ''
      const code = typeof raw?.code === 'string' ? raw.code.trim() : ''
      const key = keyOf(seller, code)
      if (!seller || !code) { items.push({ key, seller, code, ok: false, why: 'invalid' }); continue }
      const dedup = `${seller}\0${normCode(code)}`
      if (seen.has(dedup)) { items.push({ key, seller, code, ok: false, why: 'duplicate' }); continue }
      seen.add(dedup)
      const pair = after.get(pairId(seller, code)) ?? here.one('pair', pairId(seller, code))
      const held = standsAt(pair).held
      if (!pair || !held || now>=held.at+7*DAY || pair.steps.at(-1)?.id!==held.stepId) {
        items.push({ key, seller, code, ok: false, why: 'not_active' })
        continue
      }
      const step: PairStep = { id: newId(), to: 'off', row: held.row, by: who, at: now, batch: undoBatch, ...(held.stepId ? { undoes: held.stepId } : {}), note }
      appendStep(here, before, after, pair.seller, pair.code, step, who, now)
      undone += 1
      items.push({ key, seller: pair.seller, code: pair.code, row: held.row, ok: true, stepId: step.id })
    }
  }

  return { changes: buildChanges(before, after, who, now), result: { batch: undoBatch, undone, items } }
}

/** Currently active supplier matches decided within the last N days, newest first, without any supplier buying/cost price. */
export function recentMatches(
  here: World,
  who: string,
  input: { scope?: 'mine' | 'all'; days?: number } = {},
  now = Date.now(),
): RecentResult {
  const house = here.one('house', 'house')
  const configured = house?.matchRecentDays
  const rawDays = input.days ?? (typeof configured === 'number' && Number.isInteger(configured) && configured > 0 ? configured : DEFAULT_RECENT_DAYS)
  const days = Math.min(90, Math.max(1, rawDays))
  const scope = input.scope ?? 'mine'
  const cutoff = now - days * DAY
  const box = asBox(here)

  // Map (seller, normalized code) -> supplier line name (no prices!)
  const names = new Map<string, string>()
  for (const list of here.all('supply')) {
    if (list.off) continue
    for (const line of list.lines) {
      const k = `${list.seller}\0${normCode(line.code)}`
      if (!names.has(k) && line.name) names.set(k, line.name)
    }
  }

  const all: RecentMatch[] = []
  for (const pair of here.all('pair')) {
    const held = standsAt(pair).held
    if (!held || held.at < cutoff) continue
    if (scope === 'mine' && held.by !== who) continue
    const sellerName = rowName(box, pair.seller) || here.all('supply').find((s) => s.seller === pair.seller)?.name || pair.seller
    all.push({
      key: keyOf(pair.seller, pair.code),
      pairId: pair.id,
      stepId: held.stepId ?? '',
      seller: pair.seller,
      who: sellerName,
      code: pair.code,
      supplierName: names.get(`${pair.seller}\0${normCode(pair.code)}`) ?? pair.code,
      row: held.row,
      rowName: rowName(box, held.row) || held.row,
      rowCode: codeOf(box, held.row),
      how: held.how,
      ...(held.score === undefined ? {} : { score: held.score }),
      by: held.by,
      at: held.at,
      ...(held.batch ? { batch: held.batch } : {}),
    })
  }
  all.sort((a, z) => z.at - a.at || a.key.localeCompare(z.key))
  const truncated = all.length > MAX_RECENT
  const items = all.slice(0, MAX_RECENT)

  const byBatch = new Map<string, RecentBatch>()
  for (const item of items) {
    if (!item.batch) continue
    const had = byBatch.get(item.batch)
    if (had) { had.count += 1; if (item.at > had.at) had.at = item.at }
    else byBatch.set(item.batch, { batch: item.batch, by: item.by, at: item.at, count: 1, kind: 'held' })
  }
  for (const pair of here.all('pair')) {
    const last = pair.steps.at(-1)
    if (!last || !last.batch || last.undoes || (last.to !== 'kept' && last.to !== 'refused')) continue
    if (last.at < cutoff || (scope === 'mine' && last.by !== who)) continue
    const had = byBatch.get(last.batch)
    if (had) { had.count += 1; if (last.at > had.at) had.at = last.at }
    else byBatch.set(last.batch, { batch: last.batch, by: last.by, at: last.at, count: 1, kind: last.to })
  }
  const batches = [...byBatch.values()].sort((a, z) => z.at - a.at)
  return { scope, days, truncated, items, batches }
}

/** Apply changes produced by a bulk match planner directly to a local Box (for memory/offline mode). */
export function applyMatchChanges(box: Box, changes: readonly Change[]): void {
  if (!changes.length) return
  box.together(() => {
    for (const change of changes) if (change.of === 'pair' && change.now) box.put('pair', change.now as Pair)
  })
}

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

/** Server handler for POST /modules/supply/matches. Enforces permissions and commits atomically inside `inTurn`. */
export async function matchesCall(
  here: ServerHere,
  who: string,
  body: Record<string, unknown>,
  commit: (changes: Change[]) => Promise<boolean>,
  now = Date.now(),
  supplierWork?: (at: number) => unknown,
): Promise<Response> {
  const me = here.one('person', who)
  if (!mayManageMatches(here, me)) return reply({ error: 'forbidden' }, 403)
  const action = body.action
  const work = () => (supplierWork ? (supplierWork(now) as Work) : undefined)

  if (action === 'recent') {
    const scope = body.scope === undefined ? 'mine' : body.scope
    if (scope !== 'mine' && scope !== 'all') return reply({ error: 'invalid_scope' }, 400)
    if (scope === 'all' && !mayViewAllRecent(here, me)) return reply({ error: 'forbidden' }, 403)
    const days = typeof body.days === 'number' && Number.isInteger(body.days) && body.days > 0 ? body.days : undefined
    return reply(recentMatches(here, who, { scope, ...(days ? { days } : {}) }, now))
  }

  if (action === 'approve') {
    if (!Array.isArray(body.items) || !body.items.length || body.items.length > MAX_BULK) return reply({ error: 'invalid_items' }, 400)
    const { changes, result } = planBulkApprove(here, who, {
      items: body.items as BulkItemInput[],
      confirmName: body.confirmName === true,
      replace: body.replace === true,
      batch: batchOf(body.batch),
    }, now, work())
    if (changes.length) await commit(changes)
    return reply(result)
  }

  if (action === 'approve_exact') {
    const seller = typeof body.seller === 'string' && body.seller.trim() ? body.seller.trim() : undefined
    const dryRun = body.dryRun === true
    const { changes, result } = planExactApprove(here, who, { seller, dryRun }, now, work())
    if (!dryRun && changes.length) await commit(changes)
    return reply(result)
  }

  if (action === 'refuse') {
    if (!Array.isArray(body.items) || !body.items.length || body.items.length > MAX_BULK) return reply({ error: 'invalid_items' }, 400)
    const rawWhy = Array.isArray(body.why) ? body.why : []
    if (rawWhy.some((c) => typeof c !== 'string' || !VALID_CHIPS.has(c as Chip))) return reply({ error: 'invalid_reason' }, 422)
    const note = typeof body.note === 'string' ? body.note.trim() : ''
    if (!rawWhy.length && !note) return reply({ error: 'reason_required' }, 422)
    const { changes, result } = planBulkRefuse(here, who, { items: body.items as BulkItemInput[], why: rawWhy as Chip[], note, batch: batchOf(body.batch) }, now)
    if (changes.length) await commit(changes)
    return reply(result)
  }

  if (action === 'keep') {
    if (!Array.isArray(body.items) || !body.items.length || body.items.length > MAX_BULK) return reply({ error: 'invalid_items' }, 400)
    const { changes, result } = planBulkKeep(here, who, { items: body.items as BulkItemInput[], batch: batchOf(body.batch) }, now)
    if (changes.length) await commit(changes)
    return reply(result)
  }

  if (action === 'undo') {
    const batch = typeof body.batch === 'string' && body.batch.trim() ? body.batch.trim() : undefined
    const items = Array.isArray(body.items) ? (body.items as { seller: string; code: string }[]) : undefined
    if (!batch && (!items || !items.length || items.length > MAX_BULK)) return reply({ error: 'invalid_undo' }, 400)
    const note = typeof body.note === 'string' ? body.note : undefined
    const { changes, result } = planBulkUndo(here, who, { batch, items, note }, now)
    if (changes.length) await commit(changes)
    return reply(result)
  }

  return reply({ error: 'unknown_action' }, 400)
}

export const chunkItems = <T,>(items: readonly T[], size = MAX_BULK): T[][] => {
  if (size <= 0 || !items.length) return []
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

export async function runChunkedMatch<T, R extends { batch: string; items: BulkItemOutcome[] }>(
  items: readonly T[],
  key: 'approved' | 'refused' | 'kept',
  runChunk: (chunk: readonly T[], batch: string) => Promise<R | undefined>,
  batch = newId(),
): Promise<{ result?: R; failedChunks: number }> {
  const chunks = chunkItems(items, MAX_BULK)
  if (!chunks.length) return { failedChunks: 0 }
  let total = 0
  let failedChunks = 0
  const merged: BulkItemOutcome[] = []
  let okAny = false
  for (const chunk of chunks) {
    const res = await runChunk(chunk, batch)
    if (!res) { failedChunks += 1; continue }
    okAny = true
    total += Number((res as Record<string, unknown>)[key] ?? 0)
    merged.push(...res.items)
  }
  if (!okAny) return { failedChunks }
  return { result: { batch, [key]: total, items: merged } as R, failedChunks }
}
