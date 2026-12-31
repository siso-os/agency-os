// A parcel from being made to being there, or back: no step back, nothing collected twice, a number for one parcel only, what a carrier holds and until when it can
// be claimed, and goods that come back once for each time they went out. The two carriers are asked over a pretend line.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import type { Parcel, ParcelState } from '../workspace/src/base/model.ts'
import { chase } from '../workspace/src/debts/acts.ts'
import { ask as askLine, best, makeOnce, Refused, Unsure, type Ask, type Post } from '../workspace/src/deliver/carriers/adapter.ts'
import { easypost } from '../workspace/src/deliver/carriers/easypost.ts'
import { ghn, GHN_SAYS } from '../workspace/src/deliver/carriers/ghn.ts'
import { callOff, code, make, mayGo, mayMake, move, pack, receive } from '../workspace/src/deliver/acts.ts'
import { backOf, tasksOf } from '../workspace/src/deliver/day.ts'
import { daysIn, heldBy, holders, isDue, levelOf } from '../workspace/src/deliver/held.ts'
import { carriersOf, mayMove, STATES, trackOf, wrongParcel } from '../workspace/src/deliver/parcel.ts'
import { bring, pay } from '../workspace/src/order-rules/acts.ts'
import { tillOf } from '../workspace/src/order-rules/pay.ts'
import { takeBack } from '../workspace/src/order-rules/sales.ts'
import { CARRIERS, isParcel, left, shop, sold } from './workspace-deliver-kit.ts'

const TODAY = '2027-03-10'
const on = (day: string) => vi.setSystemTime(new Date(`${day}T10:00:00`))
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date(`${TODAY}T10:00:00`) }) })

