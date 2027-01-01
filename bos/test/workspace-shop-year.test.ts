// The made-up home shop: what lies in the store is what came in less what went out, and the money is what was ordered less what came back.
// The year is made by a script, so these hold it to the same sums the pages do.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { KINDS, type Start } from '../workspace/src/base/model.ts'
import { isDone, linesOf, proofOf, waiting } from '../workspace/src/bank/books.ts'
import { wrongLine } from '../workspace/src/bank/wrong.ts'
import { asksBy, owedOn } from '../workspace/src/buying/owed.ts'
import { sumOf as cameTo } from '../workspace/src/buying/sums.ts'
import { billSum } from '../workspace/src/money/sums.ts'
import { returned, sumOf, worthOf } from '../workspace/src/order-rules/order.ts'
import { tillOf } from '../workspace/src/order-rules/pay.ts'
import { everyDue } from '../workspace/src/calls/who.ts'
import { KEY } from '../workspace/src/doors/keys.ts'
import { sealOf } from '../workspace/src/print/letters.ts'
import type { Around } from '../workspace/src/sample/shop/shapes.ts'
import type { Family } from '../workspace/src/sample/shop/goods.ts'
import { shop, shopYear, type ShopAsked } from '../workspace/src/sample/shop/open.ts'
import { COLOURS, GROUPS, LINES, MADE } from '../workspace/src/sample/shop/words.ts'
import { dayOf, midnight, yearOf, type Year } from '../workspace/src/sample/shop/year.ts'
import { lotsOf } from '../workspace/src/stock/stock.ts'
import { strange } from '../workspace/src/supply/hold.ts'
import { pairId } from '../workspace/src/supply/pairs.ts'
import { expectedIn } from '../workspace/src/till/drawer.ts'
import { inDrawer } from '../workspace/src/till/pay.ts'
import { isFresh, meets } from '../workspace/src/yes/gate.ts'

const folder = new URL('../workspace/src/sample/shop/', import.meta.url), goods = JSON.parse(readFileSync(new URL('goods.json', folder), 'utf8')) as Family[], photos = JSON.parse(readFileSync(new URL('photos.json', folder), 'utf8')) as [string, string, string][], drawn = JSON.parse(readFileSync(new URL('drawn.json', folder), 'utf8')) as string[]
const add = <T>(all: readonly T[], of: (one: T) => number) => all.reduce((n, one) => n + of(one), 0), unique = (all: string[]) => new Set(all).size === all.length
// A Tuesday, a Sunday when the shops are shut, and the first of a month before they open: the year has to hold on each.
const DAYS: [string, ShopAsked][] = [['a weekday afternoon, dollars', { now: new Date(2026, 5, 16, 15, 20).getTime() }], ['a Sunday, đồng', { now: new Date(2027, 1, 14, 11).getTime(), house: { currency: 'VND', lang: 'vi' } }], ['before opening on the first, pounds', { now: new Date(2026, 11, 1, 6, 30).getTime(), house: { currency: 'GBP' }, seed: 12 }]]

