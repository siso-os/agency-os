// origin: siso build. A number that minds itself. Somebody counts, and from then on it is that many, less what went out, plus what came in:
// nothing takes from it by itself, it is read off the rows every time. A sale that is changed or thrown away is right again at once.
import { formatNumber } from '@siso-blocks/ui'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { newId, type Batch, type Count, type Move, type Row, type Serial, type Slip, type Stock, type Table, type Trip } from '../base/model.ts'
import { isOff } from '../remind/left.ts'
import { dayKey, doneOf, num, pointers, read } from '../fields/values.ts'
import { isOver, round3, shelfOf, type Goods, type Loose, type Shelf } from './lots.ts'
import { brief } from '../base/brief.ts'

type Here = Pick<Box, 'one' | 'all' | 'me'>
type Look = Pick<Box, 'one' | 'all'>
export const isCount = (value: unknown): value is Count => !!value && typeof value === 'object' && typeof (value as Count).n === 'number'
/** Said of the number in place of a count: some more came, or some were taken out. */
export interface Added { add: number; why?: string; count?: boolean }
export const isAdded = (value: unknown): value is Added => !!value && typeof value === 'object' && typeof (value as Added).add === 'number'
/** A scale weighs in grams, and no shelf holds a billionth of one. */
export const tidy = (n: number) => Math.round(n * 1000) / 1000
/** Where one is by now: written down twice and put together, it is the other (`goods/same.ts`). Papers go on naming the one they named. */
export function homeOf(box: Pick<Look, 'one'>, id: string): string { let at = id; for (let n = 0; n < 20; n += 1) { const row = box.one('row', at); if (!row?.bin || !row.joined) break; at = row.joined.to } return at }
/** What a table says about its shelf, when the number it speaks of is still there. */
export const stockOf = (table: Table | undefined): Stock | undefined => (table?.stock && table.fields.some((one) => one.id === table.stock!.field && one.type === 'number') ? table.stock : undefined)

/** Something that went out (less than nothing) or came in. `on`: the day it counts from; without one it is known only that it did. `seen`: where it stands in time. */
export interface Flow { n: number; on?: string; seen: string; row?: Row; slip?: Slip; /** Kept by batch: which one it left or joined. */ trip?: Trip; batch?: Batch; /** A count found so many too many or too few. */ count?: boolean }
/** What is written down about each thing, by the row it is. The lists are new when something in them changes, and only then is this read anew. */
const heaps = new WeakMap<object, Map<string, unknown[]>>()
function ofRow<T extends { row: string }>(all: T[], row: string): T[] { let by = heaps.get(all) as Map<string, T[]> | undefined; if (!by) { by = new Map(); for (const one of all) { const had = by.get(one.row); if (had) had.push(one); else by.set(one.row, [one]) } heaps.set(all, by) } return by.get(row) ?? [] }
/** Since it is kept by batch: what was there before that is told by the batch it began with. */
const sinceThen = <T extends { row: string; at: number }>(all: T[], row: Row) => ofRow(all, row.id).filter((one) => !row.lots || one.at >= row.lots.at)
export const batchesOf = (box: Look, row: Row): Batch[] => sinceThen(box.all('batch'), row)
export const tripsOf = (box: Look, row: Row): Trip[] => sinceThen(box.all('trip'), row)
export const piecesOf = (box: Look, row: Row): Serial[] => sinceThen(box.all('piece'), row)
/** What no trip tells of yet: a slip or a row that moves it, less what was written down about it already. An order that goes by trips (`goods.ts`) is not read off its row as well. */
function looseOf(row: Row, gone: Flow[], trips: Trip[]): Loose[] {
  const own = new Set(trips.flatMap((one) => (one.order && !one.read && one.do === 'out' ? [one.order] : []))), told = new Map<string, number>(), had = row.lots?.had ?? {}, seen = new Map<string, Loose>()
  for (const one of trips) if (one.read && one.order) told.set(one.order, tidy((told.get(one.order) ?? 0) + (one.do === 'out' ? -one.n : one.n)))
  for (const one of gone) {
    const id = one.row?.id ?? one.slip?.id; if (!id || own.has(id) || (one.slip ? one.slip.at < row.lots!.at : one.on !== undefined && one.on < row.lots!.on)) continue
    const was = seen.get(id); seen.set(id, { id, n: tidy((was?.n ?? 0) + one.n), seen: one.seen, ...(one.slip?.batch ? { batch: one.slip.batch } : {}), ...(one.slip?.count ? { count: true } : {}) })
  }
  const day = row.lots!.on
  for (const id of [...told.keys(), ...Object.keys(had)]) if (!seen.has(id) && !own.has(id)) seen.set(id, { id, n: 0, seen: day })
  return [...seen.values()].map((one) => ({ ...one, n: tidy(one.n - (told.get(one.id) ?? 0) - (had[one.id] ?? 0)) })).filter((one) => one.n)
}
export const goodsOf = (box: Look, table: Table, row: Row, today = dayKey(Date.now())): Goods => { const trips = tripsOf(box, row); return { rule: row.lots?.by ?? 'first', batches: batchesOf(box, row), trips, loose: looseOf(row, rawFlows(box, table, row, today).gone, trips), today } }
/** How many each row that moves it has taken or brought since the day began, and all of those without a day. `held`: those that wait. */
export const rowsThat = (box: Look, table: Table, row: Row, on: string, held = false): { id: string; n: number }[] => [...rawFlows(box, table, row, on)[held ? 'held' : 'gone'].reduce((by, one) => (one.row && (held || one.on === undefined || one.on >= on) ? by.set(one.row.id, tidy((by.get(one.row.id) ?? 0) + one.n)) : by), new Map<string, number>())].map(([id, n]) => ({ id, n }))
/** The last shelf of each thing with what it was added up from: from the same papers it is not added up again. Nobody writes in a shelf.
 *  The papers of the whole house are held loosely: every write makes them anew, and each thing would keep a house of its own alive. */
