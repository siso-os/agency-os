// origin: a partner's buying, taken over as code and set on the box. What is done with a purchase: written down, taken in, paid, put right, cancelled.
// Taking in writes a batch for every line in `stock/`; asking for the money writes one bill for each supplier in `money/`. Each act is one step of undo.
import type { Box } from '../base/box.ts'
import { newId, type Bill, type Buy, type BuyFix, type BuyLine, type Order } from '../base/model.ts'
import { stockOf, lotsOf } from '../stock/stock.ts'
import { byBatch, costAfterAll, goOut, recount, takeIn, type No } from '../stock/goods.ts'
import { sameCode } from '../stock/pieces.ts'
import type { Plan } from '../stock/plan.ts'
import { isWhole } from '../stock/boxes.ts'
import { dayKey } from '../fields/values.ts'
import { lastCost, thingOf } from './find.ts'
import { isAwaited, partsOf, sameOpen } from './open.ts'
import { keep } from '../order-rules/shelf.ts'
import { backsBy } from './back.ts'
import { buyCreditSum } from './credits.ts'
import { MOST, asksBy, owedOn, type Ask } from './owed.ts'
import { ownYes } from '../money/index.ts'
import { costs, lineSum, sumOf, unshared } from './sums.ts'
import { unevenBuys } from './uneven.ts'

export const today = () => dayKey(Date.now())
/** P000024: the one after the last. */
export function nextNumber(buys: readonly Pick<Buy, 'number'>[]): string { return `P${String(Math.max(0, ...buys.map((one) => Number(/(\d+)$/.exec(one.number)?.[1] ?? 0))) + 1).padStart(6, '0')}` }
export type Written = Pick<Buy, 'who' | 'day' | 'lines'> & Partial<Pick<Buy, 'from' | 'due' | 'bill' | 'note' | 'off' | 'extra' | 'tops' | 'vat' | 'paid' | 'order' | 'by' | 'night' | 'sells'>>
export function writeBuy(box: Box, said: Written): Buy {
  const at = Date.now(); return box.put('buy', { id: newId(), number: nextNumber(box.all('buy')), state: 'draft', currency: box.one('house', 'house')!.currency, steps: [{ to: 'draft', by: said.by ?? box.me, at }], by: box.me, at, ...said, freightRuleVersion: 2 })
}
/** Why it cannot be taken in: no thing in it, no number of a line, more off than a line comes to, a cost there is no way to share out, or what the shelf says (`stock/goods.ts`). */
/** Once it is in there is more: some of it has gone (`n`), is kept for somebody, or has numbers of its own; its price was taken away; an order waits for it; more was paid (`sum`). */
export type Wrong = { why: 'lines' | 'count' | 'less' | 'state' | 'codes' | 'sold' | 'paid' | 'left' | 'kept' | 'numbers' | 'counted' | 'price' | 'order' | 'under' | 'boxes' | 'weight' | 'spread' | 'same' | /** what was entered against it does not add up (`uneven.ts`) */ 'uneven' | No; line?: BuyLine; n?: number; sum?: number; /** The number of the purchase that asks for the same. */ twin?: string }
export function wrongIn(buy: Pick<Buy, 'lines' | 'tops'>): Wrong | undefined {
  if (!buy.lines.length) return { why: 'lines' }
  for (const line of buy.lines) { if (!(line.count > 0)) return { why: 'count', line }; if (!isWhole(line)) return { why: 'boxes', line, n: line.by! }; if ((line.codes?.length ?? 0) > line.count) return { why: 'codes', line }; try { lineSum(line) } catch { return { why: 'less', line } } }
  const none = unshared(buy); return none ? (none.line ? { why: 'weight', line: none.line } : { why: 'spread' }) : undefined
}
/** It is ordered from them, and awaited from now on; `day` is when they said. Asked for once more it only says another day. The same goods, as many of
 *  each, that they already owe us are not ordered twice: that is said, and whoever means it changes how many. */
export function place(box: Box, id: string, day?: string): Wrong | undefined {
  const buy = box.one('buy', id); if (!buy || buy.state !== 'draft') return { why: 'state' }
  const wrong = wrongIn({ lines: buy.lines }); if (wrong) return wrong
  const twin = buy.placed ? undefined : sameOpen(box.all('buy'), buy); if (twin) return { why: 'same', twin: twin.number }
  box.patch('buy', id, { placed: { at: Date.now(), by: box.me, ...buy.placed, ...(day ? { for: day } : {}) } })
}
/** The goods are here: each line becomes a batch, at what one of it cost in the end. All of it or nothing, so everything is asked before anything is written.
 *  `came`: how many of each line, when not all did. What was ordered and did not come stays awaited, as a purchase of its own that says which it is the rest of. */