describe('the way of a parcel', () => {
  it('goes on, may skip a step, and never back or out of its end', () => {
    const goes = STATES.flatMap((from) => STATES.filter((to) => mayMove(from, to)).map((to) => `${from}>${to}`))
    expect(goes).toEqual(['made>taken', 'made>out', 'made>over', 'made>off', 'taken>out', 'taken>over', 'taken>back', 'out>over', 'out>back'])
  })
  it('collects what is still to be paid and never more; one that is paid collects nothing', () => {
    const { box } = shop(), one = sold(box)
    expect(mayMake(box, one.id, { carrier: 'swift', cod: 2401 })).toBe('much'); expect(mayMake(box, one.id, { carrier: 'swift', cod: -1 })).toBe('much'); expect(mayMake(box, one.id, { carrier: 'swift', cod: 2400 })).toBeUndefined()
  })
  it('is made for an order that stands, with a name, a place and a carrier of ours, and only once', () => {
    const { box } = shop(), one = sold(box), draft = sold(box, { state: 'draft' }), bareOne = sold(box, { place: '' })
    expect([mayMake(box, draft.id, { carrier: 'own' }), mayMake(box, bareOne.id, { carrier: 'own' }), mayMake(box, one.id, { carrier: 'own', name: ' ' }), mayMake(box, one.id, { carrier: 'other' }), mayMake(box, 'none', { carrier: 'own' })]).toEqual(['closed', 'place', 'name', 'gone', 'gone'])
    expect(isParcel(make(box, one.id, { carrier: 'own' })).number).toBe(`${one.number}-1`); expect(make(box, one.id, { carrier: 'own' })).toBe('alive')
  })
  it('handed over: the order has left the shelf and what they collect is on its way to us', async () => {
    const { box, no } = shop(), one = sold(box), parcel = isParcel(make(box, one.id, { carrier: 'swift', cod: 2400 })); expect(left(box)).toBe(40)
    expect(pack(box, parcel.id)).toBeUndefined(); expect(box.one('order', one.id)!.state).toBe('ready'); expect(pack(box, parcel.id)).toBe('road')
    expect(move(box, parcel.id, 'taken', { code: 'SW-90001' })).toBeUndefined()
    expect(box.one('order', one.id)!.state).toBe('over'); expect(left(box)).toBe(38); expect(box.all('transit')).toMatchObject([{ how: 'carrier', cents: 2400, holder: 'Swift Post', code: 'SW-90001', order: one.id }])
    expect(move(box, parcel.id, 'out')).toBeUndefined(); expect(move(box, parcel.id, 'over')).toBeUndefined(); expect(left(box)).toBe(38); expect(box.all('transit')).toHaveLength(1); expect(move(box, parcel.id, 'back')).toBe('road')
    await box.settled(); expect(no).toEqual([])
  })
  it('a day that is still to come, or before the parcel was made, is refused', () => {
    const { box } = shop(), parcel = isParcel(make(box, sold(box).id, { carrier: 'swift' }))
    expect(mayGo(box, parcel.id, 'taken', { on: '2027-03-11' })).toBe('ahead'); expect(mayGo(box, parcel.id, 'taken', { on: '2027-03-09' })).toBe('before'); expect(mayGo(box, parcel.id, 'taken', { on: TODAY })).toBeUndefined()
  })
  it('a number is one parcel\'s, looks like a number, and stays once it left', () => {
    const { box } = shop(), a = isParcel(make(box, sold(box).id, { carrier: 'swift' })), b = isParcel(make(box, sold(box).id, { carrier: 'swift' }))
    expect(code(box, a.id, 'ab')).toBe('code'); expect(code(box, a.id, 'SW-1111')).toBeUndefined(); expect(code(box, b.id, 'SW-1111')).toBe('taken'); expect(code(box, a.id, 'SW-2222')).toBeUndefined()
    move(box, a.id, 'taken'); expect(code(box, a.id, 'SW-3333')).toBe('coded'); expect(mayGo(box, a.id, 'over', { code: 'SW-3333' })).toBe('coded')
  })
  it('called off before it left, another can be made; called off after, never', () => {
    const { box } = shop(), one = sold(box), a = isParcel(make(box, one.id, { carrier: 'swift', cod: 2400 })); expect(callOff(box, a.id, 'Wrong size')).toBeUndefined(); expect(box.all('transit')).toHaveLength(0); expect(left(box)).toBe(40)
    const b = isParcel(make(box, one.id, { carrier: 'own' })); expect(b.number).toBe(`${one.number}-2`); move(box, b.id, 'out'); expect(callOff(box, b.id)).toBe('road')
  })
  it('an order that was called off sends nothing', () => { const { box } = shop(), one = sold(box), a = isParcel(make(box, one.id, { carrier: 'own' })); bring(box, one.id, 'cancelled'); expect(mayGo(box, a.id, 'out')).toBe('closed') })
  it('our own driver is there from the start, and only a safe address is followed', () => {
    expect(carriersOf(undefined).map((one) => one.id)).toEqual(['own']); expect(trackOf(CARRIERS[1]!, 'SW 1/2')).toBe('https://swift.example/t/SW%201%2F2')
    expect([trackOf(CARRIERS[0]!, 'X'), trackOf({ track: 'javascript:alert({code})' }, 'X'), trackOf(CARRIERS[1]!, undefined)]).toEqual([undefined, undefined, undefined])
  })
  it('what happened cannot be written again, nor in another name', () => {
    const { box } = shop(), one = isParcel(make(box, sold(box).id, { carrier: 'swift', cod: 1000 })); move(box, one.id, 'taken'); const was = box.one('parcel', one.id)!, step = (to: ParcelState, by = box.me) => ({ id: 'x', to, on: TODAY, from: 'hand' as const, by, at: 1 })
    const tries: Partial<Parcel>[] = [{ cod: 900 }, { carrier: 'own' }, { order: 'else' }, { state: 'made' }, { steps: was.steps.slice(1) }, { state: 'over' }, { steps: [...was.steps, step('made')], state: 'made' }]
    for (const now of tries) expect(wrongParcel(was, { ...was, ...now }, box.me), JSON.stringify(now)).toBe('fixed')
    expect(wrongParcel(was, null, box.me)).toBe('fixed'); expect(wrongParcel(was, { ...was, state: 'over', steps: [...was.steps, step('over', 'bob')] }, box.me)).toBe('name'); expect(wrongParcel(was, { ...was, state: 'over', steps: [...was.steps, step('over')] }, box.me)).toBeUndefined()
  })
})

