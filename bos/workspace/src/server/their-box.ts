// origin: siso build. The business as one person sees it, for whoever works for them on the server: an agent, an app, a print page, a
// calendar, a report. The long lists are not in it. One record, or those that belong to it, are looked up when asked for. Work that has to
// go through a whole list waits while that is read in bites (`big-query.ts`) and then begins anew, so nobody else's save waits for it.
import { getHeapStatistics } from 'node:v8'
import { AsyncLocalStorage } from 'node:async_hooks'
import { TooMuch, toTheEnd, type InBites, type MayHave, type Sieve } from '../base/bites.ts'
import type { Box, BoxBacking, StillOpen } from '../base/box.ts'
import { PAGED, type Bill, type Kind, type Kinds, type Order, type Payment, type Person } from '../base/model.ts'
import { tillOf } from '../order-rules/pay.ts'
import { bigVisibility, inBites, mostHeld, theirRecords, type Look } from './big-query.ts'
import { rowsOf } from './big-shared.ts'
import { isBigKind, type BigKind, type BigTables } from './big-tables.ts'
import { asSeen, sees } from './sight.ts'
import { veiled } from './veil.ts'

/** A list that has to be read first. No error: whatever threw it is done again when it is there. */
class NotYet { readonly ready: Promise<unknown>; constructor(ready: Promise<unknown>) { this.ready = ready } }
interface Patience { tries: number; made?: Map<string, Promise<unknown>>; /** How many of a kind were looked up one by one. */ ones?: Map<string, number>; waits?: NotYet; /** Something of it stands already, so it is not begun again. */ stands?: true; /** Read for this once, because nothing could be kept for them. */ once: Map<string, readonly unknown[]>; /** What was worked out in bites for it. */ did?: Map<string, { is: unknown } | { error: unknown }>; /** Only so much of it is done. */ limit?: Limit }
/** What one question has taken of the long lists so far. `large`: it goes through so much that only one such is answered at a time. */
interface Limit { read: number; held: Map<string, number>; large?: true; free?: () => void }
const patience = new AsyncLocalStorage<Patience>()
/** So many records one question may go through. How many it may hold at once hangs on the memory there is (`mostHeld`). From `large` on it is
 *  answered while no other such one is. */
export const most = { read: 400_000, held: mostHeld(), large: 20_000 }
// Reserve space for saves, the shared books and the copies made while a list is being assembled.
// Ten helpers can each fit by themselves and still exhaust the heap together.
let reserved = 0
function roomFor(extra: number) {
  const { heap_size_limit, used_heap_size } = getHeapStatistics()
  return reserved + extra <= most.held && used_heap_size + extra * 10_000 <= heap_size_limit * 0.75
}
function reserve(limit: Limit, key: string, many: number) {
  const extra = many - (limit.held.get(key) ?? 0)
  if (extra <= 0) return
  if (!roomFor(extra)) throw new TooMuch()
  reserved += extra
  limit.held.set(key, many)
}
let larges: Promise<unknown> = Promise.resolve()
let queued = 0
/** Whoever holds or goes through very much waits until nobody else does. */
function alone(limit: Limit, waiting: Patience, many: number) {
  if (limit.large || waiting.stands || many <= most.large) return
  // Waiting questions still hold their seats, snapshots and changes. Limit the queue to a single
  // question's worth of reads. The first can still use an index to finish a larger list cheaply.
  if (queued && queued + many > most.read) throw new TooMuch()
  queued += many
  const before = larges
  waiting.waits = new NotYet(before.then(() => { limit.large = true }))
  larges = new Promise<void>((done) => { limit.free = () => { queued -= many; done() } })
  throw waiting.waits
}
/** Before a whole list is taken in hand. */
function hold(key: string, many: number) {
  const waiting = patience.getStore(), limit = waiting?.limit
  if (!limit || limit.held.has(key)) return
  if ([...limit.held.values()].reduce((n, one) => n + one, many) > most.held) throw new TooMuch()
  alone(limit, waiting, many)
  reserve(limit, key, many)
}
/** Would a list of so many still go in one hand? */
const fits = (key: string, many: number) => { const limit = patience.getStore()?.limit; return !limit || limit.held.has(key) || roomFor(many) }
/** After some of a list were gone through, and none of them kept. */
function readSome(many: number) { const limit = patience.getStore()?.limit; if (limit && (limit.read += many) > most.read) throw new TooMuch() }
const MOST_WAITS = 24
/** So many of one kind looked up one by one in one piece of work: then the list is read, in bites, and the work begins again with it at hand. */
const MANY_ONES = 300
const PAPERS: readonly BigKind[] = ['order', 'bill', 'payment']
/** What is being done now has written something. */
export const itStands = () => { const one = patience.getStore(); if (one) one.stands = true }