const shelves = new WeakMap<Row, { batches: WeakRef<Batch[]>; trips: WeakRef<Trip[]>; gone: Flow[]; of: Goods; says: Shelf }>()
const same = <T>(a: T[], b: T[], as: (one: T, other: T) => boolean = Object.is) => a.length === b.length && a.every((one, n) => as(one, b[n]!))
const sameLoose = (a: Loose, b: Loose) => a.id === b.id && a.n === b.n && a.seen === b.seen && a.batch === b.batch && a.count === b.count
/** One thing by batch, as it stands. Nothing, when it is only counted. */
export function lotsOf(box: Look, table: Table | undefined, row: Row, today = dayKey(Date.now())): Shelf | undefined {
  if (!row.lots || !stockOf(table)) return undefined
  const had = shelves.get(row), from = { batches: box.all('batch'), trips: box.all('trip'), gone: rawFlows(box, table!, row, today).gone }
  if (had && had.of.today === today && had.batches.deref() === from.batches && had.trips.deref() === from.trips && had.gone === from.gone) return had.says
  const of = goodsOf(box, table!, row, today), says = had && had.of.rule === of.rule && had.of.today === today && same(had.of.batches, of.batches) && same(had.of.trips, of.trips) && same(had.of.loose ?? [], of.loose ?? [], sameLoose) ? had.says : shelfOf(of)
  shelves.set(row, { batches: new WeakRef(from.batches), trips: new WeakRef(from.trips), gone: from.gone, of, says }); return says
}