it('an order for a thing that is only counted is kept, let go and taken off the shelf, and the server takes all of it', async () => { const { box, no } = shop(); sold(box, { state: 'over' }); const other = sold(box); bring(box, other.id, 'cancelled'); await box.settled(); expect(no).toEqual([]); expect(left(box)).toBe(38) })

describe('the day', () => {
  it('says the next thing for each order: make, pack, hand over; what is late first', () => {
    const { box } = shop(), a = sold(box, { day: '2027-03-12' }), b = sold(box, { day: '2027-03-09' }), c = sold(box), d = sold(box); sold(box, { place: '' }); sold(box, { state: 'draft' })
    make(box, c.id, { carrier: 'own' }); const parcel = isParcel(make(box, d.id, { carrier: 'own' })); pack(box, parcel.id)
    expect(tasksOf(box, TODAY).map((one) => [one.order.number, one.do, one.late, one.ahead])).toEqual([[b.number, 'make', true, false], [a.number, 'make', false, true], [c.number, 'pack', false, false], [d.number, 'hand', false, false]])
    move(box, parcel.id, 'out'); expect(tasksOf(box, TODAY).map((one) => one.order.id)).not.toContain(d.id)
  })
})

describe('money a carrier holds', () => {
  const sent = (cod = 2400, went = '2027-03-01', over = '2027-03-02') => { const kit = shop(), { box } = kit; on(went); const one = sold(box), parcel = isParcel(make(box, one.id, { carrier: 'swift', cod })); move(box, parcel.id, 'taken'); on(over); move(box, parcel.id, 'over'); on(TODAY); return { ...kit, one, parcel } }
  it('the day before the last is in time, the last day is the last, the day after is past', () => { expect([3, 4, 5].map((days) => levelOf(days, 4))).toEqual(['fine', 'last', 'past']); expect([5, '9', 0, 61, 'x', undefined].map(daysIn)).toEqual([5, 9, 7, 7, 7, 7]) })
  it('is due from its last day on, and a day somebody chose to ask again decides once there is one', () => expect([isDue('fine', undefined, TODAY), isDue('last', undefined, TODAY), isDue('past', '2027-03-12', TODAY), isDue('fine', TODAY, TODAY)]).toEqual([false, true, false, true]))
  it('waits from the day it was handed to them, and not before', () => {
    const { box, parcel } = sent(), [held] = heldBy(box, TODAY); expect(held).toMatchObject({ left: 2400, since: '2027-03-02', days: 8, by: '2027-03-09', level: 'past', due: true, parcel: { id: parcel.id } }); expect(holders([held!], 'GBP')).toMatchObject([{ many: 1, left: 2400, oldest: '2027-03-02', past: 1, due: 1 }])
    const other = isParcel(make(box, sold(box).id, { carrier: 'swift', cod: 100 })); move(box, other.id, 'taken'); expect(heldBy(box, TODAY)).toHaveLength(1)
  })
  it('each time somebody asks is one more line, and the server takes none away', async () => {
    const { box, no } = sent(), [held] = heldBy(box, TODAY); chase(box, held!.transit.id, 'phone', 'On Friday', '2027-03-12'); expect(heldBy(box, TODAY)[0]).toMatchObject({ due: false }); chase(box, held!.transit.id, 'app', ''); await box.settled(); expect(no).toEqual([]); expect(box.one('transit', held!.transit.id)!.chased).toHaveLength(2)
    box.patch('transit', held!.transit.id, { chased: [] }); await box.settled(); expect(no).toHaveLength(1)
  })
})

