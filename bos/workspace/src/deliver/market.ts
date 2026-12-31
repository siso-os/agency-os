// origin: a partner's rules, taken over and set on the box. The order file of a marketplace becomes orders, once each: the same file again writes nothing, one
// that went further moves its order on, and an older file never moves one back. What the marketplace keeps stands beside the order and not in it, and no
// invoice is written. Of the buyer nothing is read. Goods that come back are one job for the store.
import type { Box } from '../base/box.ts'
import { newId, type MarketFees, type MarketState, type Order, type OrderBack, type Parcel, type Report, type ReportLine } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { bring } from '../order-rules/acts.ts'
import { newLine, newOrder } from '../order-rules/new.ts'
import { sumOf, worthOf } from '../order-rules/order.ts'
import type { World } from '../base/line.ts'
import type { Sheet } from '../sheets-in/study.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { plainCode } from '../base/code.ts'
import { goodsOf, type Good } from '../till/goods.ts'
import { daysIn, headsIn, headingsOf, moneyIn, nameIn, said, wholeIn, type Heads } from './cells.ts'
import { FAR, furthest, LAYOUTS, MARKET_NAMES, MARKETS, stateOf, type Column, type Market } from './market-words.ts'
import { numberOf } from './parcel.ts'
import { wasRead } from './settle.ts'

export type Refusal = 'number' | 'broken' | 'day' | 'count' | 'twice' | 'days' | 'word' | 'money'
export interface SaleLine { sku: string; name: string; sort: string; count: number; back: number; price?: number }
export interface Sale { id: string; on: string; state: MarketState; said: string; code?: string; carrier?: string; row: number; lines: SaleLine[]; off?: number; gave?: number; fees?: MarketFees }
export interface Orders { market: Market; sales: Sale[]; refused: { row: number; name: string; why: Refusal; word?: string }[]; from?: string; until?: string }
/** `lacks`: it looks like that marketplace's, without these columns. */
export type Unread = { why: 'mixed' | 'sheets' } | { why: 'headings'; market?: Market; lacks: string[]; headings: string[] }