export function flowsOf(box: Look, table: Table, row: Row, today = dayKey(Date.now())): { gone: Flow[]; held: Flow[] } {
  const raw = rawFlows(box, table, row, today), trips = tripsOf(box, row), kept = new Map<string, number>(), own = new Set([...trips.flatMap((one) => (one.order && !one.read && one.do === 'out' ? [one.order] : [])), ...(row.slips ?? []).flatMap((one) => one.order ?? [])])
  const shelf = lotsOf(box, table, row, today), hold = (order: string, n: number) => kept.set(order, tidy((kept.get(order) ?? 0) + n))
  if (shelf) for (const cell of shelf.cells) for (const [order, n] of cell.kept) hold(order, n)
  else for (const one of trips) if (one.order && (one.do === 'keep' || one.do === 'free')) hold(one.order, one.do === 'keep' ? one.n : -one.n)
  const held = [...raw.held.flatMap((one): Flow[] => { const n = one.row && one.n < 0 ? (own.has(one.row.id) ? 0 : Math.min(0, tidy(one.n + Math.max(0, kept.get(one.row.id) ?? 0)))) : one.n; return n ? [{ ...one, n }] : [] }), ...[...kept].flatMap(([order, n]): Flow[] => { const there = box.one('row', order); return n > 0 ? [{ n: -n, seen: today, ...(there ? { row: there } : {}) }] : [] })]
  // An order that goes by slips is not taken off a second time by the row it stands on.
  if (!shelf) return { gone: raw.gone.filter((one) => !one.row || !own.has(one.row.id)), held }
  const slips = new Map((row.slips ?? []).map((one) => [one.id, one]))
  return { held, gone: shelf.went.flatMap((one): Flow[] => {
    if (one.trip?.do === 'in' && one.batch.first && !one.trip.undoes && !one.trip.read) return []
    const on = one.trip?.on ?? one.loose!.seen, there = one.order ? box.one('row', one.order) : undefined, slip = one.order ? slips.get(one.order) : undefined
    return [{ n: one.n, on, seen: on, batch: one.batch, ...(one.trip ? { trip: one.trip } : {}), ...(there ? { row: there } : {}), ...(slip ? { slip } : {}), ...(one.trip?.do === 'count' || (one.trip?.do === 'in' && one.n < 0) || isOver(one.order) || slip?.count ? { count: true } : {}) }]
  }) }
}
/** All that moved one thing. `held`: it will, and has not yet: an order that is not packed, a visit next week. Read once from the same lists. */
const moved = new WeakMap<Row, { rows: Row[]; tables: Table[]; today: string; says: { gone: Flow[]; held: Flow[] } }>()
const NO_ROWS: Row[] = []
function rawFlows(box: Look, table: Table, row: Row, today: string): { gone: Flow[]; held: Flow[] } {
  // Only where rows of a list move it are the rows read: that is all of them, and an order that is saved waits for it.
  const rows = table.stock?.moves?.length ? box.all('row') : NO_ROWS, tables = box.all('table'), had = moved.get(row)
  if (had && had.rows === rows && had.tables === tables && had.today === today) return had.says
  const says = readFlows(box, table, row, today); moved.set(row, { rows, tables, today, says }); return says
}
function readFlows(box: Look, table: Table, row: Row, today: string): { gone: Flow[]; held: Flow[] } {
  const gone: Flow[] = [], held: Flow[] = []
  for (const slip of row.slips ?? []) { const on = dayKey(slip.at); gone.push({ n: slip.n, on, seen: on, slip, ...(isOver(slip.order) ? { count: true } : {}) }) }
  for (const move of table.stock?.moves ?? []) {
    const there = box.one('table', move.table), link = there?.fields.find((one) => one.id === move.link), many = there?.fields.find((one) => one.id === move.count)
    if (!there || !link) continue
    for (const one of pointers(box.all('row'), link).get(row.id) ?? []) {
      const stands = standsAs(there, move, one); if (!stands || one.table !== there.id) continue
      const n = tidy((many ? num(read(box as Box, there, one, many)) : 1) * (move.up ? 1 : -1)); if (!n) continue
      // The day it was finished is surer than the day it was planned for.
      const day = one.done && move.when && doneOf(there)?.field.id === move.when.field ? dayKey(one.done) : move.day ? String(one.values[move.day] ?? '').slice(0, 10) || dayKey(one.made) : move.when?.any.length === 0 ? undefined : dayKey(one.made)
      const flow: Flow = { n, ...(day ? { on: day } : {}), seen: day ?? dayKey(one.at), row: one }
      if (stands === 'held' || (day && day > today)) held.push(flow); else gone.push(flow)
    }
  }
  return { gone, held }
}
/** Whether a row counts already, will later, or never does: in a list of states, those before the one that counts lead to it, and those after it called it off. */
export function standsAs(table: Table, move: Move, row: Row): 'gone' | 'held' | undefined {
  if (!move.when) return isOff(table, row) ? undefined : 'gone'
  const field = table.fields.find((one) => one.id === move.when!.field), value = row.values[move.when.field]; if (!field) return 'gone'
  if (field.type === 'check') return value ? 'gone' : 'held'
  if (move.when.any.includes(String(value))) return 'gone'
  const places = (field.options ?? []).map((one) => one.id), first = Math.min(...move.when.any.map((one) => places.indexOf(one)).filter((n) => n >= 0))
  if (value !== undefined && places.indexOf(String(value)) >= first) return undefined
  // What still has to be ordered is not on its way.
  return move.up && /^(to order|to buy|idea|wish|draft|can dat|can mua|nhap)\b/.test(fold(field.options?.find((one) => one.id === value)?.label ?? '')) ? undefined : 'held'
}
/** What the movements add up to since a day, and all of those without one. */
const since = (gone: Flow[], on: string) => tidy(gone.reduce((sum, one) => (one.on === undefined || one.on >= on ? sum + one.n : sum), 0))