describe('what comes back', () => {
  const returned = (cod = 2400) => { const kit = shop(), { box } = kit, one = sold(box), parcel = isParcel(make(box, one.id, { carrier: 'swift', cod })); move(box, parcel.id, 'taken', { code: 'SW-7001' }); move(box, parcel.id, 'back'); return { ...kit, one, parcel } }
  it('is one job for the store, however often the carrier says so', () => { const { box, parcel } = returned(); expect(move(box, parcel.id, 'back')).toBe('road'); expect(backOf(box).map((one) => one.id)).toEqual([parcel.id]) })
  it('whole, it is on the shelf again and the carrier holds nothing', async () => {
    const { box, parcel, one, no } = returned(); expect(left(box)).toBe(38)
    // What comes back needs a second person who could say yes to it.
    box.put('person', { id: 'olga', name: 'Olga', role: '', team: '', email: '', access: 'member' }); expect(receive(box, parcel.id, { how: 'whole', then: 'shelf' })).toBeUndefined(); expect(left(box)).toBe(40); expect(box.one('order', one.id)!.back).toHaveLength(1); expect(box.all('transit')[0]!.off).toBeTruthy(); expect(tillOf(box).order(box.one('order', one.id)!).owes).toBe(0)
    expect(receive(box, parcel.id, { how: 'whole', then: 'shelf' })).toBe('answered'); expect(backOf(box)).toEqual([]); await box.settled(); expect(no).toEqual([])
  })
  it('damaged needs a word, and stays off the shelf', () => { const { box, parcel } = returned(); expect(receive(box, parcel.id, { how: 'broken', then: 'shelf' })).toBe('why'); expect(receive(box, parcel.id, { how: 'broken', then: 'shelf', why: 'Cracked' })).toBeUndefined(); expect(left(box)).toBe(38) })
  it('sent again and back again is a second job, and the money is only held once', async () => {
    const { box, parcel, one, no } = returned(); receive(box, parcel.id, { how: 'whole', then: 'again' }); expect(tasksOf(box, TODAY)).toMatchObject([{ do: 'make', order: { id: one.id } }])
    const next = isParcel(make(box, one.id, { carrier: 'swift', cod: 2400 })); expect(next.number).toBe(`${one.number}-2`); expect(move(box, next.id, 'taken')).toBeUndefined(); expect(left(box)).toBe(38); expect(box.all('transit').filter((each) => !each.off)).toHaveLength(1)
    move(box, next.id, 'back'); expect(backOf(box).map((each) => each.id)).toEqual([next.id]); await box.settled(); expect(no).toEqual([])
  })
})

// ---- the carriers, over a pretend line

type Said = { status?: number; body?: unknown; cut?: boolean }
const line = (says: (path: string, body: Record<string, never>) => Said) => { const calls: { url: string; method: string; headers: Record<string, string>; body: Record<string, never> }[] = [], post: Post = async (url, { method, headers, body }) => { const read = body ? (JSON.parse(body) as Record<string, never>) : ({} as Record<string, never>); calls.push({ url, method, headers, body: read }); const { status = 200, body: back, cut } = says(new URL(url).pathname, read); if (cut) throw new TypeError('cut'); return { ok: status < 400, status, text: async () => (typeof back === 'string' ? back : JSON.stringify(back)) } }; return { calls, post } }
const wants = (more: Partial<Ask> = {}): Ask => ({ number: '1001-1', to: { name: 'Lan Vo', phone: '0900000001', place: '12 Song Street', code: '1452:21012', city: 'Leeds', zip: 'LS1 1AA', country: 'GB' }, from: { name: 'Shop', place: '1 Yard', city: 'York', zip: 'YO1 1AA', country: 'GB' }, cod: 450_000, worth: 450_000, currency: 'VND', grams: 800, lines: [{ words: 'Mug', count: 2 }], ...more })