export function receive(box: Box, id: string, came?: ReadonlyMap<string, number>): Wrong | undefined {
  const had = box.one('buy', id); if (!had || had.state !== 'draft') return { why: 'state' }
  const { here, rest } = came ? partsOf(had, came) : { here: had.lines, rest: [] }, buy: Buy = { ...had, lines: here }
  const wrong = wrongIn(buy); if (wrong) return wrong
  const each = costs(buy), numbers = numbersThere(box); for (const line of here) { const no = cannotCome(box, line, numbers); if (no) return no }
  const at = Date.now()
  box.together(() => {
    if (rest.length && isAwaited(had)) box.put('buy', { id: newId(), number: nextNumber(box.all('buy')), ...(had.from ? { from: had.from } : {}), who: had.who, state: 'draft', day: today(), currency: had.currency, lines: rest, freightRuleVersion: 2, ...(had.order ? { order: had.order } : {}), ...(had.placed ? { placed: had.placed } : {}), rest: had.id, steps: [{ to: 'draft', by: box.me, at }], by: box.me, at })
    box.patch('buy', id, { state: 'in', lines: here.map((line, n) => comeIn(box, buy, line, each[n], n)), steps: [...had.steps, { to: 'in', by: box.me, at }] })
    // Bought for an order: it is kept for that one, before somebody else buys it.
    const order = had.order ? box.one('order', had.order) : undefined; if (order?.state === 'confirmed') keep(box, order)
  })
}
const numbersThere = (box: Box) => new Set(box.all('piece').map((one) => `${one.row} ${sameCode(one.code)}`))
/** Why this line cannot go on the shelf. `had`: the numbers that are there, and it adds its own. */
function cannotCome(box: Box, line: BuyLine, had: Set<string>): Wrong | undefined {
  const row = box.one('row', line.stock); if (!row || row.bin) return { why: 'gone', line }
  if (row.lots?.pieces && !Number.isInteger(line.count)) return { why: 'none', line }
  const codes = (line.codes ?? []).map(sameCode); if (codes.some((one) => !one) || (codes.length && codes.length !== line.count)) return { why: 'codes', line }
  for (const code of codes) { const key = `${line.stock} ${code}`; if (had.has(key)) return { why: 'twice', line }; had.add(key) }
}
/** One line goes on the shelf, as a batch at what one of it cost in the end. */
function comeIn(box: Box, buy: Buy, line: BuyLine, cents: number | undefined, index: number): BuyLine {
  const row = box.one('row', line.stock)!, table = box.one('table', row.table)
  if (!table || !stockOf(table)) return line // for sale, and nobody counts it
  if (!row.lots) byBatch(box, line.stock)
  const pieces = !!box.one('row', line.stock)!.lots?.pieces
  // Equal-cost receipts with the same batch code are pooled by takeIn. Keep colour splits apart.
  const code = line.colour ? [buy.number, line.colour, index + 1].join(' · ') : buy.number
  const done = takeIn(box, line.stock, { n: line.count, code, came: buy.day, from: buy.who, ...(cents === undefined ? {} : { cents }), ...(line.until ? { until: line.until } : {}), ...(pieces && line.codes?.length ? { codes: line.codes } : {}), rest: true })
  return done.ok && done.parts[0]?.batch ? { ...line, batch: done.parts[0].batch.id } : line
}
/** Not to be. A draft was never on a shelf. What came goes out again, as long as every piece is still there and nothing was paid; whoever was asked for the money is not any more. */
export function cancel(box: Box, id: string, why?: string): Wrong | undefined {
  const buy = box.one('buy', id); if (!buy || buy.state === 'off') return { why: 'state' }
  const end = () => box.patch('buy', id, { state: 'off', steps: [...buy.steps, { to: 'off', by: box.me, at: Date.now(), ...(why?.trim() ? { why: why.trim() } : {}) }] })
  if (buy.state === 'draft') { end(); return }
  const asks = asksBy(box.all('bill')).get(id) ?? []; if (asks.some((one) => one.state !== 'asked') || buyCreditSum(buy.credits) > 0) return { why: 'paid' }
  if (unevenBuys(box, [buy]).size) return { why: 'uneven' }
  for (const line of buy.lines) { const left = line.batch ? leftOf(box, line) : line.count; if (left < need(buy, line)) return { why: 'sold', line } }
  box.together(() => {
    for (const line of buy.lines) if (line.batch) goOut(box, line.stock, line.count, { batch: line.batch, any: true, why: buy.number })
    for (const ask of asks) withdraw(box, ask.bill, buy.number)
    end()
  })
}
const need = (buy: Buy, line: BuyLine) => buy.lines.reduce((n, one) => (one.batch && one.batch === line.batch ? n + one.count : n), 0) || line.count
/** How much of what came with this line is still here. */
export function leftOf(box: Box, line: BuyLine): number { const row = box.one('row', line.stock), table = row && box.one('table', row.table); return (row && table && lotsOf(box, table, row)?.lots.find((one) => one.batch.id === line.batch)?.left) ?? 0 }
/** A request that asked for this purchase falls with it: whoever says yes reads the paper as it was sent. What else stood in it can be asked for again. */
const withdraw = (box: Box, bill: string, why: string) => { if (box.one('bill', bill)) box.patch('bill', bill, { state: 'void', no: { by: box.me, at: Date.now(), why } }) }

