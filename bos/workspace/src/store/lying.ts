// origin: a partner's screen, taken over as code and set on the box.
// What lies in the store: how many of each thing, where, how long the oldest of it has lain, how many go in a month and what it is worth. Read off the
// same batches the counter sells from, so a sale changes it by itself. No page in here.
import { fold } from '../base/fold.ts'
import type { Box } from '../base/box.ts'
import type { Batch, Order, Store, StoreSlip } from '../base/model.ts'
import type { Thing } from '../goods/list.ts'
import { costNow } from '../stock/goods.ts'
import { isOver, round3, shelfOf, worth } from '../stock/lots.ts'
import { agedLots, daysFrom } from '../stock/shelf.ts'
import { flowsOf, goodsOf, isCount, levelOf, lotsOf, stockOf } from '../stock/stock.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { mainOf, storeAt, storesOf, waysOf } from './stores.ts'

/** From so many days on it lies slowly, and from so many it is dead. */
export const SLOW = 60, DEAD = 90
const EDGE = [30, 60, 90], MONTH = 30
export type State = 'fine' | 'slow' | 'dead' | 'none' | 'owed' | 'blank'
export interface Lying {
  thing: Thing; id: string; name: string; code: string; brand: string; group: string; unit: string
  level?: number; /** In each store, by its id. */ at: Map<string, number>; /** Between two stores. */ way: number; held: number; coming: number; low: boolean
  /** So many days the oldest of it has lain, and how many of it by age: up to 30, 60, 90 days and more. */ days?: number; ages: [number, number, number, number]
  /** What those cost, age by age in cents: together they are `value`, to the last cent. */ money?: [number, number, number, number]
  state: State; month?: number; /** What is left of it cost us, in cents. */ value?: number; /** Of some of it nobody knows what it cost. */ unpriced?: boolean; missing?: number
}
type Look = Pick<Box, 'one' | 'all' | 'me'>
/** Day by day what of a thing that is only counted is still here: the last that came is the last to go. */
function aged(box: Look, { table, row }: Thing, level: number, today: string): { day: string; n: number }[] {
  const value = row.values[table.stock!.field], out: { day: string; n: number }[] = []; let open = level
  for (const one of flowsOf(box, table, row, today).gone.filter((each) => each.n > 0 && !each.count).sort((a, z) => z.seen.localeCompare(a.seen))) { if (open <= 0) break; const n = Math.min(open, one.n); out.push({ day: one.seen, n }); open = round3(open - n) }
  if (open > 0) out.push({ day: [dayKey(row.made), ...(isCount(value) ? [value.on] : [])].sort()[0]!, n: open })
  return out
}
export function lyingOf(box: Box, thing: Thing, stores: Store[], ways: ReadonlyMap<string, StoreSlip>, today = dayKey(Date.now())): Lying {
  const { item, row, table, level } = thing, shelf = item?.lots, at = new Map<string, number>(), ages: Lying['ages'] = [0, 0, 0, 0], money: Lying['ages'] = [0, 0, 0, 0]; let way = 0, days: number | undefined
  if (shelf) for (const one of shelf.cells) { if (ways.has(one.place)) way = round3(way + one.left); else { const id = storeAt(stores, one.place).id; at.set(id, round3((at.get(id) ?? 0) + one.left)) } }
  else if (level) at.set(mainOf(stores).id, level)
  const agedStock = shelf && agedLots(shelf, level ?? 0)
  const some = agedStock ? agedStock.ages : table.stock && level !== undefined && level > 0 ? aged(box, thing, level, today) : []
  const cents = shelf || !table.stock ? undefined : costNow(box, table, row), left = shelf?.lots.filter((one) => one.left > 0) ?? [], known = shelf ? left.some((one) => one.cents !== undefined) : cents !== undefined && (level ?? 0) > 0
  // What is only counted has one cost for all of it: each age gets the cents that are left of the whole, so nothing is lost to rounding.
  let lain = 0; for (const one of some) { const old = Math.max(0, daysFrom(one.day, today)), n = EDGE.findIndex((edge) => old <= edge), age = n < 0 ? 3 : n; ages[age]! += one.n; days = Math.max(days ?? 0, old); money[age]! += 'cents' in one ? one.cents as number : cents === undefined ? 0 : worth(round3(lain + one.n), cents) - worth(lain, cents); lain = round3(lain + one.n) }
  const state: State = level === undefined ? 'blank' : level < 0 ? 'owed' : level === 0 ? 'none' : (days ?? 0) >= (table.stock?.ageing?.deadDays ?? DEAD) ? 'dead' : (days ?? 0) >= (table.stock?.ageing?.slowDays ?? SLOW) ? (item?.everSold ? 'slow' : 'dead') : 'fine'
  return {
    thing, id: thing.id, name: thing.name, code: thing.code, brand: thing.brand, group: thing.group, unit: item?.unit ?? '', ...(level === undefined ? {} : { level }), at, way, held: item?.held ?? 0, coming: item?.coming ?? 0, low: thing.state === 'low',
    ...(days === undefined ? {} : { days }), ages, state, ...(item?.pace ? { month: Math.round(item.pace * MONTH * 10) / 10 } : {}), ...(known ? { value: shelf ? shelf.value : worth(level!, cents!), money } : {}), ...(agedStock?.missing ? { unpriced: true, missing: agedStock.missing } : {}),
  }
}
/** Everything that is counted, whether or not it is here now. */
export const lyingIn = (box: Box, things: Thing[], stores: Store[], ways: ReadonlyMap<string, StoreSlip>, today = dayKey(Date.now())): Lying[] => things.filter((one) => one.table.stock).map((one) => lyingOf(box, one, stores, ways, today))

