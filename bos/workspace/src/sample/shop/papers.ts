// origin: siso build. The papers the made-up shop's suppliers sent this week: one that only wants a press, one with things nobody has matched, one that
// does not add up, one that came twice, a packing list, and a photo nobody has read.
import { minorDigits } from '@siso-blocks/bos'
import type { Buy, Invoice, InvoiceLine, Pair, Supply } from '../../base/model.ts'
import { MAKERS } from './people.ts'
import { dayOf, midnight } from './year.ts'

const HOUR = 3_600_000
export function papersOf({ now, supply, pair, buy, currency }: { now: number; supply: readonly Supply[]; pair: readonly Pair[]; buy: readonly Buy[]; currency: string }): Invoice[] {
  const known = new Set(pair.map((one) => `${one.seller} ${one.code}`)), small = minorDigits(currency) ? 1 : 1000
  const lines = (list: Supply, ours: boolean, from: number, many: number): InvoiceLine[] => list.lines.filter((one) => one.price && known.has(`${list.seller} ${one.code}`) === ours).slice(from, from + many).map((one, n) => { const count = 2 + ((n * 3 + from) % 9); return { id: String(n + 1), code: one.code, name: one.name, count, sum: count * one.price! } })
  const made = (id: string, list: Supply, some: InvoiceLine[], days: number, more: { number: string; day?: string; apart?: number; file?: string }): Invoice => {
    const numbered = some.map((one, n) => ({ ...one, id: String(n + 1) })), net = numbered.reduce((n, one) => n + (one.sum ?? 0), 0), vat = Math.round(net / 10 / small) * small
    return { id: `paper-${id}`, name: more.file ?? `${more.number.toLowerCase()}.xml`, by: 'petra', at: midnight(now, days) + 9 * HOUR, read: { kind: 'bill', who: MAKERS.find((one) => one.id === list.seller)!.name, number: more.number, day: more.day ?? dayOf(midnight(now, days - 1)), currency, lines: numbered, vat, all: net + vat + (more.apart ?? 0), priced: true } }
  }
  const [a, b, c, d] = supply; if (!a || !b || !c || !d) return []
  const mark = (list: Supply) => MAKERS.find((one) => one.id === list.seller)!.mark, had = [...buy].reverse().find((one) => one.state === 'in' && one.bill && supply.some((list) => list.seller === one.from)), its = supply.find((list) => list.seller === had?.from), box = lines(d, true, 0, 5).map(({ sum: _sum, ...one }) => one)
  return [
    made('ready', a, lines(a, true, 0, 4), 0, { number: `${mark(a)}-4471` }), made('match', b, [...lines(b, true, 0, 3), ...lines(b, false, 0, 2)], -1, { number: `${mark(b)}-0932` }), made('apart', c, lines(c, true, 2, 3), -2, { number: `${mark(c)}-2208`, apart: minorDigits(currency) ? -900 : -90_000 }),
    ...(had && its ? [made('twice', its, lines(its, true, 1, 2), -2, { number: had.bill!, day: had.day })] : []),
    { id: 'paper-list', name: 'packing-list.csv', by: 'kofi', at: midnight(now, -3) + 8 * HOUR, read: { kind: 'list', who: MAKERS.find((one) => one.id === d.seller)!.name, number: '', day: dayOf(midnight(now, -3)), currency, lines: box } },
    { id: 'paper-photo', name: 'IMG_2041.jpg', wrong: 'unread', by: 'kofi', at: midnight(now, -4) + 15 * HOUR },
  ]
}