describe.each(DAYS)('the year seen on %s', (_, asked) => {
  let box: Box, start: Start, year: Year, around: Around
  beforeAll(async () => { ({ year, around } = await shopYear(asked)); start = await shop(asked); box = new Box(memorySource(), start) })

  it('has the size it says', () => {
    expect(start.order!.filter((one) => one.state !== 'draft' && year.ways.has(one.id))).toHaveLength(900); expect(start.order!.filter((one) => one.state !== 'draft' && !year.ways.has(one.id) && !one.evening)).toHaveLength(5); expect(start.order!.filter((one) => one.evening)).toHaveLength(7); expect(new Set(year.ways.values()).size).toBe(4); expect(new Set(start.trip!.flatMap((one) => [...(one.place ? [one.place] : []), ...(one.to ? [one.to] : [])])).size).toBe(3)
    const rows = (table: string) => start.row!.filter((one) => one.table === table)
    expect([rows('products').length, rows('suppliers').length, year.buyers.filter((one) => one.trade).length, start.person!.filter((one) => !one.agent).length, start.person!.filter((one) => one.agent).length]).toEqual([459, 12, 60, 16, 5])
    for (const all of [start.order!, start.trip!, start.batch!, start.payment!, start.bill!, start.row!, start.drawer!, start.message!]) expect(unique(all.map((one) => one.id))).toBe(true)
    expect(unique(start.order!.map((one) => one.number))).toBe(true)
  })
  it('stock is what came in less what went out, in every store, and never less than nothing', () => {
    const table = box.one('table', 'products')!
    for (const row of start.row!.filter((one) => one.table === 'products' && one.lots)) {
      const trips = start.trip!.filter((one) => one.row === row.id), shelf = lotsOf(box, table, row)!, level = add(trips, (one) => (one.do === 'in' || one.do === 'count' ? one.n : one.do === 'out' ? -one.n : 0))
      expect([row.id, shelf.level, shelf.short, shelf.kept]).toEqual([row.id, level, 0, add(trips, (one) => (one.do === 'keep' ? one.n : one.do === 'free' ? -one.n : 0))])
      const by = new Map<string, number>(), at = (batch: string, place: string, n: number) => { const key = `${batch}/${place}`, left = (by.get(key) ?? 0) + n; expect(left).toBeGreaterThanOrEqual(0); by.set(key, left) }
      for (const one of [...trips].sort((a, z) => a.at - z.at)) { if (one.do === 'move') { at(one.batch, one.place!, -one.n); at(one.batch, one.to!, one.n) } else if (one.do !== 'keep' && one.do !== 'free') at(one.batch, one.place!, one.do === 'out' ? -one.n : one.n) }
    }
  })
  it('most of the goods move: no more than a third has lain there for three months', () => {
    const left = new Map<string, number>(); for (const one of start.trip!) if (one.do === 'in' || one.do === 'out' || one.do === 'count') left.set(one.batch, (left.get(one.batch) ?? 0) + (one.do === 'out' ? -one.n : one.n))
    const old = new Set(start.batch!.filter((one) => (left.get(one.id) ?? 0) > 0 && one.came! < dayOf(midnight(year.now, -90))).map((one) => one.row)), there = new Set(start.batch!.filter((one) => (left.get(one.id) ?? 0) > 0).map((one) => one.row))
    expect(there.size).toBeGreaterThan(380); expect(old.size).toBeLessThan(there.size / 3)
  })
  it('every order handed over took all of it out of stock, and what came back went in again', () => {
    // What is still being bought for somebody cannot lie aside for them yet.
    const waits = new Set(start.buy!.filter((one) => one.order && one.state === 'draft').map((one) => one.order))
    for (const one of start.order!) for (const line of one.lines) {
      const mine = start.trip!.filter((trip) => trip.order === one.id && trip.row === line.stock), n = (what: string) => add(mine.filter((trip) => trip.do === what), (trip) => trip.n), back = add((one.back ?? []).flatMap((each) => each.lines).filter((each) => each.line === line.id), (each) => each.count)
      expect([one.number, n('out'), n('keep') - n('free'), n('in')]).toEqual([one.number, one.state === 'over' ? line.count : 0, one.state === 'ready' || (one.state === 'confirmed' && !waits.has(one.id)) || (one.state === 'draft' && !!one.placed?.holds) ? line.count : 0, back])
    }
  })
  it('what waits is not sold: web orders, things asked for and quotes at every step', () => {
    const waits = start.order!.filter((one) => one.state === 'draft'), web = waits.filter((one) => one.from === 'web' && !one.quote)
    expect([web.length, new Set(waits.flatMap((one) => one.quote?.step ?? [])).size, start.order!.filter((one) => one.quote?.step === 'yes').length]).toEqual([3, 4, 4])
    // Goods are kept for an order from the web until somebody says yes; nothing else that waits touches the shelf.
    expect(web.every((one) => !!one.placed?.holds && start.trip!.some((trip) => trip.order === one.id && trip.do === 'keep'))).toBe(true); expect(start.trip!.some((one) => waits.some((each) => each.id === one.order && !(web.includes(each) && one.do === 'keep'))) || start.payment!.some((one) => waits.some((each) => each.id === one.order))).toBe(false)
    for (const one of waits) { expect(one.at).toBeLessThanOrEqual(year.now); expect(box.one('row', one.row)).toBeTruthy(); for (const line of one.lines) expect(box.one('row', line.stock)).toBeTruthy() }
  })
  it('money is orders less returns: paid, or still owed', () => {
    const till = tillOf(box), orders = start.order!.filter((one) => one.state !== 'draft'), paid = add(start.payment!.filter((one) => one.order), (one) => (one.dir === 'in' ? one.amount : -one.amount)), owed = add(orders.filter((one) => one.state !== 'cancelled'), (one) => till.order(one).owes)
    for (const one of start.payment!) expect(Number.isSafeInteger(one.amount) && one.amount > 0 && one.at <= year.now).toBe(true)
    // What a debt was set off against may be a bill that comes back every month: then it is that bill's money, and no order's.
    for (const one of start.payment!) expect(!!one.order || start.bill!.some((bill) => bill.id === one.bill)).toBe(true)
    for (const one of orders) { const pot = till.order(one); expect([one.number, pot.paid + pot.owes]).toEqual([one.number, worthOf(one)]) }
    // What went back is what those things cost, to the cent, and only trade customers pay later; the orders of last evening are paid at the door.
    for (const one of orders) { const back = add(start.payment!.filter((each) => each.order === one.id && each.dir === 'back'), (each) => each.amount); expect([one.number, back]).toEqual([one.number, one.state === 'cancelled' ? (one.evening ? 0 : sumOf(one).all) : returned(one).all]); if (year.ways.has(one.id) && year.ways.get(one.id) !== 'trade') expect([one.number, till.order(one).owes]).toEqual([one.number, 0]) }
    expect(add(orders, (one) => (one.state === 'cancelled' ? 0 : sumOf(one).all - returned(one).all))).toBe(paid + owed); expect(owed).toBeGreaterThan(0)
  })
  it('an invoice asks what its order came to, and is paid when the money is there', () => {
    for (const bill of start.bill!.filter((one) => one.order)) { const from = box.one('order', bill.order)!; expect(billSum(bill).all).toBe(sumOf(from).all); expect([bill.number, bill.state]).toEqual([bill.number, tillOf(box).bill(bill).owes ? 'sent' : 'paid']) }
  })
  it('each drawer holds what its sales left in it', () => {
    for (const one of start.drawer!) { expect(box.one('house', 'house')!.till!.names).toContain(one.till); if (one.closed) { expect(one.closed.expected).toBe(expectedIn(box, one)); expect(!!one.closed.why).toBe(one.closed.count !== one.closed.expected) } expect(one.moves.every((move) => move.amount > 0)).toBe(true) }
    for (const one of start.payment!.filter((each) => each.given !== undefined)) expect(one.given).toBeGreaterThanOrEqual(inDrawer(one))
    expect(start.order!.filter((one) => one.drawer).every((one) => start.drawer!.some((each) => each.id === one.drawer))).toBe(true)
  })
  it('nothing happens after now, before the year or in the wrong order', () => {
    for (const all of [start.trip!, start.batch!, start.order!, start.bill!, start.message!, start.deed!, start.buy!, start.turn!, start.thread!, start.call!, start.letter!, start.entry!]) for (const one of all) expect(one.at <= year.now && one.at >= year.start).toBe(true)
    for (const one of start.order!) { const at = one.steps.map((step) => step.at); expect(at).toEqual([...at].sort((a, z) => a - z)); expect(at.at(-1) ?? one.at).toBeLessThanOrEqual(year.now); expect(one.steps.at(-1)?.to ?? 'draft').toBe(one.state) }
  })
  it('every batch in stock was bought, as many as the purchase says, and what we owe is what they asked for or have still to ask', () => {
    const buys = start.buy!, came = buys.filter((one) => one.state === 'in'), asks = asksBy(start.bill!.filter((one) => !one.offset)), against = asksBy(start.bill!.filter((one) => one.offset)), off = (id: string) => add(against.get(id) ?? [], (one) => one.amount), today = dayOf(year.now), first = new Set(start.batch!.filter((one) => one.at === year.start).map((one) => one.id))
    expect(buys.length).toBeGreaterThan(60); expect(new Set(buys.map((one) => one.from)).size).toBe(12); expect(unique(buys.map((one) => one.number))).toBe(true)
    for (const state of ['draft', 'in', 'off']) expect([state, buys.some((one) => one.state === state)]).toEqual([state, true])
    const bought = new Map(came.flatMap((one) => one.lines.map((line) => [line.batch, { one, line }] as const)))
    // One thing may have come without a price on its paper.
    const blank = came.flatMap((one) => one.lines.filter((line) => line.price === undefined)); expect(blank.length).toBeLessThan(2); expect(blank.map((line) => start.batch!.find((one) => one.id === line.batch)?.cents)).toEqual(blank.map(() => undefined))
    // A piece sold as it is lies in a batch of its own, taken out of one that was bought.
    const apart = new Set((start.piece ?? []).flatMap((one) => (one.own ? [one.batch] : []))), out = start.trip!.filter((trip) => trip.do === 'in' && !trip.order && trip.n < 0)
    expect(add(start.trip!.filter((trip) => apart.has(trip.batch!) && trip.do === 'in'), (trip) => trip.n)).toBe(-add(out, (trip) => trip.n))
    // What the workshop made came out of its own parts.
    const made = new Set(start.make!.flatMap((one) => one.batch ?? [])); expect(made.size).toBe(1)
    for (const one of start.batch!) if (!first.has(one.id) && !apart.has(one.id) && !made.has(one.id)) { const from = bought.get(one.id); expect([one.id, from?.line.stock, from?.line.price === undefined ? 'blank' : Number.isSafeInteger(from.line.price) && from.line.price > 0]).toEqual([one.id, one.row, blank.includes(from!.line) ? 'blank' : true]); expect([one.id, add(start.trip!.filter((trip) => trip.batch === one.id && trip.do === 'in' && !trip.order && trip.n > 0), (trip) => trip.n)]).toEqual([one.id, from!.line.count]) }
    for (const one of buys) { expect(!!box.one('row', one.from)).toBe(true); if (one.state !== 'in') expect([one.number, one.lines.some((line) => line.batch), one.bill]).toEqual([one.number, false, undefined]) }
    for (const one of buys.filter((each) => each.order)) expect([one.number, !!box.one('order', one.order)]).toEqual([one.number, true])
    // A bill of theirs is what the purchase came to; one with no bill yet came in the last few days. What was set against what they owe us is no bill of theirs.
    for (const one of came) { const mine = asks.get(one.id) ?? []; if (mine.length) expect([one.number, mine.map((each) => each.amount)]).toEqual([one.number, [cameTo(one).all]]); else expect(one.day >= dayOf(midnight(year.now, -5))).toBe(true) }
    const owed = add(came, (one) => owedOn(one, [...(asks.get(one.id) ?? []), ...(against.get(one.id) ?? [])], today).owes), asked = add(start.bill!.filter((one) => one.way === 'out' && one.state === 'sent' && one.lines.some((line) => line.buy)), (one) => billSum(one).all), still = add(came.filter((one) => !asks.has(one.id)), (one) => cameTo(one).all - off(one.id))
    for (const id of against.keys()) { const one = came.find((each) => each.id === id); expect([id, !!one, asks.has(id), off(id) <= cameTo(one!).all]).toEqual([id, true, false, true]) }
    expect(owed).toBe(asked + still); expect(asked).toBeGreaterThan(0)
  })
  it('the bank and the books agree up to the first line that waits, and after it only by what waits', () => {
    const world = { all: <K extends keyof Start & 'bill'>(of: K) => box.all(of) } as never, lines = linesOf(box), booked = lines.filter((one) => one.did), open = lines.filter((one) => !one.did)
    expect(start.account).toHaveLength(2); expect(open.length).toBeGreaterThanOrEqual(8); expect(open.length).toBeLessThanOrEqual(17); expect(open.filter((one) => one.fed)).toHaveLength(3); expect(booked.length).toBeGreaterThan(open.length * 2)
    expect(wrongLine(world, booked.map((one) => ({ of: 'entry' as const, item: one.id, was: { ...one, did: undefined }, now: one })))).toBeUndefined(); expect(booked.every((one) => isDone(box, one))).toBe(true); expect(waiting(box).length).toBeGreaterThan(5)
    for (const account of start.account!) {
      const mine = linesOf(box, account.id), first = mine.find((one) => !one.did)!.on, last = mine.at(-1)!.on; let left = account.opens!.cents
      for (const one of mine) { left += one.cents; expect([one.id, one.after, left > 0]).toEqual([one.id, left, true]) }
      expect(start.statement!.findLast((one) => one.account === account.id && !one.platform)!.closes!.cents).toBe(left)
      for (let day = account.opens!.on; day < first; day = dayOf(midnight(new Date(`${day}T12:00`).getTime(), 1))) { const said = proofOf(box, account, day); expect([account.id, day, said.because.filter((one) => one.why !== 'way' || one.of !== 'drawer')]).toEqual([account.id, day, []]); expect(said.diff).toBe(add(said.because, (one) => one.cents)) }
      // Beside them stand the transfers somebody let through, for which the bank shows no line, and the bags of cash it has not counted yet.
      // Up to the evening of the last file: what the bank said by itself today stands beside a day that is not over.
      const seen = mine.filter((one) => !one.fed), now = proofOf(box, account, seen.at(-1)!.on), past = start.odd!.filter((one) => one.on.of === 'payment' && account.id === 'bk-main').map((one) => one.on.id), why = (kind: string) => now.because.filter((one) => one.why === kind)
      expect(why('absent').map((one) => 'id' in one && one.id).sort()).toEqual(past.sort()); expect(why('way').every((one) => 'of' in one && one.of === 'drawer')).toBe(true); expect(add(why('open'), (one) => one.cents)).toBe(add(seen.filter((one) => !one.did), (one) => one.cents)); expect(now.diff).toBe(add(now.because, (one) => one.cents))
    }
  })
  it('what lies around it points at things that are there', () => {
    const is = (kind: 'row' | 'order' | 'bill' | 'batch' | 'trip', id: string | undefined) => expect([kind, id, !!box.one(kind, id)]).toEqual([kind, id, true])
    expect(around.supply).toHaveLength(12); expect(unique(around.supply.flatMap((one) => one.lines.map((line) => `${one.seller} ${line.code}`)))).toBe(true)
    for (const one of around.supply) { is('row', one.seller); expect(one.changes.every((each) => one.lines.some((line) => line.code === each.code))).toBe(true); expect(one.lines.some((line) => !around.pair.some((pair) => pair.seller === one.seller && pair.code === line.code))).toBe(true) }
    // This morning: one list came a third as long and waits, and one has six new lines that are four products.
    const held = around.supply.filter((one) => one.held); expect(held.map((one) => strange(one.lines, one.held!.lines).map((each) => each.what))).toEqual([['few']])
    const fresh = around.supply.flatMap((one) => one.lines.filter((line) => one.changes.some((each) => each.what === 'new' && each.code === line.code))); expect([fresh.length, new Set(fresh.map((one) => one.of ?? one.code)).size]).toEqual([6, 4])
    for (const one of around.pair) { expect(one.id).toBe(pairId(one.seller, one.code)); /* or a second word about it starts another pair, and the first is lost */ is('row', one.seller); is('row', one.steps[0]!.row); expect(around.supply.some((list) => list.seller === one.seller && list.lines.some((line) => line.code === one.code))).toBe(true) }
    // A slip says what the trips say: what was carried, and by how much a count was off.
    for (const one of around.slip) { for (const line of one.lines) is('row', line.row); expect([one.id, one.lines.length > 0 && unique(one.lines.map((line) => line.row))]).toEqual([one.id, true]) }
    expect(unique(around.slip.map((one) => one.number))).toBe(true); expect(new Set(around.slip.map((one) => `${one.do} ${one.state}`)).size).toBe(5)
    expect(add(around.slip.filter((one) => one.do === 'carry' && one.state === 'done').flatMap((one) => one.lines), (line) => line.n)).toBe(add(start.trip!.filter((one) => one.do === 'move'), (one) => one.n))
    // A price they changed is what the last purchase cost, and what they ask now.
    for (const list of around.supply) for (const one of list.changes) if (one.what === 'price') expect(list.lines.find((line) => line.code === one.code)!.price).toBe(one.now)
    for (const one of around.quotes) { is('row', one.row); if (one.order) is('order', one.order); for (const line of one.lines) is('row', line.product) }
    expect([around.quotes.length, around.copies.length, around.channels.length, around.counts.length]).toEqual([14, 16, 4, 2])
    for (const one of around.copies) is('row', one.product); for (const one of [...around.carries.flatMap((each) => each.trips), ...around.counts.flatMap((each) => each.lines.flatMap((line) => line.trip ?? []))]) is('trip', one)
    expect(around.counts.flatMap((one) => one.lines).filter((line) => line.trip).map((line) => line.found! - line.said).sort()).toEqual([-1, 1])
  })
  it('customers write, are rung and get papers about what is really there', () => {
    const numbers = new Set([...start.order!, ...start.bill!, ...start.buy!].map((one) => one.number)), named = (words: string) => words.match(/\b(?:INV-|[TWMP])\d{3,}\b/g) ?? [], digits = (row: string | undefined) => String(box.one('row', row)?.values.phone ?? '').replace(/\D/g, '')
    expect(start.thread!.length).toBeGreaterThanOrEqual(6); expect(start.turn!.flatMap((one) => named(one.words)).length).toBeGreaterThan(4)
    for (const words of [...start.turn!.map((one) => one.words), ...start.deed!.flatMap((one) => [one.why ?? '', ...one.changes.map((each) => (each.of === 'turn' ? (each.now as { words: string }).words : ''))])]) for (const number of named(words)) expect([number, numbers.has(number)]).toEqual([number, true])
    for (const one of start.thread!) { const mine = start.turn!.filter((turn) => turn.thread === one.id); expect([one.id, one.at]).toEqual([one.id, mine.at(-1)!.at]); expect(mine.every((turn, n) => !n || turn.at > mine[n - 1]!.at)).toBe(true); if (one.row) expect(one.who.phone).toBe(digits(one.row)) }
    for (const one of start.call!) expect([one.id, start.bill!.some((bill) => bill.row === one.to && bill.state === 'sent')]).toEqual([one.id, true])
    expect(everyDue(box, year.now).length).toBeGreaterThan(3)
    // Whoever opens it is the owner: there has to be somebody for them to ring.
    if (everyDue(box, year.now).some((one) => one.why === 'word')) expect(everyDue(box, year.now).some((one) => one.whose === 'nora')).toBe(true)
    const letters = start.letter!; expect(letters.length).toBeGreaterThanOrEqual(6); expect(unique(letters.map((one) => one.key))).toBe(true); expect([letters.some((one) => one.opened), letters.some((one) => !one.opened), letters.some((one) => one.signed)]).toEqual([true, true, true])
    for (const one of letters) { expect([one.id, !!box.one(one.on.of, one.on.id), one.hash === sealOf(one.sheet), KEY.test(one.key)]).toEqual([one.id, true, true, true]) }
    const web = start.row!.filter((one) => one.table === 'products' && one.values[box.one('table', 'products')!.sell!.online!] !== false); expect(web.length).toBeGreaterThan(380); expect(web.length).toBeLessThan(441); expect(start.site![0]).toMatchObject({ kind: 'shop', on: true })
  })
  it('counts and loads stand on slips, and what they moved names the slip it stands on', () => {
    const slips = start.slip!, trips = start.trip!, stores = new Set(start.house![0]!.stores!.map((one) => one.id)); expect(slips.filter((one) => one.do === 'carry').length).toBeGreaterThan(2); expect(slips.filter((one) => one.do === 'count').map((one) => one.state)).toEqual(['done', 'draft']); expect(unique(slips.map((one) => one.number))).toBe(true)
    for (const one of slips) { expect([one.id, stores.has(one.store), one.do !== 'carry' || stores.has(one.to!), one.lines.length > 0, one.lines.every((line) => line.words !== '')]).toEqual([one.id, true, true, true, true]); if (one.do === 'carry') { const n = new Map<string, number>(); for (const trip of trips) if (trip.order === one.id) n.set(trip.row, (n.get(trip.row) ?? 0) + trip.n); expect([...n].sort()).toEqual(one.state === 'done' ? one.lines.map((line) => [line.row, line.n]).sort() : []) } }
  })
  it('only what this workspace knows is put into it', () => { for (const kind of Object.keys(start)) expect([...KINDS, 'steps']).toContain(kind) })
  it('what waits for a yes can still be said yes to, and needs one', () => {
    const waits = start.deed!.filter((one) => one.state === 'asks'); expect(waits.length).toBeGreaterThanOrEqual(3)
    for (const deed of waits) { expect([deed.id, isFresh(box, deed)]).toEqual([deed.id, true]); for (const id of deed.gates ?? []) expect([deed.id, meets(box, box.one('gate', id)!, deed.changes[0]!)]).toEqual([deed.id, true]) }
  })
})