/** `owed`: sold before it came. It is a view only while there is any. */
export const VIEWS = ['here', 'dead', 'none', 'owed', 'all'] as const
export type View = (typeof VIEWS)[number]
export const inView = (one: Lying, view: View): boolean => view === 'all' || (view === 'here' ? (one.level ?? 0) > 0 : view === 'none' ? one.state === 'none' : one.state === view)
export interface Picks { brand?: string[]; group?: string[]; only?: ('low' | 'coming' | 'held' | 'stay' | 'slowStock' | 'runningShort' | 'unpricedStock' | 'neverStocked')[] }
const ONLY: Record<NonNullable<Picks['only']>[number], (one: Lying) => boolean> = { low: (one) => one.low, coming: (one) => one.coming > 0, held: (one) => one.held > 0, stay: (one) => (one.level ?? 0) > 0 && !one.thing.item?.movedRecently,
  slowStock: one => one.state === 'slow', runningShort: one => !!one.thing.item?.runningOut,
  unpricedStock: one => !!one.unpriced, neverStocked: one => one.level === undefined || one.level === 0 && !one.thing.item?.lots?.lots.length && !one.thing.item?.everSold }
export const isOnly = (one: Lying, only: keyof typeof ONLY) => ONLY[only](one)
export const picked = (one: Lying, pick: Picks) => (!pick.brand?.length || pick.brand.includes(one.brand)) && (!pick.group?.length || pick.group.includes(one.group)) && (!pick.only?.length || pick.only.some((each) => ONLY[each](one)))
export const saysIt = (one: Lying, words: string) => { const all = fold(`${one.name} ${one.code} ${one.brand}`); return fold(words).split(/\s+/).filter(Boolean).every((each) => all.includes(each)) }
/** A search looks through all of it, whatever view is open. */
export const found = (all: Lying[], view: View, words: string, pick: Picks) => all.filter((one) => (words.trim() ? saysIt(one, words) : inView(one, view)) && picked(one, pick))
export const sumOf = (all: Lying[]): { things: number; pieces: number; value?: number } => { const known = all.filter((one) => one.value !== undefined); return { things: all.length, pieces: round3(all.reduce((n, one) => n + Math.max(0, one.level ?? 0), 0)), ...(known.length ? { value: known.reduce((n, one) => n + one.value!, 0) } : {}) } }

// ---- what came and went

export type What = 'sold' | 'back' | 'came' | 'moreFound' | 'lessFound' | 'waste' | 'own' | 'supplier' | 'went' | 'counted' | 'over'
export interface Move { id: string; what: What; day: string; at: number; n: number; /** So many were left after it. */ left: number; batch?: Batch; /** The paper it stands on. */ order?: Order; slip?: StoreSlip; buy?: { id: string; number: string }; words?: string; /** Who did it, where no paper says so: by hand, or a count. */ by?: string }
/** What moved one thing, the last first. */
export function movesOf(box: Box, one: Lying): Move[] {
  const { table, row } = one.thing; if (!table.stock) return []
  const line = flowsOf(box, table, row).gone.map((flow, n) => ({ flow, n, at: flow.trip?.at ?? flow.slip?.at ?? dayAt(flow.seen) })).sort((a, z) => z.flow.seen.localeCompare(a.flow.seen) || z.at - a.at || z.n - a.n), value = row.values[table.stock.field]
  const bought = new Map(box.all('buy').flatMap((buy) => buy.lines.flatMap((each) => (each.stock === row.id && each.batch ? [[each.batch, { id: buy.id, number: buy.number }] as const] : []))))
  let left = one.level ?? 0
  const out = line.map(({ flow, at }): Move => {
    const paper = flow.trip?.order ?? flow.slip?.order, slip = box.one('slip', paper), order = slip ? undefined : box.one('order', paper), buy = flow.trip?.do === 'in' && !flow.trip.undoes ? bought.get(flow.trip.batch) : undefined, words = flow.row ? undefined : flow.trip?.who ?? flow.slip?.why ?? flow.trip?.why
    const what: What = isOver(paper) ? 'over' : flow.trip?.do === 'in' && flow.n < 0 ? 'came' : flow.count ? (flow.n > 0 ? 'moreFound' : 'lessFound') : slip?.do === 'out' ? (flow.n > 0 ? 'back' : slip.why === 'back' ? 'supplier' : slip.why ?? 'went') : order || flow.row ? (flow.n > 0 ? (flow.row && !order ? 'came' : 'back') : 'sold') : flow.n > 0 ? (flow.trip?.undoes ? 'back' : 'came') : 'went'
    const hand = paper || buy || flow.row ? undefined : flow.trip?.by ?? flow.slip?.by
    const move: Move = { id: flow.trip?.id ?? flow.slip?.id ?? `${flow.row?.id}`, what, day: flow.seen, at, n: flow.n, left, ...(flow.batch ? { batch: flow.batch } : {}), ...(order ? { order } : {}), ...(slip ? { slip } : {}), ...(buy ? { buy } : {}), ...(words ? { words } : {}), ...(hand ? { by: hand } : {}) }
    left = round3(left - flow.n); return move
  })
  // What is only counted begins with its last count: what went before it is not added up any more.
  if (!row.lots && isCount(value)) { const from = out.findIndex((move) => move.day < value.on || (move.day === value.on && move.at < value.at)), at = from < 0 ? out.length : from; out.splice(at, out.length - at, { id: 'count', what: 'counted', day: value.on, at: value.at, n: value.was === undefined ? 0 : round3(value.n - value.was), left: value.n, ...(value.by ? { by: value.by } : {}) }) }
  return out
}

