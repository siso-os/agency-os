// What somebody sold on a day is one sum: the page of their pay and the report of their day say the same for the same person and the same day, also when goods
// came back, and also where they are paid a share. Worked out by hand beside each.
import { beforeAll, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Held, Kinds, Order, Person, Seen, Share } from '../workspace/src/base/model.ts'
import { seenOf } from '../workspace/src/daily/day.ts'
import { dayInside } from '../workspace/src/daily/parts.tsx'
import { manySays, sawLines, type T } from '../workspace/src/daily/say.ts'
import { weekDays } from '../workspace/src/pay/days.ts'
import { mondayOn } from '../workspace/src/rota/plan.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

const was = process.env.TZ
beforeAll(() => { process.env.TZ = 'UTC'; return () => { process.env.TZ = was } })
const MON = '2026-03-09', DAYS = ['2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13', '2026-03-14', '2026-03-15'], moment = (text: string) => Date.parse(`${text}Z`), by = { by: 'ann', at: 1 }
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', boss: 'ann', ...more })
/** Two lamps of 100.00 and a tax of 20% on top: 200.00 without tax, 240.00 with it. */
const order = (id: string, by: string, day: string, more: Partial<Order> = {}): Order => ({ id, number: id, who: 'Alder', lines: [{ id: 'l', words: 'Lamp', count: 2, price: 10_000, tax: '20' }], currency: 'USD', state: 'over', steps: [{ id: 's', to: 'over', by: 'ann', at: moment(`${day}T12:00`) }], by, at: moment(`${day}T10:00`), ...more })
const back = (day: string, count = 1): Pick<Order, 'back'> => ({ back: [{ id: `b-${day}`, by: 'ann', at: moment(`${day}T15:00`), why: 'Cracked', lines: [{ line: 'l', count }] }] })
const paid = (id: string, amount: number, day: string) => ({ ...by, id: `p-${id}`, order: id, dir: 'in', way: 'transfer', for: 'rest', amount, currency: 'USD', on: day, at: moment(`${day}T13:00`) }) as Kinds['payment']
const share = (who: string): Share => ({ ...by, id: `s-${who}`, from: '2026-01-01', bps: 500, who })
const boxOf = (more: Held) => { const start = bare({ name: 'Team', currency: 'USD', zone: 'UTC' }, { id: 'ann', name: 'ann' }); return new Box({ read: async () => ({}), write: async () => {} }, { ...start, person: [person('ann', { access: 'owner' }), person('cy'), person('dee')], role: [], ...more }) }
/** Every day of the week, as each of the two pages has it. */
const both = (box: Box, who: string) => { const days = weekDays(box, { who, monday: MON }, []); return DAYS.map((day, n) => { const seen = seenOf(box, who, day, moment(`${day}T18:00`)).find((one) => one.is === 'sold'); return { pay: [days[n]!.sold, days[n]!.sales], report: [(seen?.cents ?? 0) - (seen?.back ?? 0), seen?.n ?? 0] } }) }
const reads = (box: Box, who: string, day: string) => seenOf(box, who, day, moment(`${day}T18:00`)).filter((one) => one.is === 'sold')

