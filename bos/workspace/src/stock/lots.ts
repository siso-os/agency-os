// origin: siso build. Goods by batch, as rules and nothing else: what is left of each and where, which one goes next, and what it cost. Everything is
// added up from what happened, so a wrong entry is turned back and never rubbed out. Amounts are whole cents, how many is kept to a thousandth.
import type { Batch, Lots, Trip } from '../base/model.ts'

const DAY = 86_400_000
export const round3 = (n: number) => Math.round(n * 1000) / 1000
/** What both halves name when one thing goes over into another (`goOver`): nobody sold it, nobody lost it. */
export const JOINED = 'joined.'
export const isOver = (order: string | undefined): boolean => !!order?.startsWith(JOINED)
/** So many at so much each, in whole cents. */
export const worth = (n: number, cents: number) => Math.round((Math.round(n * 1000) * cents) / 1000)

/** Something that went or came and that no trip tells of yet: a sale read off its row, a number somebody typed. */
export interface Loose { id: string; n: number; seen: string; /** The batch somebody named. */ batch?: string; count?: boolean }
export interface Goods { rule: Lots['by']; batches: Batch[]; trips: Trip[]; loose?: Loose[]; today: string }
/** What lies of one batch in one place. `kept` is held for orders, by order. */
export interface Cell { batch: Batch; place: string; left: number; kept: Map<string, number> }
export interface Lot { batch: Batch; left: number; /** Held for orders, and what can still be sold. */ kept: number; free: number; cents?: number; /** What is left of it is worth this. */ value: number; /** What all that left it cost. */ spent: number
  /** Held back: why, by whom, since when. */ stopped?: { why?: string; by: string; at: number }; /** Past its day. */ past: boolean; cells: Cell[] }
/** Something that left or came, by batch. `cents` is what it cost us when it left, and less than nothing when it came: together they are what is left, turned round. */
export interface Went { id: string; order?: string; batch: Batch; place: string; n: number; cents: number; trip?: Trip; loose?: Loose; /** The one it turns back. */ undoes?: string; /** Receipt trip id that covered an earlier oversold sale slice. */ coveredBy?: string }
export interface Shelf { lots: Lot[]; cells: Cell[]; /** What the shelf says. */ level: number; kept: number; free: number; /** Gone, and no batch had it. */ short: number; /** Which sales that was, and how much of each is still to come. */ open: { trip: Trip; n: number }[]; value: number; went: Went[]; /** Loose ones by batch, to be written down as they stand. */ taken: Went[]; last: number }

export const inTurn = (trips: Trip[]) => [...trips].sort((a, z) => a.at - z.at || (a.id < z.id ? -1 : 1))
const keptIn = (cell: Cell) => round3(Math.min(cell.left, [...cell.kept.values()].reduce((n, one) => n + one, 0)))
export const freeIn = (cell: Cell) => round3(Math.max(0, cell.left - keptIn(cell)))
/** What goes out first: what is best before the soonest, or what came first. A batch with no day keeps. */
export const nextFirst = (rule: Lots['by']) => (a: Batch, z: Batch) => (rule === 'soon' ? (a.until ?? '9999').localeCompare(z.until ?? '9999') : 0) || a.came.localeCompare(z.came) || a.at - z.at || (a.id < z.id ? -1 : 1)
const nextCell = (rule: Lots['by']) => { const by = nextFirst(rule); return (a: Cell, z: Cell) => by(a.batch, z.batch) || a.place.localeCompare(z.place) }
export const isPast = (batch: Batch, today: string) => !!batch.until && batch.until < today

