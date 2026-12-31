// origin: siso build. What can be said about a shelf once it minds itself: how fast a thing goes, the day it runs out, what will be past its
// date before anybody uses it, and how many to order from whom. And how a table that is just a list becomes one.
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { rowName } from '../base/links.ts'
import { readNumber } from '../base/number.ts'
import { newId, type Batch, type Field, type Move, type Row, type Stock, type Table } from '../base/model.ts'
import { isOwner } from '../base/line.ts'
import { dayAt, dayKey, doneOf, num, read, say } from '../fields/values.ts'
import { flattenSet, setFree } from '../making/recipe.ts'
import { ENOUGH, WINDOW } from './need.ts'
import { runsOut, wasted, type Shelf } from './lots.ts'
import { flowsOf, isCount, levelOf, lotsOf, standOf, stockOf, tidy, type Flow } from './stock.ts'

const DAY = 86_400_000, SPAN = 28
export const daysFrom = (from: string, to: string) => Math.round((dayAt(to) - dayAt(from)) / DAY)
export const dayOn = (from: string, days: number) => { const at = new Date(dayAt(from)); at.setDate(at.getDate() + days); return dayKey(at.getTime()) }
const said = (box: Box, table: Table, row: Row, field?: string): number | undefined => { const one = field ? table.fields.find((each) => each.id === field) : undefined, value = one && read(box, table, row, one); return one && value !== undefined && value !== null && value !== '' ? num(value) : undefined }
const words = (box: Box, table: Table, row: Row, field?: string) => { const one = field && table.fields.find((each) => each.id === field); return one ? say(box, table, row, one) : '' }

/** `none`: it is out, or the rows say less than nothing is left. `low`: at the line. `blank`: nobody has counted it, or it is kept by batch and none ever came. */
export type Stand = 'none' | 'low' | 'fine' | 'blank'
export interface Item {
  row: Row; name: string; unit: string; place: string; from: string
  /** Here now, spoken for, and on its way. */
  level?: number; held: number; coming: number
  low?: number; full?: number; pack?: number; least?: number; stand: Stand; /** It is time: at the line, with what is spoken for gone and what is coming here. */ order: boolean
  /** How many go in a day, and the day the last one does. */
  pace?: number; days?: number; out?: string; everSold?: boolean; movedRecently?: boolean; runningOut?: boolean
  /** Good until, and how many will still be here then. */
  until?: string; waste?: number
  counted?: { on: string; at: number; by: string; n: number; was?: number; got?: number }
  /** Kept by batch: all of them, and so many that are past their day or soon will be. */
  lots?: Shelf; soon?: { n: number; until: string; past: boolean }
}
/** A sale, or something used up: not what a count found missing, and not what broke. */
const isSale = (one: Flow) => one.n < 0 && !one.count && (one.trip ? !!one.trip.order : one.slip ? !!one.slip.order || !one.slip.why : true)
/** How many went on each day. What came back is taken off the day it went. */
export function soldBy(gone: readonly Flow[]): Map<string, number> {
  const by = new Map<string, number>(), orders = new Map<string, string[]>(), of = (one: Flow) => one.trip?.order ?? one.slip?.order ?? one.row?.id
  for (const one of gone) if (isSale(one)) { by.set(one.seen, tidy((by.get(one.seen) ?? 0) - one.n)); const order = of(one); if (order) orders.set(order, [...(orders.get(order) ?? []), one.seen]) }
  for (const one of gone) if (one.n > 0 && !one.count) { let back = one.n; for (const day of orders.get(of(one) ?? '') ?? []) { const some = Math.min(back, by.get(day) ?? 0); by.set(day, tidy(by.get(day)! - some)); back -= some } }
  for (const [day, n] of by) if (n <= 0) by.delete(day)
  return by
}
/** Selling the last unit still counts as a day on sale. */
export function paceOf(gone: Flow[], today: string, path: Point[] = [], sold = soldBy(gone), rules: Stock['ageing'] = {}): number | undefined {
  if (sold.size < (rules.orderDays ?? ENOUGH.sold)) return
  let days = 0, orders = 0, units = 0
  for (const day of path.slice(-(rules.windowDays ?? WINDOW))) {
    if (day.day > today) continue
    const n = sold.get(day.day) ?? 0
    if (day.n > 0 || n > 0) days++
    if (n > 0) { orders++; units += n }
  }
  return days >= (rules.inStockDays ?? ENOUGH.days) && orders >= (rules.orderDays ?? ENOUGH.sold) && orders > 0 ? units / days : undefined
}

