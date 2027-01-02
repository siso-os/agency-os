// origin: siso build. The counter for agents: what a till sold and took in a day, and what its drawer should hold. Read only: selling is done by
// whoever stands there, and what an agent sells goes through `order`.
import type { Box } from '../base/box.ts'
import { nameOf } from '../base/links.ts'
import type { Drawer, PayWay } from '../base/model.ts'
import { major } from '../base/money-say.ts'
import { dayOf, differs } from '../till/drawer.ts'
import { dayKey } from '../fields/values.ts'

const WAY: Record<PayWay, string> = { cash: 'cash', card: 'card', transfer: 'bank transfer', other: 'another way' }, LAST = 14
const clock = (at: number) => { const one = new Date(at); return `${dayKey(at)} ${String(one.getHours()).padStart(2, '0')}:${String(one.getMinutes()).padStart(2, '0')}` }
function drawerLine(box: Box, one: Drawer): string {
  const day = dayOf(box, one), sum = (n: number) => major(n, one.currency)
  return `${one.till}, ${one.closed ? `closed ${clock(one.closed.at)}` : `open since ${clock(one.at)}`}: ${day.sales.length} sales, ${sum(day.sold)} ${one.currency}${day.back ? `, ${sum(day.back)} given back` : ''}${one.closed ? `, ${endWords(one)}` : `, ${sum(day.expected)} cash should be in it`} (drawer/${one.id})`
}
const endWords = ({ closed, currency }: Drawer) => { const { how, by } = differs(closed!); return how === 'none' ? 'the cash was right' : `${major(by, currency)} ${how === 'over' ? 'too much' : 'missing'}` }
export const tillToday = (box: Box): string => box.all('drawer').filter((one) => !one.closed).map((one) => `Till: ${drawerLine(box, one)}`).join('\n')
export const lastDays = (box: Box): string => [...box.all('drawer')].sort((a, z) => z.at - a.at).slice(0, LAST).map((one) => drawerLine(box, one)).join('\n') || 'No till was opened yet.'
export function wholeDrawer(box: Box, one: Drawer): string {
  const day = dayOf(box, one), sum = (n: number) => major(n, one.currency), who = (id: string) => nameOf(box)('person', id), things = new Map<string, { n: number; all: number }>()
  for (const sale of day.sales) for (const line of sale.lines) { const had = things.get(line.words) ?? { n: 0, all: 0 }; things.set(line.words, { n: had.n + line.count, all: had.all + line.count * line.price }) }
  return [
    `# ${drawerLine(box, one)}`,
    `Opened by ${who(one.by)} with ${sum(one.float)}`,
    ...day.ways.map((way) => `${WAY[way.way]}: ${sum(way.in)} in ${way.many} payments${way.back ? `, ${sum(way.back)} given back` : ''}`),
    `Tax in what was sold: ${sum(day.tax)}`,
    ...one.moves.map((move) => `${clock(move.at)} ${move.dir === 'in' ? 'put in' : 'taken out'} ${sum(move.amount)} by ${who(move.by)}: ${move.why}`),
    one.closed ? `Closed by ${who(one.closed.by)}: ${sum(one.closed.count)} counted, ${sum(one.closed.expected)} expected, ${endWords(one)}${one.closed.why ? `: ${one.closed.why}` : ''}` : '',
    things.size ? `Sold most, before reductions: ${[...things].sort(([, a], [, z]) => z.all - a.all).slice(0, 12).map(([name, { n, all }]) => `${name} ${Math.round(n * 1000) / 1000} (${sum(Math.round(all))})`).join(', ')}` : '',
    ...day.sales.slice(-40).map((sale) => `${clock(sale.at)} ${sale.number}${sale.who ? ` ${sale.who}` : ''} (order/${sale.id})`),
    day.sales.length > 40 ? `and ${day.sales.length - 40} before those` : '',
  ].filter(Boolean).join('\n')
}