/** What a row says about itself, without the rows that point at it: all there is to go by for one as it was, or as it would be. */
export function ownLevel(row: Pick<Row, 'values' | 'slips'>, field: string): number | undefined {
  const value = row.values[field], from = isCount(value) ? value.at : -Infinity, by = (row.slips ?? []).reduce((n, one) => (one.at > from ? n + one.n : n), 0)
  return isCount(value) ? tidy(value.n + by) : typeof value === 'number' ? tidy(value + by) : by || undefined
}
/** How many there are now. Nothing, when nobody ever counted and nothing ever came. */
export function levelOf(box: Look, table: Table, row: Row): number | undefined {
  const value = row.values[table.stock!.field], shelf = lotsOf(box, table, row); if (shelf) return shelf.level
  if (value === null) return undefined
  const { gone } = flowsOf(box, table, row)
  if (isCount(value)) return tidy(value.n + since(gone, value.on) - (value.less ?? 0))
  if (typeof value === 'number') return tidy(value + since(gone.filter((one) => one.on !== undefined), dayKey(row.made)))
  return gone.some((one) => one.n > 0) ? since(gone, '') : undefined
}
/** A count that is over by what was on its way found the delivery nobody had written down: it came, and is not to be added a second time. */
export const foundIt = (n: number, was: number | undefined, coming: number | undefined): number | undefined => (was !== undefined && coming && Math.abs(n - was - coming) <= coming * 0.1 ? coming : undefined)
/** Whatever is written into the number, by a hand, a paste, an agent or an automation, means one of two things: there are so many now, or so many came or went. */
export function settle(box: Here, was: Row | null, now: Row): Row {
  const table = box.one('table', now.table), stock = stockOf(table); if (!stock) return now
  const value = now.values[stock.field], had = was?.values[stock.field], at = Date.now(), on = dayKey(at)
  if (now.lots && was?.lots && value !== had) return byBatch(box, table!, was, now, stock.field)
  if (isAdded(value)) return { ...now, values: { ...now.values, [stock.field]: had }, slips: [...(now.slips ?? []), { id: newId(), n: tidy(value.add), at, by: box.me, ...(value.why ? { why: value.why } : {}) }] }
  if (value === undefined && isCount(had)) return { ...now, values: { ...now.values, [stock.field]: null } }
  // A number that stood there before is nobody's count: another column was changed, a name or a colour.
  if (typeof value !== 'number' || value === had) return now
  // Nothing can point at a row that was not there a moment ago.
  const before = was && was.values[stock.field] !== undefined ? levelOf(box, table!, was) : undefined, less = was ? since(flowsOf(box, table!, now).gone, on) : 0
  const got = foundIt(value, before, now.coming?.n)
  return { ...now, ...(got ? { coming: undefined } : {}), values: { ...now.values, [stock.field]: { n: value, on, ...(got ? { got } : {}), ...(less ? { less } : {}), ...(before === undefined ? {} : { was: before }), at, by: box.me } satisfies Count } }
}
/** The same for one that is kept by batch: a number is what a count found, and the difference goes in or out as any other. "-3 broken, batch L204" names one. */
function byBatch(box: Here, table: Table, was: Row, now: Row, field: string): Row {
  const value = now.values[field], had = was.values[field], at = Math.max(Date.now(), now.lots!.at + 1), level = levelOf(box, table, was) ?? 0
  const slip = (n: number, more: Partial<Slip>): Slip[] => (n ? [...(now.slips ?? []), { id: newId(), n: tidy(n), at, by: box.me, ...more }] : now.slips ?? [])
  if (isAdded(value)) { const said = value.why ? namesBatch(value.why, batchesOf(box, was)) : {}; return { ...now, values: { ...now.values, [field]: had }, slips: slip(value.add, { ...said, ...(value.count ? { count: true } : {}) }) } }
  if (typeof value !== 'number') return value === undefined || value === null ? { ...now, values: { ...now.values, [field]: had } } : now
  return { ...now, values: { ...now.values, [field]: { n: value, on: dayKey(at), was: level, at, by: box.me } satisfies Count }, slips: slip(round3(value - level), { count: true }) }
}
/** A batch named in what somebody wrote, and the rest of their words. */
function namesBatch(said: string, batches: Batch[]): { why?: string; batch?: string } {
  const why = brief(said)
  const found = /[\s,;(]*\b(?:batch|lot|lô)\s+([^\s,;)]+)\)?/iu.exec(why.startsWith(' ') ? why : ` ${why}`), one = found && batches.find((each) => fold(each.code) === fold(found[1]!)), left = one ? ` ${why}`.replace(found![0], '').trim() : why
  return { ...(left ? { why: left } : {}), ...(one ? { batch: one.id } : {}) }
}
/** "+12 from the van", "-3 broken": some came, or some went. A bare number is a count. */
export function readAdded(words: string, number: (words: string) => number): Added | undefined {
  const found = /^([+\-−–])\s*([\d.,\s]+)(.*)$/.exec(words.trim()), n = found ? number(found[2]!) : NaN
  return found && Number.isFinite(n) && n ? { add: found[1] === '+' ? n : -n, ...(found[3]!.trim() ? { why: found[3]!.trim() } : {}) } : undefined
}
/** "+12 from the van", "−3 broken". */
export const addedWords = (value: unknown) => (isAdded(value) ? `${value.add > 0 ? '+' : '−'}${formatNumber(Math.abs(value.add))}${value.why ? ` ${value.why}` : ''}` : '')
/** Where one thing stands: here now, spoken for, on its way, and whether it is time to order. */
export interface Level { level?: number; held: number; coming: number; low?: number; order: boolean }
export function standOf(box: Look, table: Table, row: Row, { held }: { held: Flow[] } = flowsOf(box, table, row)): Level {
  const level = levelOf(box, table, row), line = table.fields.find((one) => one.id === table.stock!.low), value = line && read(box as Box, table, row, line), low = value === undefined || value === null || value === '' ? undefined : num(value)
  const spoken = tidy(held.reduce((n, one) => (one.n < 0 ? n - one.n : n), 0)), coming = tidy((row.coming?.n ?? 0) + held.reduce((n, one) => (one.n > 0 ? n + one.n : n), 0))
  return { ...(level === undefined ? {} : { level }), held: spoken, coming, ...(low === undefined ? {} : { low }), order: level !== undefined && (low === undefined ? level <= 0 && !coming : level - spoken + coming <= low) }
}