/** Priced stock keeps its exact value. Only the newest unpriced units can still be here. */
export function agedLots(shelf: Shelf, level: number) {
  const stock = shelf.lots.filter(lot => lot.left > 0), priced = stock.filter(lot => lot.cents !== undefined || lot.batch.total !== undefined)
  const ages = priced.map(lot => ({ day: lot.batch.came, n: lot.left, cents: lot.value }))
  let room = Math.max(0, tidy(level - priced.reduce((n, lot) => n + lot.left, 0))), missing = 0
  for (const lot of stock.filter(lot => lot.cents === undefined && lot.batch.total === undefined).sort((a, b) => b.batch.came.localeCompare(a.batch.came))) {
    if (!room) break
    const n = Math.min(room, lot.left)
    ages.push({ day: lot.batch.came, n, cents: 0 })
    missing = tidy(missing + n)
    room = tidy(room - n)
  }
  return { ages, missing }
}
export function itemOf(box: Box, table: Table, row: Row, today = dayKey(Date.now())): Item {
  const stock = table.stock!, level = levelOf(box, table, row), { gone, held } = flowsOf(box, table, row, today), shelf = lotsOf(box, table, row, today), over = shelf ? runsOut(shelf, today) : [], value = row.values[stock.field]
  const sales = gone.filter(one => !one.trip?.order || !box.one('slip', one.trip.order)), sold = soldBy(sales)
  const rules = stock.ageing, window = Math.min(366, Math.max(1, Math.floor(rules?.windowDays ?? WINDOW)))
  const path = sold.size >= (rules?.orderDays ?? ENOUGH.sold) ? pathOf(box, table, row, today, window - 1, { level, gone })?.path : undefined
  const pace = paceOf(sales, today, path, sold, rules), since = dayOn(today, 1 - window)
  const movedRecently = sales.some(one => !one.count && one.n < 0 && one.seen >= since && one.seen <= today)
  const terms = stock.comes, supplier = terms && shelf?.lots.filter(l => l.cents !== undefined && l.batch.from).sort((a, b) => b.batch.came.localeCompare(a.batch.came))[0]?.batch.from
  const lead = (supplier && terms?.[supplier]) || rules?.leadDays || 21
  const { held: spoken, coming, low, order } = standOf(box, table, row, { held }), full = said(box, table, row, stock.full), pack = said(box, table, row, stock.pack), least = said(box, table, row, stock.least)
  const days = level !== undefined && pace ? Math.max(0, level / pace) : undefined, until = shelf ? shelf.lots.filter((one) => one.left && one.batch.until).map((one) => one.batch.until!).sort()[0] : words(box, table, row, stock.until) ? String(row.values[stock.until!] ?? '').slice(0, 10) || undefined : undefined
  // A list of products that comes in before their stock is not a shop that sold out of all of them. There are still none to sell: `level` stays 0.
  const never = !!shelf && !shelf.lots.length && !shelf.short && !held.length && typeof value !== 'number' && !isCount(value)
  const sure = level !== undefined, keeps = until ? daysFrom(today, until) : undefined, waste = shelf ? wasted(shelf, today, pace) : keeps === undefined || !sure || level! <= 0 ? undefined : keeps < 0 ? level! : pace ? Math.floor(level! - pace * keeps) : undefined
  const stand: Stand = !sure || never ? 'blank' : level! <= 0 ? 'none' : low !== undefined && level! <= low ? 'low' : 'fine'
  return {
    row, name: rowName(box, row.id), unit: words(box, table, row, stock.unit), place: words(box, table, row, stock.place), from: words(box, table, row, stock.from), ...(sure ? { level: level! } : {}), held: spoken, coming, ...(low === undefined ? {} : { low }), ...(full === undefined ? {} : { full }), ...(pack && pack > 1 ? { pack } : {}), ...(least && least > 1 ? { least } : {}), stand,
    order, ...(sold.size ? { everSold: true } : {}), ...(movedRecently ? { movedRecently } : {}),
    ...(days !== undefined && days <= lead ? { runningOut: true } : {}),
    ...(pace ? { pace } : {}), ...(days === undefined ? {} : { days, out: dayOn(today, Math.floor(days)) }), ...(until ? { until } : {}), ...(waste !== undefined && waste >= 1 ? { waste } : {}),
    ...(shelf ? { lots: shelf, ...(over[0] ? { soon: over[0].past ? { n: tidy(over.reduce((n, one) => (one.past ? n + one.left : n), 0)), until: over[0].batch.until!, past: true } : { n: over[0].left, until: over[0].batch.until!, past: false } } : {}) } : {}),
    ...(isCount(value) ? { counted: { on: value.on, at: value.at, by: value.by, n: value.n, ...(value.was === undefined ? {} : { was: value.was }), ...(value.got ? { got: value.got } : {}) } } : {}),
  }
}
export const itemsOf = (box: Box, table: Table, rows = box.all('row').filter((one) => one.table === table.id && !one.bin), today = dayKey(Date.now())): Item[] => (stockOf(table) ? rows.map((row) => itemOf(box, table, row, today)) : [])
/** What needs a hand first: what is out, what is at the line, then by the day it runs out. */
export const byNeed = (all: Item[]) => { const rank = (one: Item) => (one.order ? (one.stand === 'none' ? 0 : 1) : one.stand === 'none' ? 2 : one.stand === 'low' ? 3 : one.stand === 'blank' ? 5 : 4); return [...all].sort((a, z) => rank(a) - rank(z) || (a.days ?? 1e6) - (z.days ?? 1e6) || partOf(a) - partOf(z) || a.name.localeCompare(z.name)) }
/** What has to be ordered here, the most pressing first. */
export const shortOf = (box: Box, table: Table) => byNeed(itemsOf(box, table).filter((one) => one.order))
/** Whose job that is: an owner's, and whoever counted it or ordered it the last time. */
export const seesOrders = (box: Box, one: Item) => isOwner(box.one('person', box.me)) || one.counted?.by === box.me || one.row.coming?.by === box.me
const partOf = (one: Item) => (one.low ? (one.level ?? 0) / one.low : 1e3)
/** How many to order: up to a full shelf, else four weeks of it above the line, else twice the line. In whole boxes, when it comes in boxes. */
export function toOrder(one: Item): number {
  const left = (one.level ?? 0) - one.held + one.coming, low = one.low ?? 0, up = one.full ?? (one.pace ? low + one.pace * SPAN : Math.max(low * 2, 1)), n = Math.max(1, Math.ceil(up - left))
  return one.pack ? Math.ceil(n / one.pack) * one.pack : n
}

