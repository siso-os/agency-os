// origin: a partner's buying, taken over as code and set on the box. What suppliers still owe us: every purchase that was ordered and is not here yet, by
// supplier, with what came of it already, what did not, and what is late. Reads only.
import type { Box } from '../base/box.ts'
import type { Buy, BuyLine } from '../base/model.ts'
import { isWhole } from '../stock/boxes.ts'
import { leadsOf, usualIn, type Lead } from '../stock/plan.ts'
import { dayOn, daysFrom } from '../stock/shelf.ts'
import { stockOf, tidy } from '../stock/stock.ts'
import { dayKey } from '../fields/values.ts'
import { isAwaited } from './awaited.ts'
import { share, sumOf } from './sums.ts'

export { isAwaited } from './awaited.ts'
/** Their purchase that asks for exactly these goods, as many of each, and is still awaited. Bought for two orders, the same goods are two purchases. */
export function sameOpen(buys: readonly Buy[], buy: Buy): Buy | undefined {
  const said = (one: Buy) => {
    const all = new Map<string, number>()
    for (const line of one.lines) {
      const key = JSON.stringify([line.stock, line.supplierCode, line.colour?.normalize('NFC').trim().toLowerCase()])
      all.set(key, tidy((all.get(key) ?? 0) + line.count))
    }
    return JSON.stringify([...all].sort())
  }
  const mine = said(buy)
  return buys.find((one) => one.id !== buy.id && isAwaited(one) && !!one.placed && (one.from ?? one.who) === (buy.from ?? buy.who) && one.order === buy.order && said(one) === mine)
}
/** A purchase that came in parts: what is here now, and what is left of it. An amount off a line goes with the pieces, to the cent. More than was asked for is simply here. */
export function partsOf(buy: Pick<Buy, 'lines'>, came: ReadonlyMap<string, number>): { here: BuyLine[]; rest: BuyLine[] } {
  const here: BuyLine[] = [], rest: BuyLine[] = []
  for (const line of buy.lines) {
    const n = Math.max(0, came.get(line.id) ?? line.count), left = tidy(Math.max(0, line.count - n)); if (n === line.count) { here.push(line); continue }
    // Not in whole boxes any more, it is counted by the piece: the price is kept for one piece anyway.
    const some = (count: number, off: number | undefined): BuyLine => { const { off: _off, by, ...one } = line, next = { ...one, count, ...(off ? { off } : {}) }; return by && isWhole({ count, by }) ? { ...next, by } : next }
    const [mine, theirs] = line.off ? (left ? share(line.off, [n, left])! : [line.off, 0]) : []
    if (n) here.push(some(n, mine))
    if (left) { const { codes: _codes, ...one } = some(left, theirs); rest.push(one) }
  }
  return { here, rest }
}

export interface OpenLine { line: BuyLine; /** How many were asked for in the beginning, and how many of them are here. */ asked: number; came: number }
/** `by`: they said the day, or it is what they usually take, or nobody knows and it is what the house says for everybody. `late`: so many days past it; of a mere guess nothing is late. */
export interface OpenBuy { buy: Buy; lines: OpenLine[]; since: string; due: { day: string; by: Lead['by'] }; late: number }
export interface Owing { key: string; from?: string; who: string; buys: OpenBuy[]; /** Pieces that are not here. */ left: number; late: number; /** What they come to, or nothing where a price is missing or it is in another money. */ worth?: number }
/** How it stands with every supplier who owes us goods: whoever is latest first. */
export function owingIn(box: Pick<Box, 'all' | 'one'>, today = dayKey(Date.now())): Owing[] {
  const buys = box.all('buy'), byId = new Map(buys.map((one) => [one.id, one])), leads = leadsOf(buys), home = box.one('house', 'house')!.currency, set = new Map(box.all('table').flatMap((table) => Object.entries(stockOf(table)?.comes ?? {}))), heaps = new Map<string, OpenBuy[]>()
  const usual = Math.max(...box.all('table').flatMap((table) => { const stock = stockOf(table); return stock ? [usualIn(stock)] : [] }), 0) || usualIn(undefined)
  const before = (buy: Buy) => { const chain: Buy[] = []; for (let one = byId.get(buy.rest ?? ''); one && !chain.includes(one); one = byId.get(one.rest ?? '')) chain.push(one); return chain }
  for (const buy of buys) {
    if (!isAwaited(buy)) continue
    const chain = before(buy), first = chain.at(-1) ?? buy, since = dayKey(buy.placed?.at ?? first.at), said = set.get(buy.from ?? ''), lead: Lead = said && said > 0 ? { days: said, by: 'said' } : leads.get(buy.from ?? '') ?? { days: usual, by: 'usual' }
    const due = buy.placed?.for ? { day: buy.placed.for, by: 'said' as const } : { day: dayOn(since, lead.days), by: lead.by }
    const lines = buy.lines.map((line): OpenLine => { const came = tidy(chain.reduce((n, one) => n + (one.state === 'in' ? one.lines.find((each) => each.id === line.id)?.count ?? 0 : 0), 0)); return { line, came, asked: tidy(came + line.count) } })
    const key = buy.from ?? `?${buy.who}`; heaps.set(key, [...(heaps.get(key) ?? []), { buy, lines, since, due, late: due.by === 'usual' ? 0 : Math.max(0, daysFrom(due.day, today)) }])
  }
  const worthOf = (one: Buy) => (one.currency === home && one.lines.every((line) => line.price !== undefined) ? sumOf(one).all : undefined)
  return [...heaps].map(([key, some]): Owing => {
    const all = some.sort((a, z) => z.late - a.late || a.due.day.localeCompare(z.due.day) || a.buy.at - z.buy.at), worth = all.map((one) => worthOf(one.buy)), { from, who } = all[0]!.buy
    return { key, ...(from ? { from } : {}), who, buys: all, left: tidy(all.reduce((n, one) => n + one.buy.lines.reduce((m, line) => m + line.count, 0), 0)), late: all.filter((one) => one.late).length, ...(worth.some((one) => one === undefined) ? {} : { worth: worth.reduce<number>((n, one) => n + one!, 0) }) }
  }).sort((a, z) => (z.buys[0]!.late - a.buys[0]!.late) || a.buys[0]!.due.day.localeCompare(z.buys[0]!.due.day) || a.who.localeCompare(z.who))
}
/** So many days after goods of theirs came, the same goods written down again are likely the same delivery. */
const JUST = 3
/** The purchase that already brought some of these goods from them. It is said, and stops nobody. */
export function broughtBy(buys: readonly Buy[], buy: Buy): Buy | undefined {
  const mine = new Set(buy.lines.map((one) => one.stock)), who = buy.from ?? buy.who
  return who && !buy.rest && !buy.placed ? buys.find((one) => one.id !== buy.id && one.state === 'in' && (one.from ?? one.who) === who && Math.abs(daysFrom(one.day, buy.day)) <= JUST && one.lines.some((line) => mine.has(line.stock))) : undefined
}