describe('a customer brings something back', () => {
  const paid = (row?: string) => { const kit = shop(), one = sold(kit.box, { state: 'over', ...(row ? { row } : {}) }); pay(kit.box, { order: one.id, way: 'cash', amount: 2400 }); return { ...kit, one, line: one.lines[0]!.id, pot: () => tillOf(kit.box).order(kit.box.one('order', one.id)!) } }
  it.each(['cash', 'transfer'] as const)('and gets the money back: %s', (way) => { const { box, one, line, pot } = paid(); expect(takeBack(box, one.id, [{ line, count: 1 }], { why: 'Broken', way, shelf: false })).toBeUndefined(); expect(pot().entries.at(-1)).toMatchObject({ dir: 'back', way, amount: 1200 }); expect(pot()).toMatchObject({ spare: 0, owes: 0 }) })
  it('and leaves it with us for the next order: nothing is paid out, and it stands to their name', () => { const { box, no, one, line, pot } = paid('mug'); expect(takeBack(box, one.id, [{ line, count: 1 }], { why: 'Broken', way: 'credit', shelf: false })).toBeUndefined(); expect(pot().entries).toHaveLength(1); expect(pot().spare).toBe(1200); expect(box.one('order', one.id)!.back![0]!.credit).toBe(1200); expect(no).toEqual([]) })
  it('but nothing is kept for somebody we do not know', () => { const { box, one, line, pot } = paid(); expect(takeBack(box, one.id, [{ line, count: 1 }], { why: 'Broken', way: 'credit', shelf: false })).toBe('nobody'); expect(pot().spare).toBe(0) })
  it('never more than was sold less what came back before', () => { const { box, one, line } = paid(); expect(takeBack(box, one.id, [{ line, count: 3 }], { why: 'x', way: 'cash', shelf: true })).toBe('count'); takeBack(box, one.id, [{ line, count: 1 }], { why: 'x', way: 'cash', shelf: true }); expect(takeBack(box, one.id, [{ line, count: 2 }], { why: 'x', way: 'cash', shelf: true })).toBe('count'); expect(takeBack(box, one.id, [{ line, count: 1 }], { why: 'x', way: 'cash', shelf: true })).toBeUndefined() })
})

describe('the made-up shop', () => {
  it('has parcels that could have been: each on an order that is there, its number once, and money held for what is missing', async () => {
    vi.useRealTimers()
    const { shop: open } = await import('../workspace/src/sample/shop/open.ts'), { Box: Real } = await import('../workspace/src/base/box.ts'), { memorySource } = await import('../workspace/src/base/browser.ts')
    for (const lang of ['en', 'vi'] as const) {
      const now = new Date(2027, 2, 10, 14).getTime(), start = await open({ now, house: { lang, currency: lang === 'vi' ? 'VND' : 'USD' } }), box = new Real(memorySource(), start), all = box.all('parcel')
      expect(all.length).toBeGreaterThan(12); expect(new Set(all.map((one) => one.number)).size).toBe(all.length); expect(all.every((one) => box.one('order', one.order) && one.steps.every((step, n) => step.at <= now && step.at >= (one.steps[n - 1]?.at ?? 0)))).toBe(true)
      const tasks = tasksOf(box, '2027-03-10'), money = heldBy(box, '2027-03-10'); expect(new Set(tasks.filter((one) => !one.ahead).map((one) => one.do))).toEqual(new Set(['make', 'pack', 'hand'])); expect(money.length).toBeGreaterThan(3); expect(money.every((one) => one.left === one.parcel.cod)).toBe(true); expect(backOf(box)).toHaveLength(1)
    }
  }, 30_000)
})