const SHORT = '?'
interface Book { batch: Batch; cents?: number; total?: number; in?: number; value: number; spent: number; out: number; stopped?: Lot['stopped'] }
interface ShortCover { went: Went; batch: Batch; place: string; n: number; returned: number }
interface OpenShort { id: string; order?: string; trip: Trip; open: number; preReturned: { trip: Trip; n: number }[]; covers: ShortCover[] }
/** All of it from the start: every trip in its turn, then what nobody has written down yet. */
export function shelfOf({ rule, batches, trips, loose = [], today }: Goods): Shelf {
  const books = new Map<string, Book>(batches.map((batch) => [batch.id, { batch, ...(batch.cents === undefined ? {} : { cents: batch.cents }), ...(batch.total === undefined ? {} : { total: batch.total }), value: 0, spent: 0, out: 0 }])), cells = new Map<string, Cell>(), went: Went[] = [], by = new Map<string, Went>(), back = new Map<string, number>()
  const openShorts: OpenShort[] = [], shortById = new Map<string, OpenShort>()
  const cell = (batch: Batch, place = '') => { const key = `${batch.id} ${place}`; let one = cells.get(key); if (!one) cells.set(key, one = { batch, place, left: 0, kept: new Map() }); return one }
  const leftOf = (batch: Batch) => round3([...cells.values()].reduce((n, one) => (one.batch === batch ? n + one.left : n), 0))
  /** Expected value of `after` units remaining: uses exact batch `total` when present so splitting a prime-count batch loses zero cents. */
  const leftWorth = (book: Book, after: number) => (book.total !== undefined && book.in && book.in > 0 ? Math.round((book.total * after) / book.in) : worth(after, book.cents ?? 0))
  /** Takes some out of a place, and says what they cost: what the batch is worth less by, so the parts always make the whole. */
  const take = (book: Book, from: Cell, n: number) => {
    from.left = round3(from.left - n)
    const after = Math.max(0, leftOf(book.batch)), cost = Math.max(0, book.value - (after ? Math.min(book.value, leftWorth(book, after)) : 0))
    book.value -= cost; book.spent += cost; book.out = round3(book.out + n); return cost
  }
  /** Puts some back that went. All of them back is all of the money back, to the cent. */
  const giveBack = (book: Book, to: Cell, n: number, of?: Went) => {
    const had = of ? back.get(of.id) ?? 0 : 0, now = round3(had + n), out = round3(book.out - n), share = of && book.cents === cost(book, of) ? worth2(of, now) - worth2(of, had) : worth(n, book.cents ?? 0), sum = out <= 0 ? book.spent : Math.min(book.spent, share)
    if (of) back.set(of.id, now)
    to.left = round3(to.left + n); book.value += sum; book.spent -= sum; book.out = Math.max(0, out); return sum
  }
  /** What one of it cost when it went; nothing when nobody could say then, and then what comes back is worth what it costs now. */
  const cost = (book: Book, of: Went) => (at.has(of.id) ? at.get(of.id) : book.cents), at = new Map<string, number | undefined>(), worth2 = (of: Went, n: number) => (n >= -of.n ? of.cents : Math.round((of.cents * n) / -of.n))
  const note = (one: Went, book: Book) => { went.push(one); by.set(one.id, one); at.set(one.id, book.cents); return one }
  /** Covers open oversold sale slices in FIFO order from newly arrived stock, filling each sale's cost once. */
  const coverFrom = (book: Book, from: Cell, receiptTripId: string) => {
    if (book.stopped || from.left <= 0) return
    for (const slice of openShorts) {
      if (from.left <= 0) break
      if (slice.open <= 0) continue
      const takeN = round3(Math.min(from.left, slice.open))
      if (takeN <= 0) continue
      const takenCost = take(book, from, takeN)
      slice.open = round3(slice.open - takeN)
      const coverWent = note({ id: `${slice.id}@${receiptTripId}`, ...(slice.order ? { order: slice.order } : {}), batch: book.batch, place: from.place, n: -takeN, cents: takenCost, trip: slice.trip, coveredBy: receiptTripId }, book)
      slice.covers.push({ went: coverWent, batch: book.batch, place: from.place, n: takeN, returned: 0 })
      if (slice.open <= 0 && slice.preReturned.length && book.cents !== undefined) {
        for (const pr of slice.preReturned) {
          const prCost = worth(pr.n, book.cents)
          const synOut = note({ id: `${slice.id}@pre@${pr.trip.id}`, ...(slice.order ? { order: slice.order } : {}), batch: book.batch, place: from.place, n: -pr.n, cents: prCost, trip: slice.trip, coveredBy: receiptTripId }, book)
          note({ id: `${pr.trip.id}@pre`, ...(slice.order ? { order: slice.order } : {}), batch: book.batch, place: from.place, n: pr.n, cents: -prCost, trip: pr.trip, undoes: synOut.id }, book)
        }
        slice.preReturned = []
      }
    }
  }
  /** Returns units against an oversold slice: first reduces any still-open shortfall, then returns to covering batches (LIFO). Returns leftover qty not consumed by the slice. */
  const returnShort = (slice: OpenShort, trip: Trip, n: number): number => {
    let rem = round3(n)
    if (rem > 0 && slice.open > 0) {
      const cancelOpen = round3(Math.min(rem, slice.open))
      slice.open = round3(slice.open - cancelOpen)
      rem = round3(rem - cancelOpen)
      slice.preReturned.push({ trip, n: cancelOpen })
    }
    for (let k = slice.covers.length - 1; k >= 0 && rem > 0; k -= 1) {
      const cov = slice.covers[k]!
      const canGive = round3(cov.n - cov.returned)
      if (canGive <= 0) continue
      const give = round3(Math.min(rem, canGive))
      cov.returned = round3(cov.returned + give)
      rem = round3(rem - give)
      const cBook = books.get(cov.batch.id)!, cCell = cell(cov.batch, cov.place)
      const restored = giveBack(cBook, cCell, give, cov.went)
      note({ id: `${trip.id}@${cov.went.id}`, ...(slice.order ? { order: slice.order } : {}), batch: cov.batch, place: cov.place, n: give, cents: -restored, trip, undoes: cov.went.id }, cBook)
      coverFrom(cBook, cCell, trip.id)
    }
    return rem
  }
  let last = 0, short = 0
  /** Two people took the last one at the same moment: one was there, and one is short. */
  const some = (from: Cell, n: number) => { const can = Math.min(from.left, n); short = round3(short + n - can); return can }
  for (const trip of inTurn(trips)) {
    last = Math.max(last, trip.at)
    if (trip.ahead) continue
    if (trip.batch === '') {
      if (trip.do === 'out' && trip.n > 0) {
        const slice: OpenShort = { id: trip.id, ...(trip.order ? { order: trip.order } : {}), trip, open: round3(trip.n), preReturned: [], covers: [] }
        openShorts.push(slice); shortById.set(trip.id, slice)
      } else if (trip.do === 'in' && trip.n > 0 && trip.undoes) {
        const slice = shortById.get(trip.undoes)
        if (slice) returnShort(slice, trip, trip.n)
      }
      continue
    }
    const book = books.get(trip.batch); if (!book) continue
    const here = cell(book.batch, trip.place), told = { id: trip.id, ...(trip.order ? { order: trip.order } : {}), batch: book.batch, place: here.place, trip }
    if (trip.do === 'in') {
      const of = trip.undoes ? by.get(trip.undoes) : undefined
      const slice = trip.undoes ? shortById.get(trip.undoes) : undefined
      if (slice) {
        const rem = returnShort(slice, trip, trip.n)
        if (rem > 0 && of) note({ ...told, n: rem, cents: -giveBack(book, here, rem, of), undoes: of.id }, book)
      } else if (of) note({ ...told, n: trip.n, cents: -giveBack(book, here, trip.n, of), undoes: of.id }, book)
      else if (trip.n < 0) { const n = some(here, -trip.n); here.left = round3(here.left - n); const after = leftOf(book.batch), sum = after > 0 ? Math.min(book.value, book.value - Math.min(book.value, leftWorth(book, after))) : book.value; book.value -= sum; note({ ...told, n: -n, cents: sum }, book) }
      else { here.left = round3(here.left + trip.n); const firstTotal = book.total !== undefined && book.in === undefined; if (firstTotal) book.in = trip.n; else if (book.total !== undefined) delete book.total; const sum = firstTotal ? book.total! : worth(trip.n, book.cents ?? 0); book.value += sum; note({ ...told, n: trip.n, cents: -sum }, book); coverFrom(book, here, trip.id) }
    } else if (trip.do === 'out') {
      if (trip.order) hold(here, trip.order, -trip.n)
      const can = round3(Math.min(here.left, trip.n)), miss = round3(trip.n - can)
      if (can > 0 || miss <= 0) note({ ...told, n: -can, cents: take(book, here, can) }, book)
      if (miss > 0) {
        const slice: OpenShort = { id: trip.id, ...(trip.order ? { order: trip.order } : {}), trip, open: miss, preReturned: [], covers: [] }
        openShorts.push(slice); shortById.set(trip.id, slice)
      }
    } else if (trip.do === 'count') {
      if (trip.n < 0) { const n = some(here, -trip.n); note({ ...told, n: -n, cents: take(book, here, n) }, book) }
      else if (trip.n > 0) { here.left = round3(here.left + trip.n); const sum = worth(trip.n, book.cents ?? 0); book.value += sum; note({ ...told, n: trip.n, cents: -sum }, book); coverFrom(book, here, trip.id) }
    } else if (trip.do === 'move') { const there = cell(book.batch, trip.to), n = Math.min(here.left, trip.n); here.left = round3(here.left - n); there.left = round3(there.left + n) }
    else if (trip.do === 'keep' || trip.do === 'free') hold(here, trip.order ?? '', trip.do === 'keep' ? trip.n : -trip.n)
    else if (trip.do === 'stop') book.stopped = { by: trip.by, at: trip.at, ...(trip.why ? { why: trip.why } : {}) }
    else if (trip.do === 'go') delete book.stopped
    else if (trip.do === 'cost' && trip.cents !== undefined) { const left = leftOf(book.batch); delete book.total; book.cents = trip.cents; book.value = worth(left, trip.cents); book.spent = worth(book.out, trip.cents) }
  }
  // What was read off a row and is no longer so goes back where it was taken from.
  const taken: Went[] = [], order = nextCell(rule), all = () => [...cells.values()], write = (one: Went, book: Book) => { note(one, book); if (one.order !== SHORT) taken.push(one) }, rest: Loose[] = short ? [{ id: SHORT, n: -short, seen: '' }] : []
  short = 0
  for (const one of [...rest, ...loose].sort((a, z) => a.seen.localeCompare(z.seen) || (a.id < z.id ? -1 : 1))) {
    let n = round3(one.n)
    if (n > 0) {
      const filled = Math.min(short, n); short = round3(short - filled); n = round3(n - filled)
      for (const of of [...went].reverse()) {
        if (n <= 0) break
        if (of.order !== one.id || of.n >= 0) continue
        const some = round3(Math.min(n, -of.n - (back.get(of.id) ?? 0))), book = books.get(of.batch.id)!; if (some <= 0) continue
        n = round3(n - some); write({ id: `${one.id}+${taken.length}`, order: one.id, batch: of.batch, place: of.place, n: some, cents: -giveBack(book, cell(of.batch, of.place), some, of), loose: one, undoes: of.id }, book)
      }
      if (n <= 0) continue
      const known = [...batches].sort((a, z) => z.came.localeCompare(a.came) || z.at - a.at), into = batches.find((each) => each.id === one.batch) ?? known.find((each) => each.came <= one.seen) ?? known.at(-1); if (!into) { short = round3(short - n); continue }
      const book = books.get(into.id)!, to = all().filter((each) => each.batch === into).sort((a, z) => z.left - a.left)[0] ?? cell(into), sum = worth(n, book.cents ?? 0); to.left = round3(to.left + n); book.value += sum
      write({ id: `${one.id}+${taken.length}`, order: one.id, batch: into, place: to.place, n, cents: -sum, loose: one }, book); continue
    }
    n = -n
    const fit = (each: Cell) => (each.batch.id === one.batch ? 0 : 8) + (each.batch.came > one.seen ? 4 : 0) + (books.get(each.batch.id)!.stopped ? 2 : 0) + (isPast(each.batch, one.seen) ? 1 : 0), line = all().filter((each) => each.left > 0).sort((a, z) => fit(a) - fit(z) || order(a, z))
    // First what is held for it, then what is free, and what others wait for only when there is nothing else: it is gone all the same.
    for (const most of [(each: Cell) => Math.min(each.left, each.kept.get(one.id) ?? 0), freeIn, (each: Cell) => each.left]) for (const each of line) {
      const some = round3(Math.min(n, most(each))); if (some <= 0) continue
      const book = books.get(each.batch.id)!; n = round3(n - some); hold(each, one.id, -some)
      write({ id: `${one.id}-${taken.length}`, order: one.id, batch: each.batch, place: each.place, n: -some, cents: take(book, each, some), loose: one }, book)
    }
    short = round3(short + n)
  }
  for (const slice of openShorts) short = round3(short + slice.open)
  // Outstanding supplier commitments cannot consume a different supplier's physical layers.
  for (const trip of trips) if (trip.ahead) short = round3(short + trip.n)
  const lots = [...batches].sort(nextFirst(rule)).map((batch): Lot => {
    const { cents, value, spent, stopped } = books.get(batch.id)!, own = all().filter((one) => one.batch === batch && one.left > 0).sort(order), left = round3(own.reduce((n, one) => n + one.left, 0)), kept = round3(own.reduce((n, one) => n + keptIn(one), 0)), past = isPast(batch, today)
    return { batch, left, kept, free: stopped || past ? 0 : round3(Math.max(0, left - kept)), ...(cents === undefined ? {} : { cents }), value, spent, ...(stopped ? { stopped } : {}), past, cells: own }
  })
  const sum = (of: (one: Lot) => number) => round3(lots.reduce((n, one) => n + of(one), 0))
  return { lots, cells: lots.flatMap((one) => one.cells), level: round3(sum((one) => one.left) - short), kept: sum((one) => one.kept), free: Math.max(0, round3(sum((one) => one.free) - short)), short, open: openShorts.flatMap((one) => (one.open > 0 ? [{ trip: one.trip, n: one.open }] : [])), value: lots.reduce((n, one) => n + one.value, 0), went, taken, last }
}
function hold(cell: Cell, order: string, n: number) { const now = round3((cell.kept.get(order) ?? 0) + n); if (now > 0) cell.kept.set(order, now); else cell.kept.delete(order) }

