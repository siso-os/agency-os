// A decision belongs to one quote in one read. Never apply a stale answer to a newer file.
import { isDeputyOrOwner, isOwner, samePerson, standsFor, works, type World } from '../base/line.ts'
import type { Person, Supply, SupplyLine } from '../base/model.ts'
import { shelves } from '../buying/api.ts'
import { limitsOf, noSupplierPrices, tableLot } from '../roles/api.ts'
import { applyCostImport, MAX_SWING_BPS, OrderError, reviewHeldCost, stageCostImport, type Access, type CostImport, type HoldReason } from '../shop-rules/index.ts'
import type { HeldPrice, Stopped } from './kinds.ts'

export const canReview = (here: World, me?: Person) => !!me && works(me) && (isOwner(me) || (!noSupplierPrices(here, limitsOf(here, me)) && (isDeputyOrOwner(here, me) || here.all('person').some(p => isOwner(p) && standsFor(here, p) === me.id))))

/** Who may let a held cost through: an owner, whoever stands in for one, or somebody who keeps the shelves and the suppliers' bills and sees what things cost. */
export function canRelease(here: World, me?: Person): boolean {
  if (!me || !works(me)) return false
  if (canReview(here, me)) return true
  const limits = limitsOf(here, me), tables = shelves(here)
  return !noSupplierPrices(here, limits) && limits.some(({ roles }) => roles.some(r => r.opens.includes('supply') && r.parts.bills?.change)) &&
    limits.every(({ roles }) => !tables.length || tables.some(t => roles.some(r => tableLot(r, t.id).change)))
}
export const accessOf = (here: World, me?: Person): Asks | null => me ? { actor: me.id, grants: canRelease(here, me) ? ['purchasing.approve'] : [], also: here.all('person').flatMap((one) => (one.id !== me.id && samePerson(one, me) ? [one.id] : [])) } : null
/** `also`: the other logins of whoever answers. What those brought in, they brought in. */
type Asks = Access & { also?: string[] }
/** In percent. A shop may be stricter than the rule, never looser, whatever an old setting says. */
export const MAX_HOLD_PCT = Number(MAX_SWING_BPS / 100n)
export const holdPct = (one: Pick<Supply, 'priceHoldPct'>) => Math.min(one.priceHoldPct ?? MAX_HOLD_PCT, MAX_HOLD_PCT)
/** Brought in by this person, or by what they stand behind: somebody else has to answer it. */
export const broughtBy = (hold: Pick<HeldPrice, 'by' | 'fed'>, who: string) => hold.by === who || hold.fed === who
/** Whom a list that comes by itself is from, as far as this rule goes. */
export const feederOf = (one: Pick<Supply, 'feedBy' | 'by'>) => one.feedBy ?? one.by
const LEFT = 500

export function compare(one: Supply, incoming: readonly SupplyLine[]) {
  const base = new Set(one.lines.map(l => l.code)), fresh = new Set(incoming.map(l => l.code))
  const missing = [...base].filter(c => !fresh.has(c)).length
  const matched = base.size - missing
  return { missing, matched, added: fresh.size - matched, isPartialList: missing * 100 > base.size * (one.missingHoldPct ?? 10) }
}

type Active = { price: number; currency: string }
/** The rule beside the costs in use: which prices wait, and why. The rule knows a line by its place, since a supplier's code can be any text. */
function staged(one: Supply, incoming: readonly SupplyLine[], costs: ReadonlyMap<string, Active>, currency: string, by: string, at: number): Map<string, { hold: HoldReason; deltaPct?: number }> {
  const priced = incoming.filter(l => l.price !== undefined), held = new Map<string, { hold: HoldReason; deltaPct?: number }>()
  if (!priced.length) return held
  if (new Set(incoming.map(l => l.code)).size !== incoming.length) throw new OrderError('duplicate code in list')
  const known = new Map(priced.flatMap((l, n) => { const had = costs.get(l.code); return had ? [['c' + n, { currency: had.currency, unitCostMinor: BigInt(had.price) }] as const] : [] }))
  const batch = stageCostImport({ id: 'list', maker: by, at: new Date(at).toISOString(), rows: priced.map((l, n) => ({ sku: 'c' + n, currency, unitCostMinor: BigInt(l.price!) })) }, known, BigInt(holdPct(one) * 100))
  batch.lines.forEach((l, n) => { if (l.hold) held.set(priced[n]!.code, { hold: l.hold, ...(l.deltaBps === null ? {} : { deltaPct: Number(l.deltaBps) / 100 }) }) })
  return held
}