/** Something that takes a while and is waited for in the middle of the work: made once, however often the work begins again. */
export function onceIn<T>(key: string, make: () => Promise<T>): Promise<T> {
  const waiting = patience.getStore()
  if (!waiting) return make()
  const made = (waiting.made ??= new Map()), had = made.get(key) as Promise<T> | undefined
  if (had) return had
  const one = make()
  made.set(key, one)
  return one
}

/** Does the work, and each time it needs a list that is not at hand, waits for that and does it again from the start. Once something of it
 *  stands (`itStands`) it is not begun again, and what is missing then is read at once. */
export async function patiently<T>(work: () => Promise<T> | T, /** A question of a helper or an app: only so much is done for it, however it is asked (`TooMuch`). */ limited = false): Promise<T> {
  const one: Patience = { tries: 0, once: new Map(), ...(limited ? { limit: { read: 0, held: new Map() } } : {}) }
  try { return await untilDone(one, work) } finally {
    if (one.limit) {
      for (const many of one.limit.held.values()) reserved -= many
      one.limit.free?.()
    }
  }
}
async function untilDone<T>(one: Patience, work: () => Promise<T> | T): Promise<T> {
  for (;; one.tries += 1) {
    let said: T | undefined, wrong: { error: unknown } | undefined
    one.waits = undefined
    try { said = await patience.run(one, work) } catch (error) { wrong = { error } }
    // Something on the way may have caught it and gone on with half an answer.
    const waits = one.waits as NotYet | undefined
    if (waits) { await waits.ready; continue }
    if (wrong) throw wrong.error
    return said as T
  }
}

/** Kinds that say who may see what. When one of them changed while something was worked out, that is worked out again. */
export const RULES: readonly Kind[] = ['person', 'role', 'house', 'table']
/** How work that names the places where it can be left (`base/bites.ts`) is done here: beside everybody's saves, once for a piece of work, which
 *  begins again when it is there. Work that cannot begin again runs to its end at once. */
export const bitesFor = (box: Box, who: string, settled: () => boolean): InBites => (name, start) => {
  const waiting = patience.getStore(), key = `${who} ${name}`
  if (!waiting || waiting.stands) return toTheEnd(start())
  const did = (waiting.did ??= new Map()), had = did.get(key)
  if (had) { if ('error' in had) throw had.error; return had.is as never }
  if (waiting.tries >= MOST_WAITS) { heldUp.n += 1; heldUp.last = key; return toTheEnd(start()) }
  // What it waits for itself is its own affair: the work that asked for it only waits for the end.
  const mine: Patience = { tries: 0, once: waiting.once, did, ...(waiting.limit ? { limit: waiting.limit } : {}) }
  const work = async () => {
    for (; mine.tries < MOST_WAITS; mine.tries += 1) {
      const rules = RULES.map((of) => box.all(of))
      try {
        const steps = start(), is = await inBites(settled, () => steps)
        // Lists are made anew when something in them changed, so the same ones say that nobody's rights did.
        if (RULES.every((of, n) => box.all(of) === rules[n])) { did.set(key, { is }); return }
      } catch (error) {
        if (!(error instanceof NotYet)) { did.set(key, { error }); return }
        await error.ready
      }
    }
    waiting.tries = MOST_WAITS
  }
  waiting.waits = new NotYet(patience.run(mine, work))
  throw waiting.waits
}