/** "24+12", "3x12+5": what somebody says aloud in front of a shelf. */
export function addUp(typed: string): number | undefined {
  const parts = typed.split('+').map((one) => one.trim()).filter(Boolean).map((one) => one.split(/[x×*]/).map((each) => readNumber(each.trim())).reduce((n, each) => n * each, 1))
  return parts.length && parts.every((one) => Number.isFinite(one) && one >= 0) ? tidy(parts.reduce((n, one) => n + one, 0)) : undefined
}
/** What a thing cost us: the field that says so, else the first amount of money it has. */
export const costOf = (table: Table) => table.fields.find((one) => one.id === table.stock?.cost)

/** It is on its way, or no longer. */
export const expect = (box: Box, row: Row, n: number) => box.patch('row', row.id, { coming: n > 0 ? { n: tidy(n), at: Date.now(), by: box.me } : undefined })
/** Some came, some went. What was ordered and did not come is still on its way, unless nobody waits for it. */
export function came(box: Box, table: Table, row: Row, n: number, { why, rest = false }: { why?: string; rest?: boolean } = {}) {
  const now = box.one('row', row.id); if (!now || !table.stock || !n) return
  const left = (now.coming?.n ?? 0) - n
  box.patch('row', row.id, { values: { ...now.values, [table.stock.field]: { add: n, ...(why ? { why } : {}) } }, at: Date.now(), by: box.me, ...(n > 0 && now.coming ? { coming: rest && left > 0 ? { ...now.coming, n: tidy(left) } : undefined } : {}) })
}