/** Asks for the money: one bill for each supplier, a line for each purchase, so whoever says yes to bills says yes to these (`people/line.ts`). Those of one
 *  go are one payment run, and get one answer. Of a list that has changed since it was read nothing is asked at all, nor where one does not add up
 *  (`uneven.ts`). It leaves nothing by itself. */
export function askFor(box: Box, wants: { id: string; amount: number }[], /** Who gets it, and by when. */ day = today()): Bill[] {
  const asks = asksBy(box.all('bill')), backs = backsBy(box), heaps = new Map<string, { buy: Buy; amount: number }[]>()
  for (const [n, { id, amount: sum }] of wants.slice(0, MOST).entries()) {
    const buy = box.one('buy', id), owed = buy && owedOn(buy, asks.get(id), day, backs.get(id)); if (!owed || !(sum > 0) || sum > owed.owes - owed.waits || wants.findIndex((one) => one.id === id) !== n) return []
    const key = `${buy.from ?? buy.who} ${buy.currency}`; heaps.set(key, [...(heaps.get(key) ?? []), { buy, amount: sum }])
  }
  if (unevenBuys(box, [...heaps.values()].flatMap((all) => all.map((one) => one.buy)), { backs }).size) return []
  const go = newId(), many = (currency: string) => [...heaps.values()].filter((all) => all[0]!.buy.currency === currency).length > 1
  return box.together(() => [...heaps.values()].map((all) => {
    const first = all[0]!.buy, due = all.map((one) => one.buy.due).filter((one) => !!one).sort()[0] ?? day
    return box.put('bill', { id: newId(), way: 'out', number: all.length === 1 ? first.bill || first.number : `${first.number} +${all.length - 1}`, who: first.who, ...(first.from ? { row: first.from } : {}), lines: all.map(({ buy, amount }) => ({ id: newId(), words: buy.bill ? `${buy.number} · ${buy.bill}` : buy.number, count: 1, price: amount, buy: buy.id })), tax: '0', currency: first.currency, ...(many(first.currency) ? { run: `${go}-${first.currency}` } : {}), sent: day, due, state: 'sent', by: box.me, at: Date.now(), ...ownYes(box) })
  }))
}
/** Another supplier, while it is a draft. */
export const giveTo = (box: Box, id: string, from: string, who: string) => { if (box.one('buy', id)?.state === 'draft') box.patch('buy', id, { from, who }) }
export type Right = Partial<Pick<Buy, 'day' | 'due' | 'bill' | 'note' | 'off' | 'extra' | 'tops' | 'vat' | 'lines'>>
type Put = { buy: Buy; next: Buy; /** What each line that stays had more or less of, by batch. */ more: Map<string, { line: BuyLine; n: number }>; fresh: Set<string>; gone: BuyLine[]; /** A request that asks for more than is owed now. */ asks: Ask[] }
/** Everything there is to ask before a purchase that is in is put right, and what would change. The page asks it as it is typed. */
export function toPutRight(box: Box, id: string, { lines: said, ...part }: Right): Put | Wrong {
  const buy = box.one('buy', id); if (!buy || buy.state !== 'in') return { why: 'state' }
  const had = new Map(buy.lines.map((one) => [one.id, one])), lines = (said ?? buy.lines).map((one): BuyLine => { const was = had.get(one.id); if (!was) { const { batch: _none, ...rest } = one; return rest } return { ...one, stock: was.stock, words: was.words, ...(was.batch ? { batch: was.batch } : {}), ...(was.codes ? { codes: was.codes } : {}) } }), next: Buy = { ...buy, ...part, lines }
  const codes = lines.find((one) => had.get(one.id)?.codes && had.get(one.id)!.count !== one.count); if (codes) return { why: 'numbers', line: codes }
  const wrong = wrongIn(next); if (wrong) return wrong
  if (unevenBuys(box, [buy]).size) return { why: 'uneven' }
  const blank = lines.find((one) => one.price === undefined && had.get(one.id)?.price !== undefined); if (blank) return { why: 'price', line: blank }
  const stays = new Set(lines.map((one) => one.id)), gone = buy.lines.filter((one) => !stays.has(one.id)), fresh = new Set(lines.filter((one) => !had.has(one.id)).map((one) => one.id)), more = new Map<string, { line: BuyLine; n: number }>()
  // What was bought for an order stands on that order by this very thing.
  if (buy.order && gone.length) return { why: 'order', line: gone[0]! }
  for (const line of [...lines.filter((one) => had.has(one.id)), ...gone]) { const n = (stays.has(line.id) ? line.count : 0) - had.get(line.id)!.count, was = line.batch ? more.get(line.batch) : undefined; if (n && line.batch) more.set(line.batch, { line, n: Math.round(((was?.n ?? 0) + n) * 1000) / 1000 }) }
  for (const [batch, { line, n }] of more) {
    if (!n) { more.delete(batch); continue }
    const row = box.one('row', line.stock), table = row && box.one('table', row.table), lot = row && table && lotsOf(box, table, row)?.lots.find((one) => one.batch.id === batch)
    if (!row || row.bin) return { why: 'gone', line }
    if (!lot) return { why: 'counted', line }
    if (row.lots?.pieces && !Number.isInteger(n)) return { why: 'none', line }
    if (box.all('piece').some((one) => one.batch === batch)) return { why: 'numbers', line }
    if (n > 0) continue
    const out = Math.round((need(buy, line) - lot.left) * 1000) / 1000; if (lot.left < -n) return { why: 'left', line, n: Math.max(0, out) }
    if (lot.stopped || lot.free < -n) return { why: 'kept', line }
  }
  const taken = numbersThere(box); for (const line of lines) if (fresh.has(line.id)) { const no = cannotCome(box, line, taken); if (no) return no }
  // Less than has been paid, credited, or agreed to: that money has to come back first.
  const all = asksBy(box.all('bill')).get(id) ?? [], settled = buyCreditSum(buy.credits), paid = (buy.paid?.cents ?? 0) + settled + all.reduce((n, one) => (one.state === 'asked' ? n : n + one.amount), 0), sum = sumOf(next).all; if (sum !== sumOf(buy).all && sum < paid) return { why: 'under', sum: paid }
  let open = sum - paid; const asks = all.filter((one) => one.state === 'asked' && (open -= one.amount) < 0)
  return { buy, next, more, fresh, gone, asks }
}
/** What one of each batch cost in the end: a thing that stands on two lines at one cost lies in one batch, so it is what they cost together. */
function eachOf(buy: Buy): Map<string, number> {
  const each = costs(buy), heaps = new Map<string, { n: number; cents: number }>(); buy.lines.forEach((line, k) => { const cents = each[k]; if (!line.batch || cents === undefined) return; const had = heaps.get(line.batch) ?? { n: 0, cents: 0 }; heaps.set(line.batch, { n: had.n + line.count, cents: had.cents + cents * line.count }) })
  return new Map([...heaps].map(([batch, { n, cents }]) => [batch, Math.round(cents / n)]))
}
/** Puts right what was written wrong once it is in: money, days, numbers, how many came, a line too many or one that was forgotten. How it stood stays written
 *  down with the reason. What had gone by then keeps the cost it was sold at; what that comes to is said with the reason, and counts on the day it is put right. */