const lacking = (market: Market, at: Partial<Record<Column, number>>): Column[] => { const { needs, one } = LAYOUTS[market]; return [...needs.filter((key) => at[key] === undefined), ...(one?.every((key) => at[key] === undefined) ? [one[0]!] : [])] }
const headsOf = (sheets: readonly Sheet[], market: Market): Heads<Column> | undefined => headsIn(sheets, LAYOUTS[market].at as Record<Column, readonly string[]>, (at) => !lacking(market, at).length)
export function readOrders(sheets: readonly Sheet[], currency: string, today: string): Orders | Unread {
  const all = MARKETS.flatMap((market) => sheets.flatMap((sheet) => { const found = headsOf([sheet], market); return found ? [{ market, found }] : [] }))
  if (new Set(all.map((one) => one.market)).size > 1) return { why: 'mixed' }
  if (all.length > 1) return { why: 'sheets' }
  const [one] = all; if (one) return read(one.market, one.found, currency, today)
  const near = MARKETS.flatMap((market) => { const some = headsIn(sheets, LAYOUTS[market].at as Record<Column, readonly string[]>, (at) => Object.keys(at).length >= 2); return some ? [{ market, lacks: lacking(market, some.at) }] : [] }).sort((a, z) => a.lacks.length - z.lacks.length)[0]
  return { why: 'headings', ...(near ? { market: near.market } : {}), lacks: near ? near.lacks.map((key) => LAYOUTS[near.market].at[key]![0]!) : [], headings: headingsOf(sheets) }
}
function read(market: Market, { sheet, row, at }: Heads<Column>, currency: string, today: string): Orders {
  const body = sheet.cells.slice(row + 1), cell = (line: string[], key: Column) => said(line[at[key] ?? -1]), column = (key: Column) => body.map((line) => cell(line, key)), figures = (key: Column) => moneyIn(column(key), currency, sheet.exact)
  // Under its headings one of them explains each: a row of words, and no order.
  const explains = !!body[0] && /\s/.test(cell(body[0], 'id')), days = daysIn(column('on').map((one, n) => (explains && !n ? '' : one)), currency, today)
  const money = { price: figures('price'), sum: figures('sum'), shopOff: figures('shopOff'), siteOff: figures('siteOff'), fee: figures('fee'), service: figures('service'), paying: figures('paying'), ship: figures('ship') }
  const refused: Orders['refused'] = [], seen = new Set<string>(), sales = new Map<string, { sale: Sale; states: MarketState[]; words: Set<string>; odd?: string; heaps: Map<string, SaleLine> }>()
  for (const [n, line] of body.entries()) {
    if (line.every((one) => !said(one)) || (explains && !n)) continue
    const id = nameIn(line[at.id!]), place = row + n + 2, no = (why: Refusal, word?: string) => { refused.push({ row: place, name: id === 'broken' ? said(line[at.id!]) : id, why, ...(word ? { word } : {}) }) }
    if (!id) { no('number'); continue } if (id === 'broken') { no('broken'); continue }
    const on = days[n]; if (!on) { no('day'); continue }
    // Seen before: by the number of the piece where there is one, else by every cell.
    const mark = `${id}|${cell(line, 'item') || JSON.stringify(line.map(said))}`; if (seen.has(mark)) { no('twice'); continue } seen.add(mark)
    const count = at.count === undefined ? 1 : wholeIn(line[at.count]); if (!count) { no('count'); continue }
    const returned = Math.min(count, wholeIn(line[at.returned ?? -1]) ?? 0), state = stateOf(market, { state: cell(line, 'state'), more: cell(line, 'more'), back: cell(line, 'back'), kind: cell(line, 'kind'), returned })
    let one = sales.get(id); if (one && one.sale.on !== on) { no('days'); continue }
    if (!one) { one = { sale: { id, on, state: 'send', said: '', row: place, lines: [] }, states: [], words: new Set(), heaps: new Map() }; sales.set(id, one) }
    if (typeof state === 'string') one.states.push(state); else one.odd ??= state.word
    for (const word of [cell(line, 'state'), cell(line, 'back')]) if (word) one.words.add(word)
    const { sale } = one, code = cell(line, 'code'), carrier = cell(line, 'carrier'); if (code && !sale.code) sale.code = code.slice(0, 60); if (carrier && !sale.carrier) sale.carrier = carrier.slice(0, 80)
    const sum = money.sum[n], price = sum !== undefined ? Math.round(sum / count) : money.price[n], sku = (cell(line, 'sku') || cell(line, 'good')).slice(0, 120)
    const each: SaleLine = { sku, name: cell(line, 'name').slice(0, 300), sort: cell(line, 'sort').slice(0, 200), count, back: at.item !== undefined && state === 'back' ? count : returned, ...(price === undefined ? {} : { price }) }
    // One of them has a row for each piece: the same thing at the same price is one line.
    const heap = at.item === undefined ? `${n}` : JSON.stringify([each.sku, each.name, each.sort, each.price]), had = one.heaps.get(heap); if (had) { had.count += count; had.back += each.back } else { one.heaps.set(heap, each); sale.lines.push(each) }
    // What is said of the whole order stands on every row of it.
    const once = (key: keyof typeof money) => Math.abs(money[key][n] ?? 0), fees: MarketFees = { ...sale.fees }; for (const [key, from] of [['fixed', 'fee'], ['service', 'service'], ['paying', 'paying'], ['ship', 'ship']] as const) if (once(from)) fees[key] = Math.max(fees[key] ?? 0, once(from))
    if (Object.keys(fees).length) sale.fees = fees; if (once('shopOff')) sale.off = Math.max(sale.off ?? 0, once('shopOff')); if (once('siteOff')) sale.gave = Math.max(sale.gave ?? 0, once('siteOff'))
  }
  const good: Sale[] = []
  for (const { sale, states, words, odd } of sales.values()) { if (odd !== undefined) { refused.push({ row: sale.row, name: sale.id, why: 'word', word: odd.slice(0, 120) }); continue } if (sale.lines.some((one) => one.price === undefined)) { refused.push({ row: sale.row, name: sale.id, why: 'money' }); continue } good.push({ ...sale, state: furthest(states), said: [...words].join(' · ').slice(0, 200) }) }
  const on = good.map((one) => one.on).sort()
  return { market, sales: good, refused: refused.sort((a, z) => a.row - z.row), ...(on.length ? { from: on[0], until: on.at(-1) } : {}) }
}

