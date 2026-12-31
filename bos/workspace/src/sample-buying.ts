// origin: siso build. What the made-up company bought: ten suppliers, and purchases in every state there is. Nobody in it exists.
import { minorDigits } from '@siso-blocks/bos'
import { newId, type Bill, type Buy, type BuyLine, type Held, type Lang, type Row, type Table } from './base/model.ts'
import { dayStart } from './base/words.ts'
import { dayKey } from './fields/values.ts'

const SELLERS: [id: string, name: string, days: number, email: string][] = [
  ['roast', 'Tidewater Roasters', 14, 'orders@tidewater.example'], ['bakes', 'Old Mill Bakery', 7, 'hello@oldmill.example'], ['farm', 'Marsh Lane Farm', 7, 'eggs@marshlane.example'], ['pots', 'Kiln & Clay', 30, 'studio@kilnclay.example'], ['bags', 'Threadneedle Print', 30, 'print@threadneedle.example'],
  ['drinks', 'North Quay Drinks', 14, 'desk@northquay.example'], ['paper', 'Ledger Paper Co', 30, 'sales@ledgerpaper.example'], ['parts', 'Beacon Instruments', 30, 'trade@beacon.example'], ['oats', 'Fenwick Oats', 14, 'fenwick@oats.example'], ['card', 'Pocket Card Works', 14, 'cards@pocket.example'],
]
/** What it is, its row, and what one costs. */
const THINGS: Record<string, [row: string, words: string, price: number]> = {
  coffee: ['coffee', 'Coffee beans', 11.85], sensor: ['sensor', 'Site sensor', 179.5], paper: ['paper', 'Printer paper', 4.2], tape: ['tape', 'Label tape', 6.75], beans: ['shop-beans', 'House beans, loose', 18.4], granola: ['shop-granola', 'Granola, 500 g', 4.1], mug: ['shop-mug', 'Harbour mug', 5.6], tote: ['shop-tote', 'Cotton bag', 3.35], water: ['shop-water', 'Water, still', 0.62], lemon: ['shop-lemonade', 'Lemonade', 1.3], apple: ['shop-apple', 'Apple juice', 1.15],
  sour: ['shop-sour', 'Sourdough loaf', 2.45], croissant: ['shop-croissant', 'Croissant', 1.05], cookie: ['shop-cookie', 'Oat cookie', 0.8], quiche: ['shop-quiche', 'Quiche, one slice', 2.7],
}
type Said = [from: string, lines: string, days: number, state: 'draft' | 'in' | 'off', more?: { paid?: 'all' | number; ask?: 'asked' | 'agreed' | 'paid'; bill?: string; off?: number; extra?: number; note?: string; order?: string; why?: string }]
/** Oldest first. "*24" how many, "?" nobody has said yet what it costs. */
const BOUGHT: Said[] = [
  ['paper', 'paper*24 tape*6', -74, 'in', { ask: 'paid', bill: 'LP-1180' }], ['pots', 'mug*36', -66, 'in', { ask: 'paid', bill: '2207' }], ['roast', 'coffee*12 beans*10', -61, 'in', { paid: 'all' }], ['bakes', 'sour*30 croissant*60', -55, 'in', { paid: 'all' }], ['drinks', 'water*96 apple*48', -49, 'in', { ask: 'paid', bill: 'NQ 30418' }],
  ['bags', 'tote*50', -44, 'in', { bill: 'T-0915', extra: 12 }], ['parts', 'sensor*2', -41, 'in', { ask: 'paid', bill: 'BI-7731' }], ['farm', 'quiche*24', -38, 'off', { why: 'The van broke down, so it never came.' }], ['oats', 'granola*40 cookie*80', -36, 'in', { paid: 'all' }], ['paper', 'tape*12', -34, 'in', { bill: 'LP-1204' }],
  ['bakes', 'sour*30 croissant*48 cookie*40', -29, 'in', { paid: 'all' }], ['drinks', 'water*120', -26, 'in', { paid: 30, bill: 'NQ 30502' }], ['roast', 'coffee*12', -24, 'in', { ask: 'agreed', bill: '88412' }], ['pots', 'mug*24', -21, 'in', { bill: '2251', off: 10 }], ['farm', 'quiche*36', -17, 'in', { paid: 'all' }],
  ['oats', 'granola*24', -15, 'in', { ask: 'asked', bill: 'F-640' }], ['bakes', 'sour*24 croissant*60', -11, 'in', { bill: 'OM-512' }], ['parts', 'sensor*2', -9, 'in', { bill: 'BI-7790', extra: 14.5 }], ['drinks', 'apple*96 water*96', -8, 'in', { paid: 60, bill: 'NQ 30577' }], ['paper', 'paper*30', -6, 'in', { bill: 'LP-1239' }],
  ['roast', 'coffee*12 beans*8', -4, 'in', { bill: '88497', paid: 100, off: 8, extra: 12.5 }], ['farm', 'quiche*24', -3, 'in', { bill: 'ML 77' }], ['bakes', 'sour*30 croissant*48', -2, 'in', { bill: 'OM-530' }], ['parts', 'sensor*3', -5, 'draft', { order: 'sale' }], ['bags', 'tote*40', -2, 'draft', { order: 'sale' }],
  ['pots', 'mug*30?', -1, 'draft', { note: 'Two boxes. The second one is a bit wet.' }], ['drinks', 'water*96? apple*48? lemon*48?', 0, 'draft', { note: 'One crate of water is missing. The driver brings it on Monday.' }], ['oats', 'granola*30 cookie*60', 0, 'draft'],
]
const say = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)
export function bought(currency: string, held: Pick<Held, 'table' | 'row' | 'order'>, lang: Lang = 'en'): Pick<Held, 'table' | 'row' | 'bill' | 'buy'> {
  const small = minorDigits(currency) === 0, cents = (n: number) => (small ? Math.round(n * 10) * 1000 : Math.round(n * 100)), by = 'marcus', start = dayStart(Date.now()), day = (n: number, hour = 9) => { const at = new Date(start); at.setDate(at.getDate() + n); return Math.min(at.getTime() + hour * 3_600_000, Date.now() - 120_000) }, on = (n: number) => { const at = new Date(start); at.setDate(at.getDate() + n); return dayKey(at.getTime() + 43_200_000) }
  const table: Table = { id: 'sellers', name: say(lang, 'Suppliers', 'Nhà cung cấp'), one: say(lang, 'Supplier', 'Nhà cung cấp'), icon: 'Truck:info', order: 8, by, at: day(-90), fields: [{ id: 'name', name: say(lang, 'Supplier', 'Nhà cung cấp'), type: 'text' }, { id: 'email', name: 'Email', type: 'email' }, { id: 'days', name: say(lang, 'Days', 'Số ngày'), type: 'number' }], views: [{ id: 'all', name: say(lang, 'Everybody', 'Tất cả'), kind: 'grid', tests: [], sort: [], hidden: [] }] }
  const row: Row[] = SELLERS.map(([id, name, days, email], n) => ({ id: `seller-${id}`, table: 'sellers', order: n + 1, by, at: table.at, made: table.at, values: { name, email, days } })), bill: Bill[] = [], waits = held.order?.filter((one) => one.state === 'confirmed').map((one) => one.id) ?? []
  const buy = BOUGHT.map(([from, said, days, state, more = {}], n): Buy => {
    const [, who, term] = SELLERS.find((one) => one[0] === from)!, id = `buy-${n + 1}`, number = `P${String(n + 1).padStart(6, '0')}`, at = day(days, 10), step = (to: Buy['state'], when: number, why?: string) => ({ to, by, at: when, ...(why ? { why } : {}) }), due = on(days + term)
    const lines = said.split(' ').map((one, at): BuyLine => { const [, name, many, open] = /^(\w+)\*(\d+)(\??)$/.exec(one)!, [stock, words, price] = THINGS[name!]!; return { id: `${id}-${at}`, stock, words, count: Number(many), ...(open ? {} : { price: cents(price) }) } })
    // The two last deliveries that lie on the shelf by batch are the batches of the storeroom.
    if (number === 'P000021') lines[0]!.batch = 'sb-k131'
    if (number === 'P000018') lines[0]!.batch = 'sb-b'
    const all = lines.reduce((n, one) => n + one.count * (one.price ?? 0), 0) - cents(more.off ?? 0) + cents(more.extra ?? 0), paid = more.paid === 'all' ? all : more.paid ? cents(more.paid) : 0
    if (more.ask) bill.push({ id: `pay-${n + 1}`, way: 'out', number: more.bill ?? number, who, row: `seller-${from}`, lines: [{ id: newId(), words: `${number} · ${more.bill}`, count: 1, price: all, buy: id }], tax: '0', currency, sent: on(days + 2), due, state: more.ask === 'paid' ? 'paid' : 'sent', ...(more.ask === 'paid' ? { paid: due } : {}), ...(more.ask === 'asked' ? {} : { yes: { by: 'ines', at: day(days + 3) } }), by, at: day(days + 2, 11) })
    return { id, number, from: `seller-${from}`, who, state, day: on(days), due, ...(more.bill ? { bill: more.bill } : {}), ...(more.note ? { note: more.note } : {}), currency, lines, ...(more.off ? { off: cents(more.off) } : {}), ...(more.extra ? { extra: cents(more.extra) } : {}), ...(paid ? { paid: { cents: paid, way: 'transfer' as const } } : {}), ...(more.order && waits.length ? { order: waits[n % waits.length] } : {}), steps: [step('draft', at), ...(state === 'draft' ? [] : [step(state, at + 1_800_000, more.why)])], by, at }
  })
  // The storeroom says who a thing is usually bought from.
  const usual: Record<string, string> = { coffee: 'seller-roast', sensor: 'seller-parts', paper: 'seller-paper', tape: 'seller-paper' }
  return { table: [...(held.table ?? []).map((one) => (one.id === 'storeroom' ? { ...one, fields: [...one.fields, { id: 'from', name: say(lang, 'From', 'Nhà cung cấp'), type: 'link' as const, to: 'sellers' }], stock: { ...one.stock!, from: 'from' } } : one)), table], row: [...(held.row ?? []).map((one) => (usual[one.id] && one.table === 'storeroom' ? { ...one, values: { ...one.values, from: [usual[one.id]!] } } : one)), ...row], bill, buy }
}