describe('GHN', () => {
  const by = (says: (path: string, body: Record<string, never>) => Said) => { const { calls, post } = line(says); return { calls, one: ghn({ token: 'pretend', shop: '77', post, base: 'https://ghn.example/api' }) } }
  it('says the price and the day, by district and ward, with its two headers', async () => {
    const { calls, one } = by((path) => (path.endsWith('/fee') ? { body: { code: 200, data: { total: 31_900 } } } : { body: { code: 200, data: { leadtime: 1_804_896_000 } } }))
    expect(await one.price(wants())).toEqual({ cents: 31_900, currency: 'VND', by: '2027-03-13' }); expect(calls[0]).toMatchObject({ headers: { Token: 'pretend', ShopId: '77' }, body: { to_district_id: 1452, to_ward_code: '21012', cod_value: 450_000, weight: 800, service_type_id: 2 } })
  })
  it('insures no more than it may, and the price stands when it does not say the day', async () => { const { calls, one } = by((path) => (path.endsWith('/fee') ? { body: { code: 200, data: { total: 1 } } } : { status: 500, body: '' })); expect(await one.price(wants({ worth: 9_000_000 }))).toEqual({ cents: 1, currency: 'VND' }); expect(calls[0]!.body).toMatchObject({ insurance_value: 5_000_000 }) })
  it('makes it under our number, and we pay unless they do', async () => {
    const { calls, one } = by(() => ({ body: { code: 200, data: { order_code: 'GX77', total_fee: 31_900, expected_delivery_time: '2027-03-13T16:00:00Z' } } })); expect(await one.make(wants())).toEqual({ code: 'GX77', id: 'GX77', fee: 31_900, by: '2027-03-13' }); await one.make(wants({ theyPay: true })); expect(calls.map((each) => each.body)).toMatchObject([{ client_order_code: '1001-1', payment_type_id: 1, cod_amount: 450_000 }, { payment_type_id: 2 }])
  })
  it('a no is a no in its words; a line that breaks while making is not', async () => {
    await expect(by(() => ({ status: 400, body: { code: 400, message: 'Ward is wrong' } })).one.make(wants())).rejects.toMatchObject({ message: 'Ward is wrong' }); await expect(by(() => ({ cut: true })).one.make(wants())).rejects.toBeInstanceOf(Unsure); await expect(by(() => ({ cut: true })).one.ask('GX77')).rejects.toBeInstanceOf(Refused)
    await expect(by(() => ({})).one.price(wants({ currency: 'GBP' }))).rejects.toBeInstanceOf(Refused); await expect(by(() => ({})).one.price(wants({ to: { name: 'A', place: 'B' } }))).rejects.toThrow('ward')
  })
  it('looks for it by our number before it makes a second one', async () => {
    let made = 0; const { one } = by((path) => { if (path.endsWith('/create')) { made += 1; return { cut: true } } return made ? { body: { code: 200, data: { order_code: 'GX78' } } } : { status: 400, body: { code: 400, message: 'Đơn hàng không tồn tại' } } })
    expect(await makeOnce(one, wants())).toMatchObject({ code: 'GX78' }); expect(await makeOnce(one, wants())).toMatchObject({ code: 'GX78' }); expect(made).toBe(1)
  })
  it('is asked, and called off; a word that is not in the table moves nothing', async () => {
    const says = (status: string) => by(() => ({ body: { code: 200, data: { status, log: [{ updated_date: '2027-03-09T08:00:00Z' }] } } })).one.ask('GX77'); expect(await says('delivered')).toEqual({ code: 'GX77', said: 'delivered', to: 'over', on: '2027-03-09' }); expect(await says('damage')).toEqual({ code: 'GX77', said: 'damage', on: '2027-03-09' }); expect(new Set(Object.values(GHN_SAYS)).size).toBe(6)
    await expect(by(() => ({ body: { code: 200, data: [{ order_code: 'GX77', result: false, message: 'Too late' }] } })).one.cancel('GX77')).rejects.toThrow('Too late'); await expect(by(() => ({ body: { code: 200, data: [{ order_code: 'GX77', result: true }] } })).one.cancel('GX77')).resolves.toBeUndefined()
  })
})