export function guarded(one: Supply, incoming: SupplyLine[], currency: string, id: string, at: number, replace: boolean, by: string, fed?: string) {
  const before = new Map(one.lines.map(l => [l.code, l])), stopped = new Map((one.stopped ?? []).map(l => [l.code, l]))
  const history = one.heldPrices ?? [], last = new Map(history.map(h => [h.code, h]))
  // A code that was away comes back beside the last cost it had.
  const costs = new Map<string, Active>()
  for (const { code, price, currency: money } of stopped.values()) if (price !== undefined) costs.set(code, { price, currency: money })
  for (const { code, price } of one.lines) if (price !== undefined) costs.set(code, { price, currency: one.currency })
  const waits = staged(one, incoming, costs, currency, by, at), told = new Set(incoming.map(l => l.code)), pending: HeldPrice[] = []
  const lines = incoming.map((line, n): SupplyLine => {
    const { code, name, price, ...rest } = line, had = costs.get(code), wait = waits.get(code)
    before.delete(code); stopped.delete(code)
    if (!wait || price === undefined || (one.acceptFirstPrice && wait.hold === 'no-reference')) return line
    const was = had?.price, wasCurrency = had && had.currency !== currency ? had.currency : undefined, prior = last.get(code)
    if (!(prior?.status === 'kept_old' && prior.was === was && prior.now === price && prior.currency === currency && prior.wasCurrency === wasCurrency)) {
      pending.push({ id: id + '.' + n, readId: id, code, name, ...(was === undefined ? {} : { was }), ...(wasCurrency ? { wasCurrency } : {}), now: price, currency, ...wait, limit: holdPct(one) * 100, by, ...(fed && fed !== by ? { fed } : {}), at, status: 'pending' })
    }
    // Without a cost in this money there is none to go on with: the line stands there unpriced.
    return { ...rest, code, name, ...(was === undefined || wasCurrency ? {} : { price: was }) }
  })
  for (const { code, name, price } of before.values()) {
    if (replace) stopped.set(code, { code, name, price, currency: one.currency, stoppedSince: at })
    else {
      const old = before.get(code)!
      lines.push({ ...old, seenAt: old.seenAt ?? one.read ?? one.at })
    }
  }
  // What a list of some lines does not name still waits. Every answer is kept; of those nobody answered, the last ones.
  const past = history.map((h): HeldPrice => h.status === 'pending' && (replace || told.has(h.code)) ? { ...h, status: 'superseded' } : h)
  let over = past.filter(h => h.status === 'superseded').length - LEFT
  const heldPrices = [...past.filter(h => h.status !== 'superseded' || over-- <= 0), ...pending]
  return { lines, heldPrices, heldPriceCount: heldPrices.filter(h => h.status === 'pending').length, stopped: [...stopped.values()] }
}

/** `self`: whoever brought it in may not answer it. `reason`: a few words are needed. `may`: not for them. */
export type Refused = 'self' | 'reason' | 'may'
const REFUSED: Record<string, Refused> = { 'self approval': 'self', 'reason required': 'reason', 'missing grant': 'may', denied: 'may' }
/** Answers held costs, all of them or none: a second person, with a reason. A cost that moved since it was held is left alone. */
export function decide(one: Supply, ids: readonly string[], accept: boolean, access: Asks | null, at: number, reason: string): { done: number; skipped: number; next: Supply; refused?: Refused } {
  const wanted = new Set(ids), live = new Map(one.lines.map(l => [l.code, l.price])), prices = new Map<string, number>()
  const answered = new Set<string>(), day = new Date(at).toISOString()
  let heldPrices: HeldPrice[]
  try {
    heldPrices = (one.heldPrices ?? []).map((hold): HeldPrice => {
      const { code, was, wasCurrency, now, currency } = hold
      if (!wanted.has(hold.id) || hold.status !== 'pending' || !live.has(code) || live.get(code) !== (wasCurrency ? undefined : was) || one.currency !== currency) return hold
      // One from before the rule names nobody: its read does, and where that is gone too nobody can say who may answer it.
      const by = hold.by ?? one.reads.find(r => r.id === hold.readId)?.by, fed = hold.fed ?? (by === 'server' ? feederOf(one) : undefined), referenceMinor = was === undefined ? null : BigInt(was)
      const batch: CostImport = { id: 'list', maker: access && (!by || [access.actor, ...(access.also ?? [])].some((who) => broughtBy({ by, fed }, who))) ? access.actor : by ?? '', at: day, maxSwingBps: BigInt(hold.limit ?? holdPct(one) * 100),
        lines: [{ sku: 'c', currency, unitCostMinor: BigInt(now), referenceMinor, deltaBps: null, hold: hold.hold ?? 'price-swing', status: 'held_for_review' }] }
      const reviewed = reviewHeldCost(batch, access, { sku: 'c', release: accept, reason, at: day }), { checker, reason: why } = reviewed.lines[0]!
      if (accept) prices.set(code, Number(applyCostImport(reviewed, new Map(was === undefined ? [] : [['c', { currency: wasCurrency ?? currency, unitCostMinor: BigInt(was) }]])).costs.get('c')!.unitCostMinor))
      answered.add(hold.id)
      return { ...hold, ...(by ? { by } : {}), status: accept ? 'accepted' : 'kept_old', decidedBy: checker!, decidedAt: at, reason: why! }
    })
  } catch (error) {
    if (!(error instanceof OrderError)) throw error
    return { done: 0, skipped: ids.length, next: one, refused: REFUSED[error.message] ?? 'may' }
  }
  const lines = one.lines.map(line => prices.has(line.code) ? { ...line, price: prices.get(line.code)! } : line)
  const done = answered.size
  // A first cost is no change of one: a whole new list let through would push every real change out of the last ones.
  const news = heldPrices.flatMap(h => accept && answered.has(h.id) && h.was !== undefined ? [{ id: h.id, at, code: h.code, name: h.name, what: 'price' as const, ...(h.wasCurrency ? {} : { was: h.was }), now: h.now }] : [])
  const next = done ? { ...one, heldPrices, heldPriceCount: heldPrices.filter(h => h.status === 'pending').length, lines, changes: [...one.changes, ...news].slice(-500) } : one
  return { done, skipped: ids.length - done, next }
}

export function stoppedItems(one: Supply, rowOf: (code: string) => string | undefined, offered: (row: string) => boolean) {
  return (one.stopped ?? []).map((l: Stopped) => {
    const row = rowOf(l.code)
    return { ...l, row, askSupplier: !!row && !offered(row) }
  })
}
