// origin: siso build. A made-up business of any size in the file of `format.ts`, for tests and for measuring. The same seed gives the same business. Every
// name is put together from invented parts, phone numbers start with 0000 and addresses end in .example, so nobody real is ever in it.
import { Owed, writer, type Head, type Line, type SoldLine, type Tail } from './format.ts'

export interface Size { products: number; customers: number; orders: number; suppliers?: number; staff?: number; /** So many of a hundred products lie on the shelf. */ stocked?: number; /** The last day of its business, "2026-12-27". */ until?: string; days?: number; seed?: number; source?: string }
const DAY = 86_400_000
/** mulberry32: small, quick and the same everywhere. */
const dice = (seed: number) => { let a = seed >>> 0; const next = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296 }; return { next, to: (n: number) => Math.floor(next() * n), of: <T,>(some: readonly T[]): T => some[Math.floor(next() * some.length)]! } }
const FAMILY = ['Kavo', 'Miru', 'Tenlo', 'Rusa', 'Bepi', 'Zano', 'Lodu', 'Hefa', 'Quino', 'Sabu'], GIVEN = ['Alun', 'Bero', 'Cadi', 'Dovi', 'Elku', 'Fima', 'Gero', 'Hilu', 'Ivra', 'Jota', 'Kelo', 'Luma'], TOWN = ['Nortown', 'Bay Moru', 'Lakefen', 'Old Pier', 'Hillen']
const THING = ['Bếp từ', 'Máy hút mùi', 'Lò nướng', 'Máy rửa bát', 'Tủ lạnh', 'Chậu rửa', 'Vòi bếp', 'Lò vi sóng', 'Nồi chiên', 'Máy lọc nước'], BRAND = ['Avento', 'Brisko', 'Corvale', 'Dunmar', 'Elvora', 'Fenwick Co', 'Galdo', 'Hystra']
const day = (at: number) => new Date(at).toISOString().slice(0, 10)

