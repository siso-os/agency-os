// origin: siso build. A year of the made-up shop, day by day from one seed: goods come in, are carried to the shops, are sold and sometimes come
// back. Nothing can be sold that has not arrived, so stock and money agree because of how it happened. The same seed and day give the same year.
import type { Batch, Bill, Buy, Drawer, Held, Lang, Order, OrderLine, OrderState, Payment, Trip } from '../../base/model.ts'
import { calendarOf, dayOf, midnight } from './availability.ts'
import { coins, even, itemsOf, taxOf, type Family, type Item } from './goods.ts'
import { MAKERS, buyers, makerOf, type Buyer, type Maker } from './people.ts'
import type { Carry, Counting, Purchase } from './shapes.ts'
import { STEADY, dailyOf } from './steady.ts'
import { STORES, say, type Store } from './words.ts'

export interface Asked { now: number; seed?: number; /** How many orders in the year. */ orders?: number; currency: string; lang: Lang; goods: Family[] }
export type Way = 'shop' | 'web' | 'market' | 'trade'
export interface Year { now: number; start: number; items: Item[]; buyers: Buyer[]; levels: Map<string, number>; coming: Map<string, { n: number; at: number }>; purchases: Purchase[]; carries: Carry[]; counts: Counting[]; /** Which way each order came in. */ ways: Map<string, Way>
  held: Required<Pick<Held, 'batch' | 'trip' | 'order' | 'payment' | 'drawer' | 'bill' | 'buy'>> }

/** Always the same row of chances for the same seed. */
export function dice(seed: number): () => number { let at = seed >>> 0; return () => { at = (at + 0x6d2b79f5) >>> 0; let n = Math.imul(at ^ (at >>> 15), 1 | at); n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n; return ((n ^ (n >>> 14)) >>> 0) / 4294967296 } }
export { dayOf, midnight }
const HOUR = 3_600_000, MINUTE = 60_000, DAY = 24 * HOUR, DAYS = 365
/** January to December: how much a home shop sells, and which rooms people think of then. */
const SEASON = [.75, .7, .85, .95, 1.05, 1, .9, .85, 1, 1.1, 1.6, 1.8], WANTED: Record<string, number[]> = { garden: [.1, .4, 1.2, 2.4, 3.2, 3, 2.2, 1.2, .5, .2, .1, .1], light: [1.3, 1.2, 1, .8, .7, .7, .7, .8, 1.1, 1.4, 1.5, 1.4], table: [.8, .8, .9, 1, 1, 1, 1, .9, 1, 1.1, 1.6, 2.1], bedroom: [1.3, 1.1, 1, .9, .9, .8, .8, .9, 1, 1.2, 1.3, 1.2], decor: [.8, .9, 1.1, 1.2, 1.2, 1.1, 1, 1, 1, 1, 1.3, 1.6] }
export const sumLines = (lines: Pick<OrderLine, 'price' | 'count'>[], percent = 0): number => { const full = lines.reduce((n, one) => n + one.price * one.count, 0); return full - Math.round((full * percent) / 100) }