/** The line its level drew over the last weeks, day by day, and where it goes from here. */
export interface Point { day: string; n: number }
export function pathOf(box: Box, table: Table, row: Row, today = dayKey(Date.now()), back = 42, known?: { level?: number; gone: Flow[] }): { path: Point[]; counts: { day: string; from?: number; to: number }[] } | null {
  const now = known ? known.level : levelOf(box, table, row), value = row.values[table.stock!.field]; if (now === undefined) return null
  const { gone } = known ?? flowsOf(box, table, row, today), first = [...gone.map((one) => one.seen), isCount(value) ? value.on : today, ...(row.lots ? [row.lots.on] : [])].sort()[0]!, from = [first, dayOn(today, -back)].sort()[1]!, by = new Map<string, number>()
  for (const one of gone) by.set(one.seen, (by.get(one.seen) ?? 0) + one.n)
  const path: Point[] = [], counts: { day: string; from?: number; to: number }[] = []
  let n = now
  for (let day = today; day >= from; day = dayOn(day, -1)) {
    path.unshift({ day, n: tidy(n) })
    // Before somebody counted, it was what it should have been, and a day earlier what went that day was still here.
    if (isCount(value) && value.on === day) { counts.push({ day, to: value.n, ...(value.was === undefined ? {} : { from: value.was }) }); if (value.was !== undefined && !row.lots) n += value.was - value.n }
    n -= by.get(day) ?? 0
  }
  return { path, counts }
}