export type Job = 'new' | 'on' | 'same' | 'older' | 'skip'
export interface Plan { sale: Sale; does: Job; had?: Order; /** It comes back now, and did not before. */ back: boolean; /** Lines that are none of our things. */ strange: SaleLine[] }
const keyOf = (market: string, id: string) => `${market}|${id}`
export function plan(here: Pick<World, 'all' | 'one'>, { market, sales }: Pick<Orders, 'market' | 'sales'>): Plan[] {
  const had = new Map(here.all('order').flatMap((one) => (one.market ? [[keyOf(one.market.at, one.market.id), one] as const] : []))), codes = byCode(here as World)
  return sales.map((sale): Plan => {
    const order = had.get(keyOf(market, sale.id)), was = order?.market, strange = sale.lines.filter((one) => !codes.has(plainCode(one.sku))), more = { sale, strange, ...(order ? { had: order } : {}) }
    // One that was called off before we ever had it is nothing to us.
    if (!was) return { ...more, does: sale.state === 'off' ? 'skip' : 'new', back: sale.state === 'back' }
    if (FAR[sale.state] < FAR[was.state]) return { ...more, does: 'older', back: false }
    return { ...more, does: sale.state === was.state && (!sale.code || sale.code === was.code) && same(sale.fees ?? was.fees, was.fees) ? 'same' : 'on', back: comes(order, sale.state) && was.state !== sale.state }
  })
}
/** It has left us and does not stay with them: returned, or called off on the way. */
const comes = (order: Order, state: MarketState) => state === 'back' || (state === 'off' && order.state === 'over')
const byCode = (here: World): Map<string, Good> => new Map(goodsOf(here).flatMap((good) => good.codes.map((code) => [code, good] as const)))
/** What the payout has to come to: what it is worth, less what they keep. What they gave the customer they pay back, so it is not in here. */
export const feesOf = (fees: MarketFees | undefined): number => Object.values(fees ?? {}).reduce((n, one) => n + (one ?? 0), 0)
export const payoutOf = (order: Order): number => worthOf(order) - feesOf(order.market?.fees)
export interface Money { what: 'goods' | 'shopOff' | 'gave' | 'given' | 'back' | keyof MarketFees; cents: number }
/** Its money, line by line; together they are the payout. Their own voucher is two lines that end each other. */
export function moneyOf(order: Order): Money[] {
  const { fees, gave = 0 } = order.market ?? {}, goods = order.lines.reduce((n, one) => n + one.count * one.price, 0)
  return ([{ what: 'goods', cents: goods }, { what: 'shopOff', cents: sumOf(order).all - goods }, { what: 'back', cents: worthOf(order) - sumOf(order).all }, { what: 'gave', cents: -gave }, { what: 'given', cents: gave }, ...Object.entries(fees ?? {}).map(([what, cents]) => ({ what: what as keyof MarketFees, cents: -(cents ?? 0) }))] satisfies Money[]).filter((one) => one.cents !== 0)
}