interface Cell { batch: string; place: Store; left: number }
interface Part { batch: string; n: number }
/** How many of a thing are bought at once, the cheap ones first, and which share of the goods was there from the start. */
const SHELF = [14, 8, 4, 2] as const, OLD = .3
/** How many of one thing a hotel or somebody who fits out homes has made at once: enough of them for a job of this size. */
const LOTS = [24, 36, 48, 72, 96, 144, 192, 240] as const, JOB = 20_000
/** What the trade takes from what lies here stays below the first. Whoever takes more than the second pays on the day: only the small ones are ever late. */
const SMALL = 900, LARGE = 1500
export function yearOf({ now, seed = 7, orders = 900, currency, lang, goods }: Asked): Year {
  let roll = dice(seed); const random = () => roll(), one = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!, whole = (from: number, to: number) => from + Math.floor(random() * (to - from + 1)), start = midnight(now, -DAYS), noon = midnight(now) + 12 * HOUR, crew = calendarOf(now), tax = taxOf(currency), name = (place: Store) => say(lang, STORES[place]), t = (en: string, vi: string) => say(lang, [en, vi])
  const items = itemsOf(goods, { currency, lang, random }), people = buyers(random), trade = people.filter((each) => each.trade), home = people.filter((each) => !each.trade), dollars = (item: Item) => item.own?.price ?? item.family.price
  for (const item of items) item.from = makerOf(item.family.group, item.family.line).id
  const madeBy = (item: Item): Maker => MAKERS.find((each) => each.id === item.from)!
  const batch: Batch[] = [], trip: Trip[] = [], order: Order[] = [], payment: Payment[] = [], drawer: Drawer[] = [], bill: Bill[] = [], purchases: Purchase[] = [], carries: Carry[] = [], counts: Counting[] = [], ways = new Map<string, Way>()
  const cells = new Map<string, Cell[]>(items.map((item) => [item.id, []])), levels = new Map<string, number>(), due = new Map<string, number>(), later: { at: number; row: string; batch: string; place: Store; n: number }[] = []
  const taste = new Map(items.map((item) => [item.id, (.3 + random() ** 3 * 4) * (dollars(item) < 30 ? 3 : dollars(item) < 100 ? 2 : dollars(item) < 300 ? 1.1 : dollars(item) < 700 ? .6 : .35)]))
  const free = (id: string, place?: Store) => cells.get(id)!.reduce((n, each) => (place === undefined || each.place === place ? n + each.left : n), 0)
  const went = (row: string, from: string, what: Trip['do'], n: number, at: number, by: string, more: Partial<Trip> = {}): string => { const id = `t${trip.length + 1}`; trip.push({ id, row, batch: from, do: what, n, on: dayOf(at), at, by, ...more }); return id }
  const lay = (id: string, from: string, place: Store, n: number) => { const all = cells.get(id)!, had = all.find((each) => each.batch === from && each.place === place); if (had) had.left += n; else all.push({ batch: from, place, left: n }) }
  /** The oldest batch in that place goes first. */
  const take = (id: string, place: Store, n: number): Part[] => { const out: Part[] = []; for (const each of cells.get(id)!) { const some = each.place === place ? Math.min(each.left, n) : 0; if (some > 0) { each.left -= some; n -= some; out.push({ batch: each.batch, n: some }) } } return out }

  // The first day: what lay there already.
  const usual = (item: Item) => Math.max(2, Math.round((dollars(item) < 30 ? SHELF[0] : dollars(item) < 100 ? SHELF[1] : dollars(item) < 300 ? SHELF[2] : SHELF[3]) * (.7 + Math.min(1.4, taste.get(item.id)! / 3))))
  // The shop grew: what sells best was there from the start, and the rest was taken on during the last three months.
  const joins = new Map([...items].sort((a, z) => taste.get(z.id)! - taste.get(a.id)!).slice(Math.round(items.length * OLD)).map((item) => { const maker = MAKERS.find((each) => each.id === item.from)!; return [item.id, midnight(now, -Math.round(86 - random() * Math.max(0, 66 - maker.lead - maker.slip)))] as const }))
  for (const item of items) { levels.set(item.id, 0); if (joins.has(item.id)) continue; const n = usual(item), id = `b-${item.id}`; levels.set(item.id, n); batch.push({ id, row: item.id, code: '', came: dayOf(start), from: MAKERS.find((each) => each.id === item.from)!.name, cents: item.cost, first: true, by: crew.gets(start), at: start }); went(item.id, id, 'in', n, start, crew.gets(start), { place: name('back') }); lay(item.id, id, 'back', n) }

  // Which day and way each order comes in. Every one of them is drawn whatever the hour, so what lies behind today is the same all day; of today only the
  // hours that have passed are there to sell in, and before the doors open it goes to the last day they were.
  interface Slot { at: number; way: Way; shop?: 0 | 1; /** One of the steady orders of the trade: what goes out, and when. */ goes?: Goes }
  interface Goes { item: Item; buyer: Buyer; count: number; over: number }
  const slots: Slot[] = [], tillOn = (at: number, shop: 0 | 1) => crew.tills(at)[shop ? 'quay' : 'mill'], trades = Math.round(orders * .19), few = Math.round(trades * .14), recent = midnight(now, -STEADY - 40), markets = Math.round(orders * .13), tills = Math.round(orders * .4)
  const year = Array.from({ length: DAYS }, (_, n) => { const on = new Date(midnight(now, n - DAYS + 1)); return SEASON[on.getMonth()]! * [1.25, 1.05, .95, .9, .95, 1, 1.2][on.getDay()]! * (.75 + (n / DAYS) * .5) }), total = year.reduce((n, each) => n + each, 0)
  const drawn = (count: number, way: Way, from: number, until: number, open: (at: number, shop: 0 | 1) => boolean) => {
    for (let made = 0; made < count;) {
      let left = random() * total, n = 0; while (n < DAYS - 1 && left >= year[n]!) { left -= year[n]!; n += 1 }
      const shop = random() < .6 ? 0 : 1, part = random(); let day = n - DAYS + 1; if (!open(midnight(now, day), shop)) continue
      let last = until; if (!day) { last = Math.min(until, Math.floor((now - midnight(now)) / MINUTE) - 3); if (last < from + 15) { last = until; do day -= 1; while (!open(midnight(now, day), shop)) } }
      slots.push({ at: midnight(now, day) + Math.floor(from + part * (last - from + 1)) * MINUTE, way, ...(way === 'shop' ? { shop } : {}) }); made += 1
    }
  }
  drawn(orders - tills - trades - markets, 'web', 8 * 60 + 5, 22 * 60, () => true); drawn(markets, 'market', 8 * 60 + 5, 22 * 60, () => true)
  // The steady ones are bought in time for the day they go out, so each was ordered as long before as its maker needs.
  const among = (lead: number, least: number, most: number) => { const all = items.filter((item) => madeBy(item).lead <= lead && dollars(item) <= most), some = all.filter((item) => dollars(item) >= least); return some.length ? some : all.length ? all : items }
  const quick = among(20, 40, 600), heavy = among(28, 90, 700), minutes = Math.floor((now - midnight(now)) / MINUTE) - 3
  const steady = dailyOf(now, random).flatMap(({ over, dollars: worth }): Slot[] => {
    const item = one(quick), buyer = one(trade), day = midnight(over, -madeBy(item).lead - whole(3, 4)), part = random(), until = day < midnight(now) || minutes < 9 * 60 + 15 ? 16 * 60 : Math.min(16 * 60, minutes)
    // What is ordered today came in the hours that have passed, and before nine it was the day before: what lies behind today is the same all day.
    return day > now ? [] : [{ at: midnight(day, day === midnight(now) && minutes < 9 * 60 + 15 ? -1 : 0) + Math.floor(9 * 60 + part * (until - 9 * 60 + 1)) * MINUTE, way: 'trade', goes: { item, buyer, over, count: Math.max(1, Math.round(worth / dollars(item) / (1 - buyer.off / 100))) } }]
  }).slice(0, Math.round(trades * .65))
  const weekday = (at: number) => !!(new Date(at).getDay() % 6); slots.push(...steady)
  drawn(few, 'trade', 9 * 60, 16 * 60, (at) => weekday(at) && at >= recent); drawn(trades - few - steady.length, 'trade', 9 * 60, 16 * 60, (at) => weekday(at) && at < recent); drawn(tills, 'shop', 9 * 60 + 20, 17 * 60 + 40, (at, shop) => !!tillOn(at, shop))
  slots.sort((a, z) => a.at - z.at || (a.way < z.way ? -1 : 1))

  const wish = (way: Way, place: Store, month: number, had: Set<string>): Item | undefined => {
    const all = items.map((item) => (had.has(item.family.id) || !free(item.id, place) || (way === 'shop' && dollars(item) > 700) || (way === 'market' && dollars(item) > 400) ? 0 : taste.get(item.id)! * (WANTED[item.family.group]?.[month] ?? 1) * (way === 'trade' && ['light', 'dining', 'bedroom', 'table'].includes(item.family.group) ? 3 : 1))), sum = all.reduce((n, each) => n + each, 0)
    let left = random() * sum; return sum ? items.find((_, n) => (left -= all[n]!) < 0) : undefined
  }
  let sale = 0, paper = 1000, jobs = 0, brought = 0, shelved = 0
  const goesOn = new Map<string, number>()
  const pay = (part: Omit<Payment, 'id' | 'currency'>) => { payment.push({ id: `p${payment.length + 1}`, currency, ...part }) }
  /** A trade customer wants more than lies here, so it is bought for them, and their order waits for it. */
  function forOrder(at: number, goes?: Goes): void {
    const job = (item: Item): Goes => ({ item, buyer: one(trade), count: LOTS.find((n) => n * dollars(item) >= JOB) ?? LOTS.at(-1)!, over: 0 })
    // At the weekend nobody is there who sells to them: they order by themselves, on the web.
    const { item, buyer, count, over } = goes ?? job(one(heavy)), maker = madeBy(item), by = new Date(at).getDay() % 6 ? crew.sells(at) : 'pip', id = `o${order.length + 1}`, made = Math.min(now, at + 2 * HOUR)
    order.push({ id, number: `T${++paper}`, who: buyer.name, row: buyer.id, lines: [{ id: 'l1', words: item.name, count, price: item.price, tax, stock: item.id }], ...(buyer.off ? { off: { percent: String(buyer.off) } } : {}), taxIn: true, currency, state: 'confirmed', steps: [{ id: `${id}-0`, to: 'confirmed', by, at }], day: dayOf(over || crew.workday(midnight(at, maker.lead + 5))), by, at }); ways.set(id, 'trade'); if (over) goesOn.set(id, over)
    buy(maker, made, [{ item, count }], id)
  }
  /** The goods for it came: they go out again the day after. */
  function handOn(what: Purchase, batchId: string, at: number): void {
    const mine = order.find((each) => each.id === what.order)!, line = mine.lines[0]!, buyer = people.find((each) => each.id === mine.row)!, ready = at + 5 * HOUR, over = goesOn.get(mine.id) ?? crew.workday(midnight(at, 1)) + 15 * HOUR, packer = crew.packs(ready)[0]!, driver = !goesOn.has(mine.id) ? crew.van(over) : new Date(over).getDay() % 6 ? crew.gets(over) : crew.tills(over).mill ?? 'nora', cell = cells.get(line.stock!)!.find((each) => each.batch === batchId)!, more = { place: name('back'), order: mine.id, who: mine.who }
    cell.left -= line.count
    for (const [to, by, when] of [['ready', packer, ready], ['over', driver, over]] as const) if (when <= now) { mine.steps.push({ id: `${mine.id}-${mine.steps.length}`, to, by, at: when }); mine.state = to }
    if (mine.state !== 'over') { went(line.stock!, batchId, 'keep', line.count, at, crew.gets(at), more); return }
    went(line.stock!, batchId, 'out', line.count, over, driver, more); invoice(mine, buyer, sumLines(mine.lines, buyer.off), over)
  }
  function sell({ at, way, shop = 0, goes }: Slot): void {
    if (goes || (way === 'trade' && at > start + 7 * DAY && at < recent && jobs++ % 5 < 4)) { forOrder(at, goes); return }
    const place: Store = way === 'shop' ? (shop ? 'second' : 'shop') : 'back', month = new Date(at).getMonth(), had = new Set<string>(), lines: { line: OrderLine; parts: Part[] }[] = [], many = way === 'trade' ? whole(2, 5) : one([1, 1, 1, 2, 2, 3])
    const dropped = way === 'web' && random() < .03 && at < midnight(now, -1)
    while (lines.length < many) {
      const item = wish(way, place, month, had); if (!item) break
      had.add(item.family.id)
      const want = way === 'trade' ? Math.max(1, Math.min(whole(2, dollars(item) < 100 ? 12 : 4), Math.floor(SMALL / many / dollars(item)))) : dollars(item) < 30 ? one([1, 1, 2, 2, 4]) : dollars(item) < 100 ? one([1, 1, 1, 2]) : 1, n = Math.min(want, free(item.id, place))
      lines.push({ line: { id: `l${lines.length + 1}`, words: item.name, count: n, price: way === 'market' ? item.market : item.price, tax, stock: item.id }, parts: dropped ? [] : take(item.id, place, n) })
    }
    if (!lines.length) return
    const buyer = way === 'trade' ? one(trade) : way !== 'shop' || random() < .12 ? one(home) : undefined, id = `o${order.length + 1}`, by = way === 'trade' ? crew.sells(at) : way === 'shop' ? tillOn(at, shop)! : 'pip', percent = way === 'trade' ? buyer!.off : way === 'web' && random() < .07 ? 10 : 0, all = sumLines(lines.map((each) => each.line), percent)
    const ready = way === 'shop' ? at : crew.workday(midnight(at, one(way === 'trade' ? [2, 3] : [1, 1, 2]))) + whole(9 * 60, 12 * 60) * MINUTE, over = way === 'shop' ? at : crew.workday(midnight(ready, one([0, 1, 2]))) + whole(13 * 60, 18 * 60) * MINUTE, packer = one(crew.packs(ready)), driver = crew.van(over), sorry = crew.answers(at + 5 * HOUR)
    const steps: [OrderState, string, number, string?][] = dropped ? [['confirmed', by, at], ['cancelled', sorry, at + 5 * HOUR, t('Changed their mind before it was packed', 'Khách đổi ý trước khi đóng gói')]] : ([['confirmed', by, at], ['ready', way === 'shop' ? by : packer, ready], ['over', way === 'shop' ? by : driver, over]] as [OrderState, string, number][]).filter(([, , when]) => when <= now)
    const state = steps.at(-1)![0], made: Order = { id, number: way === 'shop' ? `${shop + 1}-${String(++sale).padStart(4, '0')}` : `${{ web: 'W', market: 'M', trade: 'T' }[way]}${++paper}`, who: buyer?.name ?? '', ...(buyer ? { row: buyer.id } : {}), lines: lines.map((each) => each.line), ...(percent ? { off: { percent: String(percent) } } : {}), taxIn: true, currency, state, steps: steps.map(([to, whom, when, why], n) => ({ id: `${id}-${n}`, to, by: whom, at: when, ...(why ? { why } : {}) })), ...(way === 'shop' ? { drawer: `d-${dayOf(at)}-${shop + 1}` } : { day: dayOf(over), from: way }), by, at }
    order.push(made); ways.set(id, way)
    const out = new Map<string, string[]>()
    for (const { line, parts } of lines) for (const part of parts) { const more = { place: name(place), order: id, ...(buyer ? { who: buyer.name } : {}) }, said = state === 'over' ? went(line.stock!, part.batch, 'out', part.n, over, way === 'shop' ? by : driver, more) : went(line.stock!, part.batch, 'keep', part.n, at, by, more); out.set(line.id, [...(out.get(line.id) ?? []), said]) }
    // The money.
    if (way === 'trade') { if (state === 'over') invoice(made, buyer!, all, over) }
    else {
      const cash = way === 'shop' && random() < .35, notes = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].map((n) => coins(n, currency)), step = cash ? notes.findLast((note) => note <= Math.max(all, notes[0]!))! : 1
      pay({ order: id, dir: 'in', way: cash ? 'cash' : way === 'market' ? 'other' : 'card', for: 'rest', amount: all, by, at, ...(way === 'shop' ? { drawer: made.drawer! } : {}), ...(cash ? { given: Math.ceil(all / step) * step } : {}) })
      if (dropped) pay({ order: id, dir: 'back', way: 'card', for: 'rest', amount: all, by: sorry, at: at + 5 * HOUR + MINUTE })
    }
    // Some of it comes back, and two things at least in the last days: whoever looks at their day sees how that stands there.
    const lately = brought < 2 && way === 'shop' && at >= midnight(now, -6) && at < midnight(now, -1); if (state !== 'over' || percent || way === 'trade' || (random() > (way === 'shop' ? .03 : .07) && !lately)) return
    const line = lines.find((each) => each.parts.length === 1), when = way === 'shop' ? Math.min(at + whole(15, 90) * MINUTE, midnight(at) + 17.9 * HOUR) : crew.workday(midnight(over, whole(3, 12))) + whole(10 * 60, 15 * 60 + 45) * MINUTE
    if (!line || when > now || when <= at) return
    const why = one([t('Too big for the room', 'To quá so với phòng'), t('The colour is not what I thought', 'Màu không như mong đợi'), t('It came with a scratch', 'Hàng bị trầy'), t('I ordered two by mistake', 'Đặt nhầm hai cái')]), whom = way === 'shop' ? by : one(crew.packs(when))
    made.back = [{ id: `${id}-back`, by: whom, at: when, why, lines: [{ line: line.line.id, count: line.line.count }] }]
    went(line.line.stock!, line.parts[0]!.batch, 'in', line.line.count, when, whom, { place: name(place), order: id, undoes: out.get(line.line.id)![0]!, why }); later.push({ at: when, row: line.line.stock!, batch: line.parts[0]!.batch, place, n: line.line.count })
    if (lately) brought += 1
    const first = payment.at(-1)!; pay({ order: id, dir: 'back', way: first.way, for: 'part', amount: line.line.price * line.line.count, by: whom, at: when + MINUTE, ...(made.drawer ? { drawer: made.drawer } : {}) })
  }
  function invoice(from: Order, buyer: Buyer, all: number, sent: number): void {
    const last = midnight(sent, buyer.days), large = all >= coins(LARGE, currency), chance = random() * (large || noon - last > 75 * DAY ? .6 : 1), paid = chance < .6 ? midnight(sent, Math.max(2, buyer.days + whole(-4, large ? 0 : 12))) + 11 * HOUR : Infinity, part = chance > .95, some = part ? Math.round(all * .4) : all, id = `i${from.number}`
    bill.push({ id, way: 'in', number: `INV-${from.number.slice(1)}`, who: buyer.name, row: buyer.id, email: `${buyer.name.toLowerCase().replace(/[^a-z]+/g, '.')}@post.example`, lines: from.lines.map(({ id: line, words, count, price }) => ({ id: line, words, count, price })), tax, taxIn: true, ...(from.off ? { off: from.off } : {}), order: from.id, currency, sent: dayOf(sent), due: dayOf(last), state: paid <= now ? 'paid' : 'sent', ...(paid <= now ? { paid: dayOf(paid) } : {}), by: 'owen', at: sent + HOUR > now ? sent : sent + HOUR })
    const when = part ? midnight(last, -3) + 10 * HOUR : paid; if (when <= now) pay({ order: from.id, bill: id, dir: 'in', way: 'transfer', for: part ? 'part' : 'rest', amount: some, by: 'owen', at: when })
  }
  function arrives(what: Purchase, at: number): void {
    what.came = dayOf(at); what.landed = at; what.state = 'here'
    for (const line of what.lines) { const id = `b${batch.length + 1}`; line.batch = id; batch.push({ id, row: line.product, code: `${what.number}`, came: what.came, from: MAKERS.find((each) => each.id === what.supplier)!.name, cents: line.cents, by: crew.gets(at), at }); went(line.product, id, 'in', line.count, at, crew.gets(at), { place: name('back') }); lay(line.product, id, 'back', line.count); due.set(line.product, due.get(line.product)! - line.count) }
    if (what.order) handOn(what, what.lines[0]!.batch!, at)
    const maker = MAKERS.find((each) => each.id === what.supplier)!, sum = what.lines.reduce((n, line) => n + line.count * line.cents, 0), last = midnight(at, maker.days), paid = last < midnight(now) && !(noon - last < 9 * DAY && random() < .4), day = dayOf(last)
    what.pay = day; what.paper = `${maker.mark}-${what.number.slice(-4)}`
    // What came in the last days: nobody has asked for the money to go yet.
    if (noon - at < 4 * DAY) return
    bill.push({ id: `x${what.id}`, way: 'out', number: what.paper, who: maker.name, row: maker.id, lines: [{ id: 'l1', words: `${what.number} · ${what.paper}`, count: 1, price: sum, buy: what.id }], tax, taxIn: true, currency, sent: what.came, due: day, state: paid ? 'paid' : 'sent', ...(paid ? { paid: day } : {}), ...(paid || (noon - at > 9 * DAY && random() < .6) ? { yes: { by: 'nora', at: Math.min(now, at + 30 * HOUR) } } : {}), by: 'owen', at: at + HOUR })
  }
  const arriving: { what: Purchase; at: number }[] = [], places: Store[] = ['shop', 'second']
  function buy(maker: Maker, at: number, wants: { item: Item; count: number }[], order?: string): Purchase {
    const dear = 1 + (random() - .35) * .08, what: Purchase = { id: `buy-${purchases.length + 1}`, number: `P${String(purchases.length + 1).padStart(6, '0')}`, supplier: maker.id, by: 'petra', made: at, due: dayOf(crew.workday(midnight(at, maker.lead))), state: 'open', ...(order ? { order } : {}), lines: wants.map(({ item, count }) => ({ product: item.id, code: codeOf(maker.mark, items.indexOf(item)), count, cents: even(item.cost * dear, currency) })) }
    purchases.push(what)
    // Now and then what was bought for the shelves never comes.
    if (!order && noon - at > 45 * DAY && ++shelved % 20 === 7) { what.state = 'off'; what.landed = midnight(at, 3) + 11 * HOUR; return what }
    for (const line of what.lines) due.set(line.product, (due.get(line.product) ?? 0) + line.count)
    arriving.push({ what, at: crew.workday(midnight(at, maker.lead + (random() < .3 && !goesOn.has(order ?? '') ? whole(0, maker.slip) : 0))) + 7 * HOUR }); return what
  }
  function restock(at: number, fortnight: number): void {
    MAKERS.forEach((maker, n) => {
      if (n % 2 !== fortnight) return
      const short = items.filter((item) => item.from === maker.id && at >= (joins.get(item.id) ?? 0) && free(item.id) + (due.get(item.id) ?? 0) <= item.low)
      if (short.length) buy(maker, at, short.map((item) => ({ item, count: Math.ceil(usual(item) / item.pack) * item.pack })))
    })
  }
  function carry(at: number, most: number): void {
    const driver = crew.van(at)
    places.forEach((place, k) => {
      const lines: Carry['lines'] = [], trips: string[] = []
      for (const item of items) {
        const want = dollars(item) > 700 ? 0 : dollars(item) < 30 ? 6 : dollars(item) < 100 ? 3 : place === 'shop' ? 1 : taste.get(item.id)! > 1 ? 1 : 0, here = free(item.id, place); if (lines.length >= most || here * 2 > want || !want || free(item.id, 'back') <= want) continue
        for (const part of take(item.id, 'back', want - here)) { trips.push(went(item.id, part.batch, 'move', part.n, at + k * 20 * MINUTE, driver, { place: name('back'), to: name(place) })); lay(item.id, part.batch, place, part.n) }
        lines.push({ product: item.id, count: want - here })
      }
      if (lines.length) carries.push({ id: `c${carries.length + 1}`, from: name('back'), to: name(place), at: at + k * 20 * MINUTE, by: driver, trips, lines })
    })
  }
  /** Some of the back store is counted. Two things do not agree, and the shelf is put right there and then. */
  function counted(at: number, open = false): void {
    const there = crew.packs(at), by = there.find((one) => one === (open ? 'rosa' : 'finn')) ?? there[0]!, some = items.filter((item) => free(item.id, 'back') >= 3 && !order.some((each) => each.state !== 'over' && each.lines.some((line) => line.stock === item.id))).filter((_, n) => n % 9 === (open ? 4 : 2)).slice(0, 14)
    counts.push({ id: `n${counts.length + 1}`, place: name('back'), by, at, state: open ? 'open' : 'done', lines: some.map((item, n) => {
      const said = free(item.id, 'back'), wrong = open || ![3, 9].includes(n) ? 0 : n === 3 ? -1 : 1, cell = cells.get(item.id)!.find((each) => each.place === 'back' && each.left > 0)!
      if (!wrong) return { product: item.id, said, ...(open && n > 7 ? {} : { found: said }) }
      cell.left += wrong; return { product: item.id, said, found: said + wrong, trip: went(item.id, cell.batch, 'count', wrong, at, by, { place: name('back'), found: cell.left, why: wrong < 0 ? t('One is missing', 'Thiếu một cái') : t('One more than the book says', 'Dư một cái so với sổ') }) }
    }) })
  }
  // Both counts are of a day somebody is there: one of last week, and the last one that has begun.
  const counting = [-9, 0].map((from) => { let day = from; while (!(new Date(midnight(now, day)).getDay() % 6) || midnight(now, day) + 8.8 * HOUR > now) day -= 1; return day })
  let next = 0
  for (let day = -DAYS; day <= 0; day += 1) {
    const at = midnight(now, day), monday = new Date(at).getDay() === 1, may = (when: number, then: () => void) => { if (when <= now) then() }
    for (const back of later.splice(0).filter((each) => { if (each.at < at) return true; later.push(each); return false })) lay(back.row, back.batch, back.place, back.n)
    for (const each of arriving) if (!each.what.came && each.at >= at && each.at < midnight(at, 1)) may(each.at, () => arrives(each.what, each.at))
    if (monday && day > -DAYS + 7) may(at + 7.5 * HOUR, () => restock(at + 7.5 * HOUR, Math.floor((day + DAYS) / 7) % 2))
    roll = dice(seed * 1_009 + (day + DAYS) * 7_919)
    if (day === -DAYS) carry(at + 8 * HOUR, 999); else if (monday || new Date(at).getDay() === 4) may(at + 8 * HOUR, () => carry(at + 8 * HOUR, 30))
    counting.forEach((each, n) => { if (day === each) counted(at + 8.7 * HOUR, n === 1) })
    for (; next < slots.length && slots[next]!.at < midnight(at, 1); next += 1) { roll = dice(seed * 1_013 + next * 104_729); sell(slots[next]!) }
  }
  for (const what of purchases) if (!what.came && what.state !== 'off') what.state = what.due < dayOf(now) ? 'late' : 'open'
  const waits = purchases.filter((each) => !each.came && each.state !== 'off'); if (waits.length > 1 && !waits.some((each) => each.state === 'late')) { waits[0]!.due = dayOf(midnight(now, -3)); waits[0]!.state = 'late' }

  // One drawer for each till and day. In the evening what came in goes to the bank, and the float stays.
  const float = coins(200, currency)
  for (const id of new Set(order.flatMap((each) => each.drawer ?? []))) {
    const shop = Number(id.slice(-1)) - 1, sold = order.filter((each) => each.drawer === id), at = midnight(sold[0]!.at) + 9 * HOUR, by = sold[0]!.by, cash = payment.reduce((n, each) => (each.drawer === id && each.way === 'cash' ? n + (each.dir === 'in' ? each.amount : -each.amount) : n), 0), open = dayOf(at) === dayOf(now), off = !open && random() < .12 ? coins(1, currency) : 0
    drawer.push({ id, till: name(shop ? 'second' : 'shop'), currency, by, at, float, moves: open || cash <= 0 ? [] : [{ id: `${id}-bank`, dir: 'out', amount: cash, why: t('To the bank', 'Nộp ngân hàng'), to: 'bank', by, at: midnight(at) + 18 * HOUR }], ...(open ? {} : { closed: { by, at: midnight(at) + 18.2 * HOUR, expected: cash > 0 ? float : float + cash, count: (cash > 0 ? float : float + cash) - off, ...(off ? { why: t('Wrong change, we think', 'Chắc thối nhầm tiền') } : {}) } }) })
  }
  // What the house costs, month by month.
  for (let month = 11; month >= 0; month -= 1) {
    const first = new Date(now); first.setDate(1); first.setHours(9, 0, 0, 0); first.setMonth(first.getMonth() - month)
    const paidAt = Math.min(first.getTime(), now), day = dayOf(paidAt)
    for (const [id, who, words, sum, heap] of [['rent', 'Quayside Estates', t('Rent for both shops and the store', 'Tiền thuê hai cửa hàng và kho'), 6400, t('Rent', 'Tiền thuê')], ['power', 'Brightwell Power', t('Power and water', 'Điện nước'), 780, t('Power and water', 'Điện nước')], ['van', 'Harrowby Vans', t('The van', 'Xe giao hàng'), 540, t('Travel', 'Đi lại')]] as const) bill.push({ id: `${id}-${12 - month}`, way: 'out', number: `${id.toUpperCase()}-${day.slice(0, 7)}`, who, heap, lines: [{ id: 'l1', words, count: 1, price: coins(sum, currency) }], tax, taxIn: true, currency, sent: day, due: day, state: 'paid', paid: day, yes: { by: 'nora', at: paidAt }, by: 'owen', at: paidAt })
  }
  const coming = new Map<string, { n: number; at: number }>(); for (const what of waits) for (const line of what.lines) { const had = coming.get(line.product); coming.set(line.product, { n: (had?.n ?? 0) + line.count, at: what.made }) }
  // Group the earliest bill from each of up to four suppliers, always leaving at least one distinct supplier waiting separately.
  const waiting = bill.filter((one) => one.way === 'out' && one.state === 'sent' && !one.yes && one.lines[0]!.buy).sort((one, other) => one.due.localeCompare(other.due) || (one.id < other.id ? -1 : 1)), together: Bill[] = []
  const limit = Math.min(4, new Set(waiting.map((one) => one.who)).size - 1)
  if (limit > 1) {
    for (const one of waiting) {
      if (one.by === waiting[0]!.by && !together.some(other => other.who === one.who)) together.push(one)
      if (together.length === limit) break
    }
    if (together.length > 1) for (const one of together) one.run = 'run-1'
  }
  return { now, start, items, buyers: people, levels, coming, purchases, carries, counts, ways, held: { batch, trip, order, payment, drawer, bill, buy: purchases.map((what) => buyOf(what, { items, currency, open: what === waits.findLast((each) => !each.order), gets: crew.gets, t })) } }
}
/** A purchase as the workspace keeps it. What has not come is a draft; `open` is one nobody has the price of yet. */
function buyOf(what: Purchase, { items, currency, open, gets, t }: { items: Item[]; currency: string; open: boolean; gets: (at: number) => string; t: (en: string, vi: string) => string }): Buy {
  const state = what.state === 'off' ? 'off' : what.came ? 'in' : 'draft', maker = MAKERS.find((each) => each.id === what.supplier)!, says = new Map(items.map((item) => [item.id, item.name])), [, month, day] = what.due.split('-').map(Number)
  const note = state !== 'draft' ? '' : open ? t('They have not said what the first one costs now', 'Họ chưa báo giá mới của món đầu tiên') : what.state === 'late' ? t(`Promised for ${day}/${month}, and nobody picks up the phone`, `Hẹn ngày ${day}/${month}, gọi không ai nghe`) : t(`Promised for ${day}/${month}`, `Hẹn ngày ${day}/${month}`)
  return {
    id: what.id, number: what.number, from: what.supplier, who: maker.name, state, day: what.came ?? dayOf(what.made), currency, by: what.by, at: what.made, ...(what.pay ? { due: what.pay } : {}), ...(what.paper ? { bill: what.paper } : {}), ...(note ? { note } : {}), ...(what.order ? { order: what.order } : {}), ...(state === 'draft' && !open ? { placed: { at: what.made, by: what.by, for: what.due } } : {}),
    lines: what.lines.map((line, n) => ({ id: `${what.id}-${n + 1}`, stock: line.product, words: says.get(line.product)!, count: line.count, ...(open && !n ? {} : { price: line.cents }), ...(line.batch ? { batch: line.batch } : {}) })),
    steps: [{ to: 'draft', by: what.by, at: what.made }, ...(state === 'draft' ? [] : [{ to: state, by: state === 'in' ? gets(what.landed!) : what.by, at: what.landed!, ...(state === 'off' ? { why: t('They are out of it until spring', 'Bên họ hết hàng đến mùa xuân') } : {}) } as const])],
  }
}
/** The supplier's own number for a thing. It has nothing to do with ours. */
export const codeOf = (mark: string, n: number): string => `${mark}${String(((n * 7919) % 8999) + 1000)}`