/** Sold week by week up to today, the week of today last; what came back is taken off the week it came back in. `before`: as many weeks before that, said
    only when the history reaches back so far. */
export interface Weeks { weeks: { from: string; to: string; n: number }[]; n: number; before?: number }
export function soldIn(moves: Move[], weeks = 13, today = dayKey(Date.now())): Weeks {
  const day = (ago: number) => { const at = new Date(dayAt(today)); at.setDate(at.getDate() - ago); return dayKey(at.getTime()) }, out: Weeks['weeks'] = Array.from({ length: weeks }, (_, k) => ({ from: day((weeks - k) * 7 - 1), to: day((weeks - k - 1) * 7), n: 0 })); let before = 0, oldest = 0
  for (const one of moves) {
    const old = daysFrom(one.day, today), at = weeks - 1 - Math.floor(old / 7); oldest = Math.max(oldest, old)
    if (old < 0 || !(one.what === 'sold' || (one.what === 'back' && one.order))) continue
    if (at >= 0) out[at]!.n = round3(out[at]!.n - one.n); else if (at >= -weeks) before = round3(before - one.n)
  }
  return { weeks: out, n: round3(out.reduce((sum, one) => sum + one.n, 0)), ...(oldest >= weeks * 14 - 7 ? { before } : {}) }
}

// ---- what it is worth, store by store and evening by evening

/** On the way from one store to another: in none of them. */
export const WAY = '…way'
/** What lies in one store of one thing, and what that cost us. */
export interface Lies { row: string; /** The store, or the way between two. */ store: string; n: number; cents: number }
/** Everything that is counted, on any day: each thing is read once, however many days are asked. */
export function shelvesOf(box: Box, today: string): { names: Map<string, string>; on: (day: string) => Lies[] } {
  const stores: Store[] = storesOf(box), ways = waysOf(box), at = (place: string) => (ways.has(place) ? WAY : storeAt(stores, place).id)
  const things = box.all('table').flatMap((table) => (stockOf(table) ? box.all('row').filter((row) => row.table === table.id && !row.bin).map((row) => ({ table, row })) : []))
  const goods = new Map<string, ReturnType<typeof goodsOf>>(), moves = new Map<string, ReturnType<typeof flowsOf>['gone']>()
  const once = <T>(kept: Map<string, T>, id: string, read: () => T): T => { let had = kept.get(id); if (had === undefined) kept.set(id, had = read()); return had }
  return {
    names: new Map(stores.map((one) => [one.id, one.name])),
    on: (day) => things.flatMap(({ table, row }): Lies[] => {
      if (!row.lots) {
        const cents = costNow(box, table, row); if (!cents) return []
        const now = levelOf(box, table, row); if (now === undefined) return []
        const n = day < today ? round3(once(moves, row.id, () => flowsOf(box, table, row, today).gone).reduce((sum, one) => (one.seen > day ? sum - one.n : sum), now)) : now
        return n > 0 ? [{ row: row.id, store: at(''), n, cents: worth(n, cents) }] : []
      }
      const read = () => { const all = once(goods, row.id, () => goodsOf(box, table, row, today)); return shelfOf({ ...all, trips: all.trips.filter((one) => one.on <= day), loose: all.loose?.filter((one) => one.seen <= day), today: day }) }
      const shelf = day < today ? read() : lotsOf(box, table, row, today), by = new Map<string, Lies>()
      for (const lot of shelf?.lots ?? []) {
        // A lot in two stores is cut so that its parts are the lot again, to the last cent.
        const here = lot.cells.filter((one) => one.left > 0), all = here.reduce((n, one) => n + one.left, 0); let gone = 0, told = 0
        for (const cell of here) {
          gone += cell.left; const upTo = Math.round((lot.value * gone) / all), store = at(cell.place), had = by.get(store)
          if (had) { had.n = round3(had.n + cell.left); had.cents += upTo - told } else by.set(store, { row: row.id, store, n: cell.left, cents: upTo - told })
          told = upTo
        }
      }
      return [...by.values()].filter((one) => one.cents)
    }),
  }
}