export function putRight(box: Box, id: string, right: Right, why: string): Wrong | undefined {
  if (!why.trim()) return { why: 'state' }
  const put = toPutRight(box, id, right); if ('why' in put) return put
  const { buy, next, more, fresh, gone, asks } = put, was = eachOf(buy), goods = more.size > 0 || fresh.size > 0 || gone.length > 0 || next.lines.some((one) => buy.lines.some((each) => each.id === one.id && each.count !== one.count)), says = `${buy.number}: ${why.trim()}`
  box.together(() => {
    for (const [batch, { line, n }] of more) recount(box, line.stock, batch, n, says)
    const each = costs(next), lines = next.lines.map((line, n) => (fresh.has(line.id) ? comeIn(box, buy, line, each[n], n) : line)); let less = 0
    for (const [batch, cents] of eachOf({ ...next, lines })) { const line = lines.find((one) => one.batch === batch)!; if (was.get(batch) === cents || (!was.has(batch) && fresh.has(line.id))) continue; const done = costAfterAll(box, line.stock, batch, cents); if (!('ok' in done)) less += done.gone }
    for (const ask of asks) withdraw(box, ask.bill, buy.number)
    const fix: BuyFix = { by: box.me, at: Date.now(), why: why.trim(), was: { day: buy.day, ...(buy.due ? { due: buy.due } : {}), ...(buy.bill ? { bill: buy.bill } : {}), ...(buy.note ? { note: buy.note } : {}), ...(buy.off ? { off: buy.off } : {}), ...(buy.extra ? { extra: buy.extra } : {}), ...(buy.tops ? { tops: buy.tops } : {}), ...(buy.vat ? { vat: buy.vat } : {}), prices: Object.fromEntries(buy.lines.map((one) => [one.id, one.price])), ...(goods ? { lines: buy.lines.map(({ id, words, count }) => ({ id, words, count })) } : {}) }, ...(less ? { gone: less } : {}) }
    const { lines: _lines, ...part } = right; box.patch('buy', id, { ...part, lines, fixes: [...(buy.fixes ?? []), fix] })
  })
}