const MOST_FOUND = 10_000
/** Of all that are looked at, the few of which a new one takes something (`BoxBacking.begins`): the newest, the highest number, the last of each way. */
function fewOf<K extends 'order' | 'bill'>(of: K) {
  const best = new Map<string, { one: Kinds[K]; n: number }>()
  const better = (as: string, one: Kinds[K], n: number) => { const had = best.get(as); if (!had || n > had.n || (n === had.n && one.id > had.one.id)) best.set(as, { one, n }) }
  return {
    look: (one: Kinds[K]) => { if (of === 'order' && (one as Order).drawer) return; const n = /(\d+)$/.exec(one.number)?.[1]; if (n && (of === 'order' || (one as Bill).way === 'in')) better('number', one, Number(of === 'order' ? n.slice(-12) : n)); if (of === 'order') better('newest', one, one.at); else better((one as Bill).way, one, 0) },
    are: () => [...new Set([...best.values()].map((each) => each.one))].sort((a, z) => (a.id < z.id ? -1 : 1)),
  }
}
/** Asks the index of words which orders or bills can have all of these. Only words of three letters and more are in it, and what very many have is
 *  read as a list. It knows the words as they are written down, so it is no use for whoever gets them with something hidden. */
export const findsIn = (big: BigTables, settled: () => boolean): MayHave => (of, words) => {
  const long = words.filter((one) => [...one].length >= 3)
  if (!long.length || !settled()) return undefined
  const found = big.searchFts(of, long, MOST_FOUND)
  return found && !found.capped ? found.rows.map((one) => one.id).sort((a, z) => (a < z ? -1 : a > z ? 1 : 0)) : undefined
}

/** How often a whole list had to be read while everybody waited. A test holds this at nothing for all that a person or an agent can ask for. */
export const heldUp = { n: 0, last: '' }