export function saveOrders(box: Box, orders: Orders, { file, mark }: { file: string; mark: string }): Report | undefined {
  if (wasRead(box, mark)) return undefined
  const today = dayKey(Date.now()), { currency } = box.one('house', 'house')!, codes = byCode(box), lines: ReportLine[] = orders.refused.map(({ row, name, why, word }) => ({ row, name: name || `${row}`, is: 'refused', why: word ? `word:${word}` : why }))
  let report: Report | undefined
  box.quietly(() => {
    for (const { sale, does, had, back } of plan(box, orders)) {
      const line = { row: sale.row, name: sale.id, ...(had ? { order: had.id } : {}) }
      if (does === 'skip' || does === 'same' || does === 'older') { lines.push({ ...line, is: 'known', why: does }); continue }
      const market = { ...had?.market, at: orders.market, id: sale.id, state: sale.state, said: sale.said, bought: sale.on, ...(sale.fees ? { fees: sale.fees } : {}), ...(sale.gave ? { gave: sale.gave } : {}), ...(sale.code ? { code: sale.code } : {}), ...(sale.carrier ? { carrier: sale.carrier } : {}) }
      const order = had ?? box.put('order', newOrder(box, { who: MARKET_NAMES[orders.market], from: 'market', taxIn: true, currency, at: dayAt(sale.on) + 43_200_000, ...(sale.off ? { off: { cents: sale.off } } : {}), market,
        lines: sale.lines.map((one) => { const good = codes.get(plainCode(one.sku)); return newLine({ words: good?.name ?? ([one.name, one.sort].filter(Boolean).join(', ') || one.sku), count: one.count, price: one.price!, ...(good ? { stock: good.id } : {}) }, good?.tax ?? '0') }) }))
      if (had) box.patch('order', had.id, { market })
      const stop = follow(box, order.id, sale.state)
      if (stop) { lines.push({ ...line, order: order.id, is: 'refused', why: stop }); continue }
      if (back) comesBack(box, box.one('order', order.id)!, sale, today)
      lines.push({ ...line, order: order.id, is: had ? 'moved' : 'right', cents: worthOf(box.one('order', order.id)!) })
    }
    report = box.put('report', { id: newId(), of: 'orders', from: orders.market, file, mark, on: today, currency, lines, by: box.me, at: Date.now() })
  })
  return report
}
/** Our order goes along, step by step. */
function follow(box: Box, id: string, state: MarketState) {
  const order = box.one('order', id)!
  if (state === 'off') return order.state === 'draft' || order.state === 'confirmed' || order.state === 'ready' ? bring(box, id, 'cancelled') : undefined
  for (const to of state === 'wait' ? [] : state === 'send' ? ['confirmed' as const] : ['confirmed' as const, 'ready' as const, 'over' as const]) { const now = box.one('order', id)!.state; if (now === 'over' || now === to || (now === 'ready' && to === 'confirmed')) continue; const stop = bring(box, id, to); if (stop) return stop }
}
/** One job for the store: what comes back, and by whom. */
function comesBack(box: Box, order: Order, sale: Sale, on: string): Parcel {
  const at = Date.now(), step = (to: 'made' | 'taken' | 'back', day: string) => ({ id: newId(), to, on: day, from: 'file' as const, by: box.me, at }), some = sale.lines.some((one) => one.back && one.back < one.count) || (sale.lines.some((one) => one.back) && sale.lines.some((one) => !one.back))
  const part: OrderBack['lines'] = order.lines.flatMap((line, n) => { const count = sale.lines[n]?.back ?? 0; return count ? [{ line: line.id, count }] : [] }), code = sale.code && !box.all('parcel').some((one) => one.code === sale.code) ? { code: sale.code } : {}
  return box.put('parcel', { id: newId(), order: order.id, number: numberOf(order, box.all('parcel').filter((one) => one.order === order.id)), carrier: sale.carrier ?? order.who, state: 'back', steps: [step('made', sale.on <= on ? sale.on : on), step('taken', on), step('back', on)], to: { name: order.who }, cod: 0, currency: order.currency, ...code, ...(some && part.length ? { part } : {}), by: box.me, at })
}