/** Some of one batch in one place. */
export interface Part { batch: Batch; place: string; n: number }
export interface Want { n: number; /** Held for it already, it gets that first. */ order?: string; /** Chosen by hand. */ batch?: string; place?: string; /** It is thrown away or used up: what is held back, past its day or kept for somebody can go too. */ any?: boolean; /** Never take from a stopped (recalled) batch, even when `any` is set. */ noStopped?: boolean }
/** Which ones go, the next first. Nothing at all when there are not enough: half an order is for whoever sells to decide. */
export function pick(shelf: Shelf, rule: Lots['by'], { n, order, batch, place, any, noStopped }: Want): Part[] | null {
  const lots = new Map(shelf.lots.map((one) => [one.batch.id, one])), parts: Part[] = [], used = new Map<Cell, number>(), off = (one: Cell) => (lots.get(one.batch.id)!.stopped ? 2 : 0) + (lots.get(one.batch.id)!.past ? 1 : 0)
  const line = shelf.cells.filter((one) => one.left > 0 && (batch === undefined || one.batch.id === batch) && (place === undefined || one.place === place) && (!noStopped || !lots.get(one.batch.id)!.stopped) && (any || (!lots.get(one.batch.id)!.stopped && (batch !== undefined || !lots.get(one.batch.id)!.past)))).sort((a, z) => (any ? off(a) - off(z) : 0) || nextCell(rule)(a, z))
  let open = round3(n); if (!(open > 0)) return null
  const steps = [...(order ? [(one: Cell) => Math.min(one.left, one.kept.get(order) ?? 0)] : []), freeIn, ...(any ? [(one: Cell) => one.left] : [])]
  for (const most of steps) for (const one of line) {
    const had = used.get(one) ?? 0, own = order ? Math.min(one.left, one.kept.get(order) ?? 0) : 0, some = round3(Math.min(open, most(one) - (most === freeIn ? Math.max(0, had - own) : had))); if (some <= 0) continue
    used.set(one, round3(had + some)); open = round3(open - some)
  }
  if (open > 0) return null
  for (const one of line) { const some = used.get(one); if (some) parts.push({ batch: one.batch, place: one.place, n: some }) }
  return parts
}
/** What came for an order and has not gone back yet, the last first. */
export function toReturn(trips: Trip[], order: string, n = Infinity): { trip: Trip; n: number }[] {
  const back = new Map<string, number>(); for (const one of trips) if (one.do === 'in' && one.undoes) back.set(one.undoes, round3((back.get(one.undoes) ?? 0) + one.n))
  let open = n; const some: { trip: Trip; n: number }[] = []
  for (const trip of inTurn(trips).reverse()) { if (trip.do !== 'out' || trip.order !== order || trip.read || open <= 0) continue; const left = round3(Math.min(open, trip.n - (back.get(trip.id) ?? 0))); if (left > 0) { some.push({ trip, n: left }); open = round3(open - left) } }
  return some
}

/** How many days before its last day a batch is spoken of. */
export const SOON = 14
const days = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY)
/** Batches with something left that are past their day, or will be soon. */
export const runsOut = (shelf: Shelf, today: string, within = SOON) => shelf.lots.filter((one) => one.left > 0 && one.batch.until && days(today, one.batch.until) <= within)
/** How many will be past their day before anybody uses them, going at this pace, the soonest first. */
export function wasted(shelf: Shelf, today: string, pace?: number): number {
  let sum = 0, most = 0, past = 0
  for (const one of [...shelf.lots].filter((each) => each.left > 0 && each.batch.until).sort((a, z) => nextFirst('soon')(a.batch, z.batch))) {
    if (one.past) { past = round3(past + one.left); continue }
    sum += one.left; if (pace) most = Math.max(most, sum - pace * (days(today, one.batch.until!) + 1))
  }
  return round3(past + Math.floor(most))
}