describe('EasyPost', () => {
  const RATES = [{ id: 'r1', rate: '8.20', currency: 'GBP', delivery_days: 1 }, { id: 'r2', rate: '5.05', currency: 'GBP', delivery_days: 3 }, { id: 'r3', rate: '1.00', currency: 'USD' }], pound = (more: Partial<Ask> = {}) => wants({ currency: 'GBP', cod: 2450, ...more })
  const by = (says: (path: string, body: Record<string, never>) => Said) => { const { calls, post } = line(says); return { calls, one: easypost({ key: 'pretend', post, base: 'https://easy.example/v2', now: () => Date.UTC(2027, 2, 10) }) } }
  it('takes the least of the prices in our money, weighs in ounces, and signs in with the key alone', async () => {
    const { calls, one } = by(() => ({ body: { id: 'shp_1', rates: RATES } })); expect(await one.price(pound())).toEqual({ cents: 505, currency: 'GBP', by: '2027-03-13' })
    expect(calls[0]).toMatchObject({ headers: { authorization: `Basic ${btoa('pretend:')}` }, body: { shipment: { reference: '1001-1', parcel: { weight: 28.2 }, options: { cod_amount: '24.50', cod_method: 'CASH', currency: 'GBP' } } } }); await expect(by(() => ({ body: { id: 'x', rates: [RATES[2]] } })).one.price(pound())).rejects.toBeInstanceOf(Refused)
  })
  it('buys the least one, and gives its number, price and label', async () => {
    const { calls, one } = by((path) => (path.endsWith('/buy') ? { body: { id: 'shp_1', tracking_code: 'EZ1000', selected_rate: RATES[1], postage_label: { label_url: 'https://easy.example/l.pdf' } } } : { body: { id: 'shp_1', rates: RATES } })); expect(await one.make(pound())).toEqual({ code: 'EZ1000', id: 'shp_1', fee: 505, label: 'https://easy.example/l.pdf' }); expect(calls[1]).toMatchObject({ url: 'https://easy.example/v2/shipments/shp_1/buy', body: { rate: { id: 'r2' } } })
  })
  it('one that was begun and never bought is not made', async () => { expect(await by(() => ({ body: { id: 'shp_1', tracking_code: null } })).one.find('1001-1')).toBeUndefined(); expect(await by(() => ({ status: 404, body: { error: { message: 'Not found' } } })).one.find('1001-1')).toBeUndefined(); await expect(by(() => ({ status: 401, body: { error: { message: 'Who?' } } })).one.find('1001-1')).rejects.toThrow('Who?') })
  it('is asked, and called off', async () => {
    const says = (status: string) => by(() => ({ body: { id: 'shp_1', tracking_code: 'EZ1000', tracker: { status, tracking_details: [{ datetime: '2027-03-09T08:00:00Z', message: 'Left the depot' }] } } })).one.ask('shp_1'); expect(await says('return_to_sender')).toEqual({ code: 'EZ1000', said: 'return_to_sender', to: 'back', on: '2027-03-09', why: 'Left the depot' }); expect(await says('failure')).not.toHaveProperty('to')
    await expect(by(() => ({ body: { refund_status: 'rejected' } })).one.cancel('shp_1')).rejects.toBeInstanceOf(Refused); await expect(by(() => ({ status: 502, body: '' })).one.cancel('shp_1')).rejects.toBeInstanceOf(Unsure)
  })
})

it('the cheapest and the soonest of those that answered; one that did not is neither', () => { const said = best([{ id: 'a', price: { cents: 5, currency: 'GBP', by: '2027-03-12' } }, { id: 'b', price: { cents: 5, currency: 'GBP' } }, { id: 'c', wrong: 'No' }, { id: 'd', price: { cents: 9, currency: 'GBP', by: '2027-03-11' } }]); expect([[...said.cheapest], [...said.soonest]]).toEqual([['a', 'b'], ['d']]) })
it('an answer nobody can read is a no, and not known when it was to do something', async () => { const { post } = line(() => ({ body: '<html>' })); await expect(askLine(post, 'https://x.example/a', { headers: {} })).rejects.toBeInstanceOf(Refused); await expect(askLine(post, 'https://x.example/a', { headers: {}, does: true })).rejects.toBeInstanceOf(Unsure) })
