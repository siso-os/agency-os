// origin: siso build. What the suppliers of the made-up company have and what they ask: five lists, one that is read each morning, one that cannot be read since
// Tuesday, one that is old, and one with prices only. Some codes are matched, some wait, and one was matched and has changed since. Nobody in it exists.
import { ean13Check, minorDigits } from '@siso-blocks/bos'
import type { Held, Pair, Supply, SupplyChange, SupplyLine } from './base/model.ts'
import { dayStart } from './base/words.ts'
import { pairId } from './supply/pairs.ts'
import { dayKey } from './fields/values.ts'

/** The code on the thing in our shop, by its place there (`sample-till.ts`). */
const bars = (n: number) => { const digits = `952000000${String(n).padStart(3, '0')}`; return `${digits}${ean13Check(digits)}` }
/** Their code, its name, how many they have ("?" they do not say, or a word), the price to us, the price in a shop, and the place of our thing whose bars stand there. */
type Said = [code: string, name: string, left: string, price?: number, sell?: number, at?: number, more?: Partial<SupplyLine>]
const LISTS: { of: string; name: string; way: Supply['way']; days?: number; read: number; wrong?: [string, number]; prices?: true; lines: Said[]; is?: [code: string, row: string, how: 'barcode' | 'name' | 'hand'][]; not?: [code: string, row: string][]; news?: [code: string, what: SupplyChange['what'], ago: number, was?: number, now?: number][] }[] = [
  { of: 'drinks', name: 'Stock list', way: 'link', read: 0, lines: [
    ['NQ-101', 'Still water 500 ml', '480', .58, 1.8, 10], ['NQ-102', 'Sparkling water 500 ml', '312', .62, 1.8], ['NQ-110', 'Lemonade, cloudy 330 ml', '96', 1.35, 3.2, 7], ['NQ-111', 'Ginger beer 330 ml', '0', 1.3, 3], ['NQ-120', 'Apple juice 330 ml', '144', 1.05, 2.9, 9], ['NQ-121', 'Pear juice 330 ml', '72', 1.2, 2.9], ['NQ-130', 'Iced tea, peach 500 ml', '60', 1.1, 2.6], ['NQ-140', 'Hot chocolate flakes 1 kg', '18', 9.4], ['NQ-150', 'Paper cups 250 ml, pack of 50', '35', 2.9], ['NQ-151', 'Lids for cups 250 ml, pack of 50', '35', 1.6],
  ], is: [['NQ-101', 'shop-water', 'barcode'], ['NQ-120', 'shop-apple', 'barcode']], news: [['NQ-101', 'left', 0, 516, 480], ['NQ-111', 'out', 0, 24, 0], ['NQ-120', 'price', 0, 1.15, 1.05], ['NQ-130', 'new', 1, undefined, 60], ['NQ-110', 'back', 2, 0, 96], ['NQ-102', 'left', 2, 340, 312], ['NQ-150', 'price', 4, 2.75, 2.9]] },
  { of: 'farm', name: 'What we have this week', way: 'file', days: 7, read: -2, lines: [
    ['A-1', 'Apple juice, cloudy 330 ml', '40', 1.24, 3.1, 9], ['A-2', 'Apple juice 1 L', '22', 2.6, 5.5], ['L-1', 'Lemonade 330 ml', '30', 1.28, 3.2, 7], ['Q-1', 'Quiche, leek, one slice', '24', 2.55, 5.5, 19], ['Q-2', 'Quiche, whole 28 cm', '6', 17.5], ['E-12', 'Eggs, free range, box of 12', 'in stock', 2.9, 4.2], ['W-1', 'Water still 500 ml', '0', .7, 1.8, 10], ['H-1', 'Honey 340 g', '15', 4.6, 7.9], ['G-1', 'Granola 750 g', '12', 5.6, 9.5],
  ], is: [['A-1', 'shop-apple', 'barcode'], ['W-1', 'shop-water', 'barcode'], ['G-1', 'shop-granola', 'name']], news: [['W-1', 'out', 2, 12, 0], ['Q-1', 'price', 2, 2.7, 2.55], ['H-1', 'new', 9, undefined, 15]] },
  { of: 'oats', name: 'Trade list', way: 'link', read: 0, lines: [
    ['FO-500', 'Granola 500 g', '64', 4.25, 7.5, 21], ['FO-750', 'Granola 750 g', '20', 5.9, 9.9], ['FO-CK', 'Oat cookies, 24 loose', '16', 17.5], ['FO-01', 'Oat cookie', '240', .74, 2.2, 14], ['FO-20', 'Rolled oats 1 kg', '88', 1.9, 3.4], ['FO-21', 'Muesli, no sugar 500 g', '31', 3.6, 6.2],
  ], is: [['FO-500', 'shop-granola', 'barcode']], news: [['FO-500', 'price', 0, 4.1, 4.25], ['FO-20', 'left', 1, 96, 88]] },
  { of: 'paper', name: 'Price list, spring', way: 'file', days: 14, read: -20, prices: true, lines: [
    ['LP-A4', 'Printer paper A4 80 g, 500 sheets', '', 4.35, 6.9], ['LP-A3', 'Printer paper A3 80 g, 500 sheets', '', 8.6, 13.5], ['LP-LT', 'Label tape 12 mm', '', 6.4, 9.9], ['LP-RC', 'Till rolls 80 mm, box of 20', '', 11.2], ['LP-EN', 'Envelopes C5, box of 500', '', 14.8],
  ], is: [['LP-A4', 'paper', 'hand'], ['LP-LT', 'tape', 'hand']], news: [['LP-A4', 'price', 20, 4.2, 4.35], ['LP-LT', 'price', 20, 6.75, 6.4]] },
  { of: 'bakes', name: 'Order sheet', way: 'link', read: -3, wrong: ['gone', 3], lines: [
    ['11', 'Sourdough loaf', '30', 2.45, 4.8, 13], ['12', 'Croissant', '80', 1.02, 2.6, 11], ['14', 'Cinnamon bun', '45', 1.2, 3.1, 12], ['17', 'Rye loaf', '12', 2.7, 5.2], ['20', 'Banana loaf', '8', 6.4], ['23', 'Oat cookies', '36', .81, 2.3], ['25', 'Cheese toasties', '18', 2.9, 7],
  ], is: [['11', 'shop-sour', 'barcode'], ['12', 'shop-croissant', 'barcode']], news: [['12', 'price', 3, 1.05, 1.02], ['20', 'new', 3, undefined, 8]] },
]
export function asked(currency: string): Pick<Held, 'supply' | 'pair'> {
  const small = minorDigits(currency) === 0, cents = (n: number) => (small ? Math.round(n * 10) * 1000 : Math.round(n * 100)), by = 'marcus', start = dayStart(Date.now()), at = (n: number, minutes = 312) => { const day = new Date(start); day.setDate(day.getDate() + n); return Math.min(day.getTime() + minutes * 60_000, Date.now() - 120_000) }, pair: Pair[] = []
  const supply = LISTS.map(({ of, name, way, days, read, wrong, prices, lines, is = [], news = [] }, n): Supply => {
    const seller = `seller-${of}`, id = `supply-${of}`, file = way === 'file' ? `${name.toLowerCase().replace(/[^a-z]+/g, '-')}.xlsx` : undefined, when = at(read, way === 'file' ? 570 : 312)
    for (const [code, row, how] of is) pair.push({ id: pairId(seller, code), seller, code, steps: [{ id: `${seller}.${code}`, to: 'held', row, how, score: how === 'name' ? 91 : 100, by, at: at(-20 + n, 640) }], by, at: at(-20 + n, 640) })
    const said = lines.map(([code, words, left, price, sell, place, more]): SupplyLine => ({ code, name: words, ...(place ? { bars: bars(place) } : {}), ...(/^\d+$/.test(left) ? { left: Number(left) } : left ? { has: true, said: left } : {}), ...(price === undefined ? {} : { price: cents(price) }), ...(sell === undefined ? {} : { sell: cents(sell) }), ...more })), named = new Map(lines.map((one) => [one[0], one[1]]))
    const changes = [...news].reverse().map(([code, what, ago, was, now], n): SupplyChange => { const say = (one: number | undefined) => (one === undefined ? undefined : what === 'price' ? cents(one) : one); return { id: `${id}.${n}`, at: at(-ago, way === 'file' ? 570 : 312), code, name: named.get(code)!, what, ...(was === undefined ? {} : { was: say(was)! }), ...(now === undefined ? {} : { now: say(now)! }) } })
    const good = [7, 3, 0].map((back) => ({ id: `${id}.r${back}`, at: at(read - back, way === 'file' ? 570 : 312), by: way === 'file' ? by : 'server', many: lines.length - Number(back > 3), ...(file ? { file } : {}) })), bad = wrong ? Array.from({ length: wrong[1] }, (_, n) => ({ id: `${id}.w${n}`, at: at(read + 1 + n), by: 'server', many: 0, wrong: wrong[0] })) : []
    return { id, name, seller, way, ...(way === 'link' ? { url: `https://lists.example/${of}/stock.csv` } : {}), currency, ...(prices ? { prices } : {}), ...(days ? { days } : {}), lines: said, read: when, reads: [...good, ...bad], changes, by, at: at(-30) }
  })
  // One line has a day on it when more of it comes.
  const later = supply[0]!.lines.find((one) => one.code === 'NQ-111')!; later.due = dayKey(at(4))
  return { supply, pair }
}