describe('what somebody sold on a day', () => {
  // Ordered on Monday and handed over on Tuesday; one of two lamps came back on Thursday, and on that day another order went out.
  const all: Held = { order: [order('1', 'cy', DAYS[1]!, { at: moment(`${DAYS[0]}T10:00`), ...back(DAYS[3]!) }), order('2', 'cy', DAYS[3]!), order('3', 'dee', DAYS[3]!), order('4', 'cy', DAYS[4]!, { state: 'confirmed', steps: [] })], payment: [paid('1', 24_000, DAYS[2]!), paid('2', 24_000, DAYS[3]!), paid('3', 24_000, DAYS[3]!)] }

  it('is the same on the page of their pay and in their day report, on every day of the week', () => {
    const box = boxOf(all), cy = both(box, 'cy'), dee = both(box, 'dee')
    for (const one of [...cy, ...dee]) expect(one.report).toEqual(one.pay)
    expect(cy.map((one) => one.pay)).toEqual([[0, 0], [20_000, 1], [0, 0], [20_000 - 10_000, 1], [0, 0], [0, 0], [0, 0]]); expect(dee[3]!.pay).toEqual([20_000, 1])
  })
  it('and the same where they are paid a share: it counts on the day it was paid for', () => {
    const box = boxOf({ ...all, share: [share('cy')] }), cy = both(box, 'cy'), dee = both(box, 'dee')
    for (const one of [...cy, ...dee]) expect(one.report).toEqual(one.pay)
    expect(cy.map((one) => one.pay)).toEqual([[0, 0], [0, 0], [20_000, 1], [10_000, 1], [0, 0], [0, 0], [0, 0]])
  })
  it('says what was sold and what came back beside it, so that nobody misses either', () => {
    const box = boxOf(all); expect(reads(box, 'cy', DAYS[3]!)).toEqual([{ is: 'sold', n: 1, cents: 20_000, back: 10_000 }]); expect(reads(box, 'cy', DAYS[1]!)).toEqual([{ is: 'sold', n: 1, cents: 20_000, back: 0 }]); expect(reads(box, 'cy', DAYS[0]!)).toEqual([])
  })
  it('tells a day on which something only came back', () => expect(reads(boxOf({ order: [order('1', 'cy', DAYS[1]!, back(DAYS[4]!, 2))] }), 'cy', DAYS[4]!)).toEqual([{ is: 'sold', n: 0, cents: 0, back: 20_000 }]))
  it('counts again when something changes', () => {
    const box = boxOf(all); expect(reads(box, 'cy', DAYS[1]!)[0]?.cents).toBe(20_000); box.put('order', order('5', 'cy', DAYS[1]!)); expect(reads(box, 'cy', DAYS[1]!)[0]).toMatchObject({ n: 2, cents: 40_000 }); for (const one of both(box, 'cy')) expect(one.report).toEqual(one.pay)
  })
})

describe('the made-up shop', () => {
  it('has the same sum in every report that was sent as on the page of their pay', async () => {
    const all = await shop({ now: moment('2026-12-30T06:57'), house: { currency: 'USD', lang: 'en', zone: 'UTC' } }), box = new Box({ read: async () => ({}), write: async () => {} }, all), weeks = new Map<string, ReturnType<typeof weekDays>>()
    const pay = (who: string, day: string) => { const monday = mondayOn(day), key = `${who} ${monday}`, had = weeks.get(key) ?? weekDays(box, { who, monday }, []); weeks.set(key, had); return had.find((one) => one.day === day)! }
    const reports = all.daily!.map((one) => { const seen = one.saw.find((each) => each.is === 'sold'); return { id: one.id, sum: (seen?.cents ?? 0) - (seen?.back ?? 0), back: seen?.back ?? 0 } })
    expect(reports.map((one) => [one.id, one.sum])).toEqual(all.daily!.map((one) => [one.id, pay(one.who, one.day).sold]))
    expect(reports.filter((one) => one.sum).length).toBeGreaterThan(5); expect(reports.filter((one) => one.back).length).toBeGreaterThan(0)
  }, 60_000)
})

describe('how the report says it', () => {
  const t = { sold: 'Sold, without tax', soldWas: 'Orders sold, before returns', back: 'Came back', left: 'After returns', sales: '{n} sales', sales1: '1 sale' } as T, says = (one: Seen) => sawLines(one, 'USD', t).map((line) => [line.says, line.and, line.n])
  it('like the till: sold, what came back on a line of its own, then the sum', () => {
    expect(says({ is: 'sold', n: 2, cents: 40_000, back: 10_050 })).toEqual([['Sold, without tax', '2 sales', '$400.00'], ['Came back', undefined, '-$100.50'], ['After returns', undefined, '$299.50']]); expect(manySays({ is: 'sold', n: 2, cents: 40_000, back: 10_050 }, 'USD')).toBe('$299.50')
  })
  it('one line where nothing came back', () => expect(says({ is: 'sold', n: 1, cents: 20_000, back: 0 })).toEqual([['Sold, without tax', '1 sale', '$200.00']]))
  it('a report from before keeps the name of what it counted', () => expect(says({ is: 'sold', n: 3, cents: 72_000 })).toEqual([['Orders sold, before returns', '3', '$720.00']]))
  it('a day inside a sentence: "today" is small, a month keeps its capital', () => {
    const said = { ...t, today: 'Today', yesterday: 'Yesterday' } as T, on = (day: string) => dayInside(said, day, '2026-12-30')
    expect([on('2026-12-30'), on('2026-12-29')]).toEqual(['today', 'yesterday']); expect(on('2026-12-28')).toMatch(/Dec/)
  })
})