/** What an order is still short of, by who it is bought from: more is promised than lies there, and nobody is buying it for that order yet. */
export function shortFor(box: Box, order: Order): { from: string; lines: BuyLine[] }[] {
  if (!['confirmed', 'ready'].includes(order.state)) return []
  const bought = new Set(box.all('buy').flatMap((one) => (one.order === order.id && one.state !== 'off' ? one.lines.map((line) => line.stock) : []))), heaps = new Map<string, BuyLine[]>(), wants = new Map<string, number>()
  for (const line of order.lines) if (line.stock) wants.set(line.stock, (wants.get(line.stock) ?? 0) + line.count)
  for (const [id, n] of wants) {
    const row = box.one('row', id), table = row && box.one('table', row.table); if (!row || !table || !stockOf(table) || bought.has(id)) continue
    const thing = thingOf(box, table, row), less = Math.round((n - Math.max(0, thing.level ?? 0)) * 1000) / 1000; if (!(less > 0) || thing.level === undefined) continue
    const from = thing.from ?? '', cost = lastCost(box, table, row); heaps.set(from, [...(heaps.get(from) ?? []), { id: newId(), stock: id, words: thing.name, count: less, ...(cost === undefined ? {} : { price: cost }) }])
  }
  return [...heaps].map(([from, lines]) => ({ from, lines }))
}
/** What to order, as a draft for each supplier at what one cost the last time. Nothing goes out: the draft is sent, priced and taken in like any other. */
export function orderThem(box: Box, wants: { plan: Plan; n: number }[], more: Pick<Written, 'by' | 'night'> & { day?: string } = {}): Buy[] {
  const heaps = new Map<string, { plan: Plan; n: number }[]>()
  for (const one of wants) if (one.n > 0) { const key = one.plan.from ?? `?${one.plan.who}`; heaps.set(key, [...(heaps.get(key) ?? []), one]) }
  return box.together(() => [...heaps.values()].map((some) => {
    const { from, who } = some[0]!.plan
    return writeBuy(box, { ...(from ? { from } : {}), who, day: today(), ...more, lines: some.map(({ plan: { row, table, item }, n }) => { const cost = lastCost(box, table, row); return { id: newId(), stock: row.id, words: item.name, count: n, ...(item.pack && n % item.pack === 0 ? { by: item.pack } : {}), ...(cost === undefined ? {} : { price: cost }) } }) })
  }))
}