export interface Theirs extends BoxBacking { /** Reads these in bites, for work that cannot wait in the middle. */ prepare(kinds?: readonly Kind[]): Promise<void> }
/** What this person may see of the long lists. The rules are the same `sees` and `asSeen` as everywhere, asked of the business as it stands now. */
export function theirDoor({ box, big, who, shut = false, settled, open }: { box: Box; big: BigTables; who: string; shut?: boolean; settled: () => boolean; /** The papers of the whole business that are still open, where they are kept, for somebody who sees all of them. */ open?: () => Promise<readonly string[] | undefined> }): Theirs {
  const me = (): Person | undefined => { const one = box.one('person', who); return one?.left ? undefined : one }
  const look = (): Look | undefined => { const one = me(); return one && { box, here: box, me: one, as: undefined, shows: shut ? 'veiled' : 'plain' } }
  const records = theirRecords(big, look, settled)
  /** What nothing could be kept of, read for work that begins now. */
  const brought = new Map<BigKind, { row: readonly unknown[]; at: number }>()
  const show = <K extends Kind>(of: K, one: Kinds[K] | undefined): Kinds[K] | undefined => {
    if (!one || !me() || !sees(box, who, of, one)) return undefined
    const seen = asSeen(box, who, of, one)
    return (shut ? veiled(of, one, seen) : seen) ?? undefined
  }
  const some = <K extends Kind>(of: K, found: readonly Kinds[K][] | undefined) => found?.flatMap((one) => show(of, one) ?? [])
  /** What is at hand in this very turn. Nobody else runs in the middle of one, and an edit made in it ends it. */
  const hand = new Map<BigKind, readonly { id: string }[]>()
  let edits = -1
  const atHand = (of: BigKind) => (edits === (box.edits ?? 0) ? hand.get(of) : undefined)
  const keepAtHand = (of: BigKind, row: readonly unknown[]) => {
    if (PAGED.some((one) => box.hasStaged?.(one))) return
    if (edits !== (box.edits ?? 0)) { hand.clear(); edits = box.edits ?? 0 }
    if (!hand.size) queueMicrotask(() => { hand.clear(); edits = -1 })
    hand.set(of, row as { id: string }[])
  }
  /** One of a list that is at hand is not read again. Not found there: asked for as any other. */
  const listed = (of: Kind, id: string) => {
    const row = isBigKind(of) ? atHand(of) : undefined; if (!row) return undefined
    let a = 0, z = row.length; while (a < z) { const m = (a + z) >> 1; if (row[m]!.id < id) a = m + 1; else z = m }
    return row[a]?.id === id ? row[a] : undefined
  }
  const all = (of: BigKind): readonly unknown[] => { const near = atHand(of); if (near) return near; const row = list(of); keepAtHand(of, row); return row }
  const seesOf = (of: BigKind) => { const one = me(); return one ? bigVisibility(box, box, one, undefined, of) : 'none' }
  const keyOf = (of: BigKind) => `${who} ${shut} ${of}`
  /** At most so many are theirs. */
  const atMost = (of: BigKind) => (seesOf(of) === 'none' ? 0 : big.count(of))
  const list = (of: BigKind): readonly unknown[] => {
    // Rather too many: whoever sees only some of a very long list is counted first.
    let many = atMost(of)
    if (!fits(keyOf(of), many) && seesOf(of) === 'some') {
      // Finding their share can itself walk the whole business.
      const waiting = patience.getStore()
      if (waiting?.limit) alone(waiting.limit, waiting, many)
      many = idsAt(of)?.length ?? many
    }
    hold(keyOf(of), many)
    const had = records.now(of) ?? (brought.get(of)?.at === big.logN() ? brought.get(of)!.row : undefined)
    if (had) return had
    const waiting = patience.getStore(), key = `${who} ${shut} ${of}`, once = waiting?.once.get(key)
    if (once) return once
    if (waiting && !waiting.stands && waiting.tries < MOST_WAITS) {
      waiting.waits = new NotYet(records.ready(of).then((row) => { if (row) waiting.once.set(key, row); return addedUp(of) }))
      throw waiting.waits
    }
    heldUp.n += 1; heldUp.last = key
    return records.atOnce(of)
  }
  /** Something that is read in bites once for this piece of work, which then begins again. Not to be had: it cannot begin again. */
  const readOnce = <T>(name: string, start: () => Promise<T>): T | undefined => {
    const waiting = patience.getStore(), key = `${who} ${shut} ${name}`
    if (!waiting) return undefined
    const did = (waiting.did ??= new Map()), had = did.get(key)
    if (had) { if ('error' in had) throw had.error; return had.is as T }
    if (waiting.stands || waiting.tries >= MOST_WAITS) return undefined
    waiting.waits = new NotYet(start().then((is) => { did.set(key, { is }) }, (error: unknown) => { did.set(key, { error }) }))
    throw waiting.waits
  }
  const idsAt = (of: BigKind) => readOnce(`ids of ${of}`, () => inBites(settled, () => records.ids(of)))
  /** All that are theirs, some at a time. Each is put to the rules, and none is kept. */
  function* pages<K extends Kind>(of: K, sieve: Sieve = {}): Generator<Kinds[K][]> {
    const kind = of as BigKind, vis = seesOf(kind), waiting = patience.getStore(), limit = waiting?.limit, name = `${keyOf(kind)} ${sieve.table ?? ''} ${sieve.state ?? ''}`
    let kept = 0
    const took = (ones: Kinds[K][]) => { if (sieve.keep && limit) reserve(limit, name, kept += ones.length); return ones }
    if (vis === 'none') return
    if (waiting?.limit) alone(waiting.limit, waiting, atMost(kind))
    const some = function* (ids: readonly string[]): Generator<Kinds[K][]> {
      for (let n = 0; n < ids.length; n += 100) { const part = ids.slice(n, n + 100); readSome(part.length); yield took([...big.many(kind, part).values()].flatMap((one) => show(of, one as Kinds[K]) ?? [])) }
    }
    // Give saves a turn while gathering ids too. A page can already be empty after filtering.
    function* gather<T>(steps: Generator<void, T>): Generator<Kinds[K][], T> {
      for (;;) { const step = steps.next(); if (step.done) return step.value; yield [] }
    }
    // At first opening the table index is built in the background. Until then use ordinary pages
    // and the caller's table predicate instead of naming an index that may not exist yet.
    if (sieve.table !== undefined && kind === 'row' && sieve.says === undefined && big.linksReady()) { yield* some(yield* gather(rowsOf(big, sieve.table))); return }
    const ids = vis === 'some' ? yield* gather(records.ids(kind)) : undefined
    if (ids) { yield* some(ids); return }
    const wanted = [...(sieve.state ? [`json_extract(value, '$.state') IN (${sieve.state.map(() => '?').join(', ')})`] : []), ...(sieve.bin ? ["json_extract(value, '$.bin') IS NOT NULL"] : []), ...(sieve.says !== undefined || sieve.make ? [`(${[...(sieve.says !== undefined ? ['instr(value, ?) > 0'] : []), ...(sieve.make ? ["json_extract(value, '$.make') IS NOT NULL"] : [])].join(' OR ')})`] : [])].join(' AND ') || '1'
    for (let after = ''; ;) {
      const out: Kinds[K][] = []
      let n = 0, read = 0
      for (const { id, value } of big.stream(`SELECT id, CASE WHEN ${wanted} THEN value END AS value FROM items WHERE kind = ? AND id > ? ORDER BY id LIMIT ${wanted === '1' ? 100 : 1000}`, ...(sieve.state ?? []), ...(sieve.says !== undefined ? [sieve.says] : []), kind, after)) {
        after = String(id); n += 1
        if (value === null) continue
        read += 1
        const one = show(of, JSON.parse(String(value)) as Kinds[K]); if (one) out.push(one)
      }
      readSome(read)
      if (!n) return
      yield took(out)
    }
  }
  /** The open papers, as they get them. Whoever sees only some orders has those gone through; whoever sees all of them has the book of the figures. */
  async function openOnes(): Promise<StillOpen | undefined> {
    const limit = patience.getStore()?.limit
    const all = PAPERS.every((of) => seesOf(of) === 'all') && !shut, known = all ? await open?.() : undefined
    return inBites(settled, function* () {
      const out: StillOpen = { order: [], bill: [], payment: [] }, some = known?.flatMap((one) => (one.startsWith('order/') ? [one.slice(6)] : []))
      const papers = new Set<string>(), single = new Set(known?.flatMap((one) => (one.startsWith('bill/') ? [one.slice(5)] : []))), named = new Set<string>()
      // What is on its way is held against its paper, also when that is settled.
      for (const one of box.all('transit')) { if (one.order) named.add(one.order); if (one.bill) { const of = box.one('bill', one.bill)?.order; if (of) named.add(of); else single.add(one.bill) } }
      const every = function* (of: BigKind): Generator<void, Iterable<string[]>> { const ids = seesOf(of) === 'none' ? [] : (yield* records.ids(of)); return ids ? cut(ids) : idPages(of) }
      const weigh = function* (ids: string[], keep: boolean) {
        const linked = <K extends 'bill' | 'payment'>(of: K, field: 'order' | 'bill', from: readonly string[]) => new Map([...big.grouped(of, field, from)].map(([id, ones]) => [id, ones.flatMap((one) => show(of, one) ?? [])]))
        const orders = [...big.many('order', ids).values()].flatMap((one) => show('order', one) ?? []), seen = orders.map((one) => one.id)
        const bills = linked('bill', 'order', seen), byOrder = linked('payment', 'order', seen), byBill = linked('payment', 'bill', [...bills.values()].flat().map((one) => one.id))
        readSome(ids.length + [...bills.values(), ...byOrder.values(), ...byBill.values()].reduce((n, one) => n + one.length, 0))
        for (const one of orders) {
          const mine = bills.get(one.id) ?? [], pays = [...new Map([...(byOrder.get(one.id) ?? []), ...mine.flatMap((bill) => byBill.get(bill.id) ?? [])].map((pay) => [pay.id, pay])).values()]
          if (!keep && !named.has(one.id) && (one.state === 'over' || one.state === 'cancelled' || one.state === 'draft')) { const pot = tillOf({ all: ((of: Kind) => (of === 'bill' ? mine : of === 'payment' ? pays : of === 'order' ? [one] : box.all(of))) as Box['all'], one: ((of: Kind, id: string) => (of === 'order' ? (id === one.id ? one : undefined) : box.one(of, id))) as Box['one'] }).order(one); if (!pot.owes && !pot.spare && (one.state !== 'draft' || one.quote || one.drawer)) continue }
          papers.add(one.id); out.order.push(one); out.bill.push(...mine); out.payment.push(...pays)
        }
        if (limit) reserve(limit, 'open papers', out.order.length + out.bill.length + out.payment.length)
      }
      for (const ids of some ? cut([...new Set([...some, ...named])]) : yield* every('order')) { yield* weigh(ids, !!some); yield }
      // An invoice that stands alone, or whose order is not theirs to see.
      for (const ids of some ? cut([...single]) : yield* every('bill')) {
        const bills = [...big.many('bill', ids).values()].filter((one) => one.way === 'in' && !papers.has(one.order ?? '')).flatMap((one) => show('bill', one) ?? []).filter((one) => !one.order || !show('order', big.one('order', one.order)))
        const pays = new Map([...big.grouped('payment', 'bill', bills.map((one) => one.id))].map(([id, ones]) => [id, ones.flatMap((one) => show('payment', one) ?? [])]))
        readSome(ids.length)
        for (const one of bills) { out.bill.push(one); out.payment.push(...(pays.get(one.id) ?? [])) }
        if (limit) reserve(limit, 'open papers', out.order.length + out.bill.length + out.payment.length)
        yield
      }
      const inOrder = <T extends { id: string }>(ones: T[]) => [...new Map(ones.map((one) => [one.id, one])).values()].sort((a, z) => (a.id < z.id ? -1 : a.id > z.id ? 1 : 0))
      const got: StillOpen = { order: inOrder(out.order), bill: inOrder(out.bill), payment: inOrder(out.payment) }
      return got
    })
  }
  const cut = function* (ids: readonly string[]) { for (let n = 0; n < ids.length; n += 100) yield ids.slice(n, n + 100) }
  const idPages = function* (of: BigKind) { for (let after = ''; ;) { const ids = [...big.stream('SELECT id FROM items WHERE kind = ? AND id > ? ORDER BY id LIMIT 100', of, after)].map((one) => String(one.id)); if (!ids.length) return; yield ids; after = ids.at(-1)! } }
  /** What was paid for each order and each bill is worked out in bites too, once all three lists are there. `tillOf` remembers it as long as nothing
   *  of it changed, so work that adds everything up finds it done. */
  const addedUp = async (read: BigKind) => {
    if (!PAPERS.includes(read)) return
    const [orders, bills, payments] = PAPERS.map((of) => records.now(of)) as [Order[]?, Bill[]?, Payment[]?]
    if (!orders || !bills || !payments) return
    await inBites(settled, function* () {
      const lists = { order: orders, bill: bills, payment: payments } as Partial<Record<Kind, readonly unknown[]>>, ones = new Map(orders.map((one) => [one.id, one]))
      const till = tillOf({ all: ((of: Kind) => lists[of] ?? []) as Box['all'], one: ((of: Kind, id: string) => (of === 'order' ? ones.get(id) : undefined)) as Box['one'] })
      yield
      let n = 0
      for (const one of orders) { till.order(one); if (++n % 50 === 0) yield }
      for (const one of bills) if (!one.order || one.state === 'void') { till.bill(one); if (++n % 50 === 0) yield }
    })
  }
  return {
    mine: true,
    has: isBigKind,
    one: (of, id) => {
      const near = listed(of, id); if (near) return near as never
      // All that they may see is at hand, and this is not in it.
      if (isBigKind(of) && atHand(of)) return undefined
      const waiting = isBigKind(of) && !atHand(of) ? patience.getStore() : undefined
      if (waiting && !waiting.stands) { waiting.ones ??= new Map(); const n = (waiting.ones.get(of) ?? 0) + 1; waiting.ones.set(of, n); if (n > MANY_ONES && waiting.tries < MOST_WAITS && fits(keyOf(of as BigKind), atMost(of as BigKind))) { all(of as BigKind); const there = listed(of, id); if (there) return there as never } }
      return show(of, box.one(of, id)) as never
    },
    all: ((of: BigKind) => all(of)) as BoxBacking['all'],
    count: (of) => { const one = me(), vis = one && isBigKind(of) ? bigVisibility(box, box, one, undefined, of) : 'none'; return vis === 'none' ? 0 : vis === 'all' && !shut ? big.count(of as BigKind) : all(of as BigKind).length },
    pages: (of, sieve) => pages(of, sieve),
    stillOpen: () => { const waiting = patience.getStore(); if (waiting?.limit) alone(waiting.limit, waiting, Math.max(...PAPERS.map(atMost))); return readOnce('open papers', openOnes) },
    linked: (of, field, value) => some(of, box.linked(of, field, value)),
    begins: (of) => {
      const vis = seesOf(of); if (vis !== 'some') return vis === 'none' ? [] : some(of, box.begins(of))
      return bitesFor(box, who, settled)(`first of ${of} ${shut}`, function* () { const few = fewOf(of); for (const part of pages(of)) { for (const one of part) few.look(one); yield } return few.are() })
    },
    between: (of, from, until) => some(of, box.between(of, from, until)),
    async prepare(kinds = PAGED) {
      for (const of of kinds) if (isBigKind(of) && !records.now(of)) {
        const row = await records.ready(of)
        if (!row) continue
        const one = { row, at: big.logN() }
        brought.set(of, one)
        setTimeout(() => { if (brought.get(of) === one) brought.delete(of) }, 1_000).unref()
      }
    },
  }
}
