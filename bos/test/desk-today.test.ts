import { bare } from '../workspace/src/bare.ts'
import { overview, overviewReader } from '../workspace/src/server/overview.ts'
import { setLocale } from '@siso-blocks/ui'
import { beforeEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { sample } from '../workspace/src/sample.ts'
import type { Deed, Order, Payment } from '../workspace/src/base/model.ts'
import { agoOf, apart, cameIn, changeOf, daysUntil, eyesOf, ordersNow, owedLate, shelfOf, sumOfDeed, takingsOf } from '../workspace/src/today/board.ts'
import { opensToday } from '../workspace/src/today/is.ts'
import { PARTS, sideRows, thumbRows, topRows } from '../workspace/src/shell/rows.ts'
import { dayKey } from '../workspace/src/fields/values.ts'

const now = new Date(2026, 2, 31, 11, 0).getTime(), at = (month: number, day: number, hour = 9) => new Date(2026, month - 1, day, hour).getTime()
const order = (id: string, when: number, price: number, part: Partial<Order> = {}): Order => ({ id, number: id, who: id, lines: [{ id: 'a', words: 'Mug', count: 1, price, tax: '0' }], currency: 'GBP', state: 'confirmed', steps: [{ id: `${id}s`, to: 'confirmed', by: 'me', at: when }], by: 'me', at: when, ...part })
const paid = (id: string, when: number, amount: number, part: Partial<Payment> = {}): Payment => ({ id, dir: 'in', way: 'card', for: 'rest', amount, currency: 'GBP', by: 'me', at: when, ...part })

beforeEach(() => { setLocale('en') })
describe('what was sold', () => {
  it('measures today against yesterday until the same hour, not the whole of it', () => {
    const all = [order('a', at(3, 31), 300), order('b', at(3, 30), 200), order('c', at(3, 30, 18), 900)], { sold, was } = takingsOf(all, 'GBP', now)
    expect([sold.cents, was.cents]).toEqual([300, 200])
    const week = takingsOf(all, 'GBP', now, 'week'); expect(week.course.map((one) => one.now)).toEqual([0, 0, 0, 0, 0, 1100, 1400]); expect(week.course.at(-1)!.at).toBe('2026-03-31'); expect(week.was.cents).toBe(0)
  })
  it('draws the day from the hour before the first sale, stops its own line where the clock stands, and lets the day before run on', () => {
    const { course } = takingsOf([order('a', at(3, 31), 300), order('d', at(3, 31, 10), 50), order('b', at(3, 30), 200), order('c', at(3, 30, 18), 900)], 'GBP', now)
    expect(course[0]).toEqual({ at: '8', now: 0, before: 0 }); expect(course.find((one) => one.at === '10')).toEqual({ at: '10', now: 350, before: 200 }); expect(course.find((one) => one.at === '11')!.now).toBe(350)
    expect(course.find((one) => one.at === '12')).toEqual({ at: '12', before: 200 }); expect(course.at(-1)).toEqual({ at: '19', before: 1100 })
  })
  it('says what brought in most, less what came back', () => {
    const line = (id: string, stock: string, count: number, price: number) => ({ id, words: stock, count, price, tax: '0', stock })
    const { best } = takingsOf([order('a', at(3, 31), 0, { lines: [line('x', 'mug', 4, 100), line('y', 'sofa', 1, 900)] }), order('b', at(3, 31), 0, { lines: [line('x', 'mug', 2, 100)], state: 'over', back: [{ id: 'r', by: 'me', at: now, lines: [{ line: 'x', count: 1 }] }] }), order('c', at(3, 30), 0, { lines: [line('x', 'lamp', 9, 900)] })], 'GBP', now)
    expect(best).toEqual([{ id: 'sofa', many: 1, cents: 900 }, { id: 'mug', many: 5, cents: 500 }])
  })
  it('measures a month against as much of the one before, also when that was shorter', () => {
    const { sold, was, course } = takingsOf([order('a', at(3, 1), 100), order('b', at(2, 28, 23), 50), order('c', at(1, 31), 999)], 'GBP', now, 'month')
    expect([sold.cents, was.cents]).toEqual([100, 50]); expect(course).toHaveLength(31); expect([course[0]!.before, course.at(-1)!.before]).toEqual([0, 50])
    const early = takingsOf([order('b', at(2, 20), 50)], 'GBP', new Date(2026, 2, 10, 11).getTime(), 'month'); expect(early.was.cents).toBe(0); expect(early.course[19]).toEqual({ at: '2026-03-20', before: 50 })
  })
  it('leaves out drafts, what was cancelled and other money, and takes off what came back', () => {
    const back = [{ id: 'r', by: 'me', at: now, lines: [{ line: 'a', count: 1 }] }]
    const { sold } = takingsOf([order('a', at(3, 31), 300, { state: 'draft', steps: [] }), order('b', at(3, 31), 300, { state: 'cancelled' }), order('d', at(3, 31), 300, { state: 'over', back })], 'GBP', now)
    expect(sold.cents).toBe(0); expect(takingsOf([order('c', at(3, 31), 700, { currency: 'EUR' })], 'GBP', now)).toMatchObject({ sold: { cents: 0, many: 0 }, others: 1 })
  })
  it('says no percentage of nothing', () => { expect([changeOf(100, 0), changeOf(150, 100), changeOf(0, 100)]).toEqual([undefined, 50, -100]) })
})

it('adds up the money of the day by the way it came, less what went back', () => {
  expect(cameIn([paid('a', at(3, 31), 500), paid('b', at(3, 31), 200, { way: 'cash' }), paid('c', at(3, 31), 100, { dir: 'back' }), paid('d', at(3, 30), 900), paid('e', at(3, 31), 900, { currency: 'EUR' })], 'GBP', now)).toEqual({ cents: 600, many: 3, ways: [{ way: 'card', cents: 400 }, { way: 'cash', cents: 200 }] })
})
it('says how long ago in one unit', () => { expect([agoOf(now - 90_000, now), agoOf(now - 5 * 3_600_000, now), agoOf(at(3, 28), now), agoOf(now + 1e6, now)]).toEqual([{ n: 1, of: 'm' }, { n: 5, of: 'h' }, { n: 3, of: 'd' }, { n: 0, of: 'm' }]); expect(daysUntil('2026-03-29', '2026-03-31')).toBe(-2) })

describe('the first page of the made-up company', () => {
  const box = new Box(memorySource(), sample({ frame: 'side' })), today = dayKey(Date.now()), currency = box.one('house', 'house')!.currency
  it('is the day of a business that sells, in the frame at the side only', () => { expect(opensToday(box)).toBe(true); box.quietly(() => box.patch('house', 'house', { frame: 'night' })); expect(opensToday(box)).toBe(false); box.quietly(() => box.patch('house', 'house', { frame: 'side' })) })
  it('tells who is late from what is still missing, never more than the invoice', () => { const owed = owedLate(box, currency, today); expect(owed.bills).toBeGreaterThan(0); expect(owed.who).toBeLessThanOrEqual(owed.bills); expect(owed.cents).toBeGreaterThan(0) })
  it('names what is out of line, each with a way to it', () => { const eyes = eyesOf(box, Date.now()); expect(eyes.map((one) => one.id)).toEqual(expect.arrayContaining(['late', 'confirm', 'spare', 'owe'])); for (const one of eyes) expect(one).toMatchObject({ many: expect.any(Number), href: expect.stringMatching(/^#\/\w/) }) })
  it('counts the shelf', () => { const shelf = shelfOf(box, today); expect(shelf.kinds).toBeGreaterThan(0); expect(shelf.none).toBeLessThanOrEqual(shelf.kinds) })
  it('lists the orders of the day, and none that asks for a yes above already', () => { const all = ordersNow(box, today, new Set()); expect(all.length).toBeGreaterThan(0); expect(ordersNow(box, today, new Set([`#/orders/${all[0]!.order.id}`]))).toHaveLength(all.length - 1) })
  it('puts the sum of an order beside its words, not into them twice', () => { expect(apart(box, { id: 'o-cedar', title: 'Confirm Cedar School, $436.32' })).toEqual({ title: 'Confirm Cedar School', sum: '$436.32' }); expect(apart(box, { id: 'nothing', title: 'Days off' })).toEqual({ title: 'Days off' }) })
})
it('finds the money in what an agent wants to do', () => { expect(sumOfDeed({ changes: [{ of: 'payment', item: 'p', was: null, now: paid('p', now, 1234) }] as unknown as Deed['changes'] })).toEqual({ cents: 1234, currency: 'GBP' }); expect(sumOfDeed({ changes: [] })).toBeUndefined() })

describe('the places at the side', () => {
  const place = (id: string, part = {}) => ({ id, label: id, icon: null, href: `#/${id}`, ...part })
  const all = ['money', 'tables', 'day', 'till', 'home', 'docs', 'orders', 'yes', 'numbers', 'inbox', 'talk', 'cash', 'stock'].map((id) => place(id)), read = (rows: ReturnType<typeof sideRows>) => rows.map(({ one, under }) => [one.id, ...under.map((each) => each.id)].join(' > '))
  it('stand in one order, whichever module says its place first', () => { expect(PARTS.map((ids) => ids.join(' '))).toEqual([
    'orders deliver after bespoke till customers reach partners care cover stores shop calls outside help', 'goods stock buying supply making words', 'money debts retainer repeats claims revshare cash bank profit', 'marketing news posts shows studio post-views targets adverts found',
    'people accounts hiring talent coach rota time pay daily checks flow wins quests deck', 'calendar', 'numbers', 'docs files client-drive tables boards screens', 'agents rules room-automations paper story',
  ]) })
  it('stand in the order of the day, each part of the business under its first place', () => { expect(read(sideRows(all, new Set()))).toEqual(['home', 'yes', 'day', 'inbox', 'talk', 'orders > till', 'stock', 'money > cash', 'numbers', 'docs > tables']); expect(thumbRows(all).map((one) => one.id)).toEqual(['home', 'yes', 'orders']) })
  it('stand along the top with what a shop opens all day first, every other under its part, and what was put aside last', () => {
    const rows = topRows([...all, place('stables'), place('gone', { aside: true })], true)
    expect(rows.map((one) => one.id)).toEqual(['home', 'stables', 'inbox', 'orders', 'money', 'yes', 'day', 'talk', 'numbers', 'till', 'stock', 'cash', 'docs', 'tables', 'gone'])
    expect(rows.slice(5, -1).map((one) => one.part)).toEqual(['Every day', 'Every day', 'Every day', 'Every day', 'Selling', 'Goods', 'Money', 'Papers', 'Papers'])
    expect(topRows(all, false).slice(0, 10).map((one) => one.id)).toEqual(all.slice(0, 10).map((one) => one.id))
  })
  it('keep an own place in sight, never one put aside, and fold nothing while there are few', () => { expect(read(sideRows([...all, place('stables')], new Set(['stables'])))[5]).toBe('stables'); expect(read(sideRows([...all, place('new')], new Set())).at(-1)).toBe('new'); expect(read(sideRows([...['money', 'cash', 'docs'].map((id) => place(id)), place('gone', { aside: true })], new Set()))).toEqual(['money', 'cash', 'docs']) })
})

it('reuses daily figures only within the same projected day and still advances the sales cutoff', () => {
  const view = overviewReader(), held = { ...bare({ currency: 'GBP' }), order: [order('later', now + 1000, 200, { state: 'over', steps: [{ id: 'l', to: 'over', by: 'me', at: now + 1000 }] })] }
  const first = view.read(held, now)!
  expect(first.sales.day.sold.cents).toBe(0)
  const next = view.read(held, now + 2000)!
  expect(next.badges).toBe(first.badges)
  expect(next).toEqual(overview(held, now + 2000))
  expect(next.sales.day.sold.cents).toBe(200)
  const changed = { ...held, payment: [paid('p', now, 200, { order: 'later' })] }
  expect(view.read(changed, now + 2000)).toEqual(overview(changed, now + 2000))
  expect(view.read(changed, at(4, 1))).toEqual(overview(changed, at(4, 1)))
  expect(view.read({ ...held, person: held.person!.map(one => ({ ...one, access: 'guest' as const })) }, now)).toBeUndefined()
})