export function madeUp(path: string, { products, customers, orders, suppliers = Math.max(1, Math.min(200, Math.ceil(products / 250))), staff = 20, stocked = 20, until = '2026-12-27', days = 1095, seed = 1, source = 'made-up/shop' }: Size): { head: Head; tail: Tail; bytes: number } {
  const roll = dice(seed), end = Date.parse(`${until}T10:00:00Z`), start = end - days * DAY, pad = (n: number) => String(n).padStart(7, '0')
  const head: Head = { format: 'business-records', version: 1, source, made: end, kind: 'whole', name: 'Made-up Appliances', currency: 'VND', digits: 0 }, out = writer(path, head), put = (one: Line) => out.line(one), owed = new Owed()
  const name = () => `${roll.of(FAMILY)} ${roll.of(GIVEN)} ${roll.of(GIVEN)}`
  for (const [id, like] of [['r1', 'manager'], ['r2', 'sales'], ['r3', 'warehouse'], ['r4', 'accounts'], ['r5', 'desk']] as const) put({ area: 'role', id, name: `Made-up ${like}`, like })
  for (let n = 1; n <= staff; n += 1) put({ area: 'staff', id: `s${n}`, name: name(), role: `r${1 + (n % 5)}`, title: 'Staff', email: `staff${n}@shop.example`, since: '2024-01-02', ...(n % 19 === 0 ? { left: '2026-06-30' } : {}) })
  for (let n = 1; n <= suppliers; n += 1) put({ area: 'supplier', id: `v${n}`, name: `${roll.of(BRAND)} Supply ${n}`, email: `sales${n}@supplier.example`, phone: `0000${pad(n)}`, town: roll.of(TOWN), at: start })
  for (let n = 1; n <= products; n += 1) if (n % 3 === 0) put({ area: 'file', id: `f${pad(n)}`, name: `p${n}.jpg`, where: `https://photos.example/p${n}.jpg`, type: 'image/jpeg' })
  const price = new Int32Array(products + 1), cost = new Int32Array(products + 1), title = (n: number) => `${THING[n % THING.length]!} ${BRAND[n % BRAND.length]!} ${n}`
  for (let n = 1; n <= products; n += 1) {
    price[n] = (50 + roll.to(30_000)) * 1000; cost[n] = Math.floor(price[n]! * 0.7)
    put({ area: 'product', id: `p${pad(n)}`, name: title(n), code: `MU-${n}`, brand: BRAND[n % BRAND.length]!, group: THING[n % THING.length]!, price: price[n]!, cost: cost[n]!, supplier: `v${1 + (n % suppliers)}`, about: `${title(n)}. Made up for a test.`, specs: { 'Công suất': `${500 + 100 * (n % 20)} W`, 'Kích thước': `${40 + (n % 50)} x ${30 + (n % 30)} cm`, 'Bảo hành': `${12 * (1 + (n % 3))} tháng` }, ...(n % 3 === 0 ? { photos: [`f${pad(n)}`] } : {}), online: n % 2 === 0, at: start + (n % days) * DAY })
  }
  for (let n = 1; n <= products; n += 2) put({ area: 'offer', id: `o${pad(n)}`, supplier: `v${1 + (n % suppliers)}`, code: `V${n}`, name: title(n), brand: BRAND[n % BRAND.length]!, price: cost[n]!, left: n % 40, ...(n % 4 === 1 ? { product: `p${pad(n)}` } : {}) })
  for (let n = 1; n <= products; n += 1) if (n % 100 < stocked) { const left = 1 + roll.to(30); put({ area: 'batch', id: `b${pad(n)}`, product: `p${pad(n)}`, left, day: day(end - roll.to(200) * DAY), code: `LOT-${n}`, supplier: `v${1 + (n % suppliers)}`, ...(n % 7 === 0 ? { cost: cost[n]!, worth: cost[n]! * left + 1 } : { cost: cost[n]! }) }) }
  const called: string[] = ['']
  for (let n = 1; n <= customers; n += 1) {
    const who = called[n] = name(), firm = n % 25 === 0
    put({ area: 'customer', id: `c${pad(n)}`, name: who, phone: `0000${pad(n)}`, ...(n % 3 === 0 ? { email: `c${n}@people.example` } : {}), town: roll.of(TOWN), address: `${1 + (n % 300)} ${roll.of(TOWN)} Street`, ...(firm ? { is: 'firm' as const, firm: { name: `${who} Works`, tax: `000${pad(n)}`, place: roll.of(TOWN) }, contacts: [{ id: `k${pad(n)}`, name: name(), does: 'Buying', phone: `0000${pad(n)}`, main: true, yes: start }] } : {}), at: start + (n % days) * DAY })
  }
  // Written area by area, and nothing of three hundred thousand orders is kept: the same dice are thrown again for their invoices and their payments.
  const order = (n: number) => {
    const own = dice(seed * 1_000_003 + n), at = start + Math.floor((n / orders) * days) * DAY + own.to(36_000_000) - 18_000_000, customer = 1 + own.to(customers), lines: SoldLine[] = []; let total = 0
    for (let k = 0, many = 1 + own.to(4); k < many; k += 1) { const p = 1 + own.to(products), count = 1 + own.to(3), off = own.to(12) === 0 ? 10_000 : 0; total += price[p]! * count - off; lines.push({ id: `${n}-${k + 1}`, words: title(p), count, price: price[p]!, ...(off ? { off } : {}), tax: '10', product: `p${pad(p)}` }) }
    const off = own.to(15) === 0 ? 20_000 : 0; total -= off
    const late = n > orders - Math.ceil(orders / 200), state = late ? (n % 2 ? 'open' as const : 'ready' as const) : own.to(50) === 0 ? 'cancelled' as const : 'done' as const
    // Only where nothing was taken off, so what came back is that line's own price.
    const back = state === 'done' && !off && !lines[0]!.off && own.to(40) === 0 ? { cents: lines[0]!.price, id: `${n}-r`, at: at + 5 * DAY } : undefined
    const worth = state === 'cancelled' ? 0 : total - (back?.cents ?? 0), pays = own.to(20)
    return { n, at, customer, lines, total, off, state, back, worth, billed: state !== 'cancelled', pays: state === 'cancelled' ? 0 : pays === 0 ? 0 : pays < 3 ? Math.floor(worth / 2) : state === 'done' ? worth : Math.floor(total / 5), way: own.of(['cash', 'transfer', 'transfer', 'card'] as const), by: `s${1 + own.to(staff)}` }
  }
  for (let n = 1; n <= orders; n += 1) { const one = order(n); owed.order(`${n}`, one.worth, one.state === 'done'); put({ area: 'order', id: `d${pad(n)}`, number: `DH${pad(n)}`, customer: `c${pad(one.customer)}`, who: called[one.customer]!, at: one.at, by: one.by, state: one.state, lines: one.lines, ...(one.off ? { off: one.off } : {}), taxIn: true, channel: 'shop', total: one.total, ...(one.back ? { returned: one.back.cents, returns: [{ id: one.back.id, at: one.back.at, why: 'Made-up return', lines: [{ line: one.lines[0]!.id, count: 1 }] }] } : {}) }) }
  for (let n = 1; n <= orders; n += 1) { const one = order(n); if (one.billed) { owed.invoice(`${n}`, `${n}`, one.total, { paid: false, counts: true }); put({ area: 'invoice', id: `i${pad(n)}`, number: `HD${pad(n)}`, order: `d${pad(n)}`, customer: `c${pad(one.customer)}`, who: called[one.customer]!, at: one.at, by: one.by, sent: day(one.at), due: day(one.at + 14 * DAY), state: 'sent', lines: one.lines, ...(one.off ? { off: one.off } : {}), taxIn: true, total: one.total }) } }
  for (let n = 1; n <= orders; n += 1) { const one = order(n); if (one.pays > 0) { owed.payment(`${n}`, '', 'in', one.pays); put({ area: 'payment', id: `t${pad(n)}`, order: `d${pad(n)}`, invoice: `i${pad(n)}`, at: one.at + 60_000, by: one.by, dir: 'in', way: one.way, for: one.pays === one.worth ? 'rest' : 'part', amount: one.pays }) } }
  for (let n = 1; n <= Math.ceil(customers / 200); n += 1) { const amount = (1 + roll.to(900)) * 1000 + 1; owed.debt('theirs', amount); put({ area: 'debt', id: `dt${n}`, side: 'theirs', customer: `c${pad(n)}`, number: `OLD-${n}`, day: day(start), due: day(start + 30 * DAY), amount, words: 'From before' }) }
  for (let n = 1; n <= Math.ceil(suppliers / 4); n += 1) { const amount = (1 + roll.to(90_000)) * 1000 + 3; owed.debt('ours', amount); put({ area: 'debt', id: `do${n}`, side: 'ours', supplier: `v${n}`, number: `SUP-${n}`, day: day(end - 20 * DAY), due: day(end + 10 * DAY), amount, words: 'From before' }) }
  put({ area: 'account', id: 'a1', kind: 'cash', name: 'Counter', day: until, amount: 12_345_000 }); put({ area: 'account', id: 'a2', kind: 'cash', name: 'Safe', day: until, amount: 80_000_001 }); put({ area: 'account', id: 'a3', kind: 'bank', name: 'Made-up Bank', number: '000000001', day: until, amount: 912_345_678 })
  const tail = out.end(owed.all())
  return { head, tail, bytes: out.size() }
}