const OUT = /\b(charge|sale|sold|order|line|use|used|usage|repair|part|bake|recipe|basket|invoice|visit|plant list|ban|don|dung|xuat|hoa don)/, IN = /\b(delivery|deliveries|purchases?|buys?|bought|received|receipt|new stock|came in|restock|roast|nhap|mua|hang ve|giao den)/
const MANY = /\b(count|qty|quantity|pieces?|pcs|units?|number|many|bags|kg|litres?|good|so luong|sl|cai|kien)\b/, HERE = /\b(in stock|stock|on shelf|shelf|on hand|left|count|quantity|qty|pieces|ton|con|so luong)\b/, LOW = /\b(order at|reorder|buy more|minimum|min|at least|low|dat lai|toi thieu|muc dat)\b/, FULL = /\b(full|max|maximum|par|day ke|toi da)\b/
const numbers = (table: Table) => table.fields.filter((one) => one.type === 'number' || one.type === 'sum')
const CALLED_OFF = /\b(cancel\w*|lost|refused|rejected|returned|no.?show|huy|tu choi|tra lai|khong den)\b/
/** It counts from this state on, and in every later one that does not call it off. */
export function onceIs(field: Field, id: string | undefined): Move['when'] {
  if (field.type === 'check') return { field: field.id, any: [] }
  const all = field.options ?? [], at = all.findIndex((one) => one.id === id)
  return at < 0 ? undefined : { field: field.id, any: all.slice(at).filter((one, n) => !n || (one.tone !== 'crit' && !CALLED_OFF.test(fold(one.label)))).map((one) => one.id) }
}
/** What moves things of this table, as far as names and links can tell: the tables that point at it and say how many. */
export function movesFor(box: Pick<Box, 'all'>, table: Table): Move[] {
  return box.all('table').filter((one) => one.id !== table.id).flatMap((there): Move[] => {
    const link = there.fields.find((one) => one.type === 'link' && one.to === table.id); if (!link) return []
    const name = fold(there.name), up = IN.test(name) && !/\border\b/.test(name), many = numbers(there).find((one) => MANY.test(fold(one.name))), done = doneOf(there), tick = there.fields.find((one) => one.type === 'check')
    // A table that only mentions it takes nothing.
    if (!many && !OUT.test(name) && !IN.test(name)) return []
    const when = done ? onceIs(done.field, done.field.options!.find((one) => one.tone === 'ok')!.id) : tick ? onceIs(tick, undefined) : undefined, day = when ? undefined : there.fields.find((one) => one.type === 'date' && !one.due)
    return [{ id: newId(), table: there.id, link: link.id, ...(many ? { count: many.id } : {}), ...(day ? { day: day.id } : {}), ...(when ? { when } : {}), ...(up ? { up } : {}) }]
  })
}
/** A table as a shelf, read off what its fields are called. Nothing, when it has no number that could be one. */
export function guess(box: Pick<Box, 'all' | 'one'>, table: Table): Stock | undefined {
  const free = table.fields.filter((one) => one.type === 'number'), low = free.find((one) => LOW.test(fold(one.name))), full = free.find((one) => one !== low && FULL.test(fold(one.name))), field = free.find((one) => one !== low && one !== full && HERE.test(fold(one.name))) ?? free.find((one) => one !== low && one !== full); if (!field) return undefined
  const by = (test: RegExp, types: Field['type'][]) => table.fields.find((one) => types.includes(one.type) && test.test(fold(one.name)))?.id
  const some = { low: low?.id, full: full?.id, pack: by(/\b(pack|box|case|carton)( of| size)?\b|\bthung\b|\bhop\b/, ['number']), unit: by(/\bunit\b|\bdon vi\b/, ['choice', 'text']), place: by(/\b(kept|keep|shelf|place|where|location|room|noi|ke)\b/, ['choice', 'text', 'link']), from: by(/\b(supplier|seller|from|vendor|nha cung cap|ncc)\b/, ['link', 'text', 'choice']), until: by(/\b(use by|best before|expir|good until|han dung|het han)/, ['date']), cost: by(/\bcost\b|\bbuy|\bgia (von|nhap)\b/, ['money']) ?? table.fields.find((one) => one.type === 'money')?.id }
  return { field: field.id, ...Object.fromEntries(Object.entries(some).filter(([, id]) => id && id !== field.id)), moves: movesFor(box, table) }
}
/** From now on its number minds itself. What stands there was counted now, unless somebody says when. */
export function mind(box: Box, table: Table, stock: Stock, on?: string) {
  box.together(() => {
    box.patch('table', table.id, { stock })
    for (const row of box.all('row')) { const n = row.table === table.id ? row.values[stock.field] : undefined; if (typeof n === 'number') box.patch('row', row.id, { values: { ...row.values, [stock.field]: on ? { n, on, at: dayAt(on), by: box.me } : n } }) }
  })
}
/** It is a plain number again, as it stands. */
export function letGo(box: Box, table: Table) {
  const stock = table.stock; if (!stock) return
  box.together(() => { const now = new Map(box.all('row').flatMap((row) => (row.table === table.id ? [[row.id, levelOf(box, table, row)] as const] : []))); box.patch('table', table.id, { stock: undefined }); for (const [id, n] of now) { const row = box.one('row', id)!; box.patch('row', id, { values: { ...row.values, [stock.field]: n }, coming: undefined, ...(row.lots ? {} : { slips: undefined }) }) } })
}
/** Reads a table as a shelf, and gives it the two numbers a shelf needs where it has none. */
export const becomeShelf = (box: Box, table: Table, here: string, line: string) => box.together(() => {
  const had = guess(box, table), fields = [...table.fields]
  if (!had) fields.push({ id: newId(), name: here, type: 'number' })
  if (!had?.low) fields.push({ id: newId(), name: line, type: 'number' })
  if (fields.length !== table.fields.length) box.patch('table', table.id, { fields })
  const now = box.one('table', table.id)!; mind(box, now, had ? { ...had, low: had.low ?? fields.at(-1)!.id } : { ...guess(box, now)!, field: fields.at(-2)!.id, low: fields.at(-1)!.id })
})
/** What a movement is called on a line: the row it came from, else whom it went to, else why. */
export const flowName = (box: Box, one: Flow) => (one.row ? rowName(box, one.row.id) : one.trip?.who ?? one.slip?.why ?? one.trip?.why ?? '')
export const linksTo = (box: Pick<Box, 'all'>, table: Table) => box.all('table').filter((one) => one.id !== table.id && one.fields.some((field) => field.type === 'link' && field.to === table.id))
/** A batch as it is spoken of where nobody gave it a number: by the day it came. */
export const callBatch = (one: Batch) => one.code || (one.first ? 'from before' : `of ${one.came}`)
/** Its batches for an agent, the one that goes next first, and how to take from one of them. */
function batchLines(box: Box, table: Table, { lots, row }: Item): string {
  const some = lots!.lots.filter((one) => one.left), currency = costOf(table)?.currency ?? box.one('house', 'house')?.currency ?? 'EUR'
  return `\nBatches, ${row.lots!.by === 'soon' ? 'soonest best-before' : 'first in'} goes first: ${some.length ? some.slice(0, 20).map((one) => [`${callBatch(one.batch)}: ${one.left}`, one.kept ? `${one.kept} kept for orders` : '', one.batch.until ? `best before ${one.batch.until}${one.past ? ' (PAST)' : ''}` : '', one.cents === undefined ? '' : `cost ${(one.cents / 10 ** minorDigits(currency)).toFixed(minorDigits(currency))} each`, one.cells.some((each) => each.place) ? one.cells.map((each) => `${each.left} in ${each.place || 'its usual place'}`).join(' and ') : '', one.stopped ? `HELD BACK, not for sale${one.stopped.why ? `: ${one.stopped.why}` : ''}` : ''].filter(Boolean).join(', ')).join('; ') : 'none left'}.${some.some((one) => one.batch.code) ? ` To take from one, write its number as "-2 broken, batch ${some.find((one) => one.batch.code)!.batch.code}" into ${table.fields.find((one) => one.id === table.stock!.field)!.name}.` : ''}`
}
/** How one thing stands, told to an agent. */
export function onShelf(box: Box, table: Table, row: Row): string {
  if (row.make?.as === 'set') {
    const free = setFree(box, row), parts = [...flattenSet(box, row.id)].map(([id, n]) => `${n}× ${rowName(box, id)} (row/${id})`).join(', ')
    return `Made on sale (set): ${free === undefined ? 'parts not counted' : `${free} can be made from parts`}.${parts ? ` Parts: ${parts}.` : ''}`
  }
  if (!stockOf(table)) return ''
  const one = itemOf(box, table, row), unit = one.unit ? ` ${one.unit}` : ''; if (one.level === undefined) return 'On the shelf: nobody has counted it.'
  const { gone } = flowsOf(box, table, row), last = gone.filter((each) => each.on).sort((a, z) => (a.seen < z.seen ? 1 : -1)).slice(0, 5)
  return `On the shelf: ${[`${one.level}${unit} here`, one.held ? `${one.held} spoken for` : '', one.coming ? `${one.coming} on the way` : '', one.low === undefined ? '' : `order at ${one.low}`, one.order ? `has to be ordered: ${toOrder(one)}${one.from ? ` from ${one.from}` : ''}` : '', one.out ? `lasts until about ${one.out}` : '', one.waste ? `${one.waste} will be past ${one.until}` : '', one.counted ? `counted ${one.counted.n} on ${one.counted.on}` : ''].filter(Boolean).join(', ')}.${one.lots ? batchLines(box, table, one) : ''}${last.length ? `\nLast: ${last.map((each) => `${each.seen} ${each.n > 0 ? '+' : ''}${each.n} ${each.row ? `${rowName(box, each.row.id)} (row/${each.row.id})` : each.slip?.why ?? each.trip?.why ?? 'by hand'}${each.batch ? ` (batch ${callBatch(each.batch)})` : ''}`).join('; ')}` : ''}`
}