it('the same seed and day give the same year, and another seed another', () => {
  const make = (seed: number) => JSON.stringify(yearOf({ now: new Date(2026, 8, 3, 14).getTime(), seed, currency: 'USD', lang: 'en', goods }).held)
  expect(make(3)).toBe(make(3)); expect(make(3)).not.toBe(make(4))
})
it('it grows: more orders are more orders, and still nothing is sold that is not there', async () => {
  const { year } = await shopYear({ orders: 2500, now: new Date(2026, 8, 3, 14).getTime() }), left = new Map<string, number>()
  for (const one of year.held.trip) if (one.do !== 'move' && one.do !== 'keep') left.set(one.row, (left.get(one.row) ?? 0) + (one.do === 'out' ? -one.n : one.n))
  expect(year.held.order.length).toBeGreaterThan(2400); expect(Math.min(...left.values())).toBeGreaterThanOrEqual(0)
})
it('each product has a photo we know the source of, and words in both languages', () => {
  const all = goods.flatMap((one) => one.colours.map((colour) => `${one.id}-${colour}`))
  expect(all).toHaveLength(451); expect(unique(all)).toBe(true); expect([...photos.map(([id]) => id), ...drawn].sort()).toEqual([...all].sort())
  for (const one of goods) { expect(one.name.every(Boolean) && one.say.every(Boolean) && one.name[0] !== one.name[1] && !!GROUPS[one.group] && !!LINES[one.line] && one.made.every((each) => !!MADE[each]) && one.colours.every((each) => !!COLOURS[each])).toBe(true) }
})
it('without an address for the pictures there are none, and with one each row has its own', async () => {
  const pictures = async (at?: string) => (await shop({ now: new Date(2026, 8, 3, 14).getTime(), ...(at ? { pictures: at } : {}) })).row!.filter((one) => one.table === 'products').map((one) => [one.values.picture].flat()[0])
  expect(new Set(await pictures())).toEqual(new Set([''])); const some = await pictures('https://pictures.example/shop'); expect(new Set(some).size).toBe(452); expect(some[0]).toMatch(/^https:\/\/pictures\.example\/shop\/[a-z0-9-]+-800\.webp$/)
})
