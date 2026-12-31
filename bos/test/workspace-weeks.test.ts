// A week of somebody as one thing: the hours, what they are worth and who said yes. Every rule is tried on made-up people and sums; a month has to come to the same.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { KINDS, newId, type Change, type Held, type House, type Kind, type Kinds, type Order, type Person, type Rate, type Role, type Share, type Shift, type Terms, type Week } from '../workspace/src/base/model.ts'
import { abroad, goodRate, rateOn, readRate } from '../workspace/src/pay/abroad.ts'
import { agree, askPay } from '../workspace/src/pay/acts.ts'
import { weekDays } from '../workspace/src/pay/days.ts'
import { extrasOf, typedFrom } from '../workspace/src/pay/extras.ts'
import { balancesAt, entriesOf } from '../workspace/src/books/journal.ts'
import { kindsOf, paperOf } from '../workspace/src/print/papers.ts'
import { countMonth } from '../workspace/src/pay/run.ts'
import { counter, countWeek, lastMonday, movedIn, openPart, paidSumOf, typedShare, weekBalance, wrongAgree, wrongWeek } from '../workspace/src/pay/week.ts'
import { correctWeekPayment, handIn, notPaid, payWeek, payWeekPart, sayYes, sayYesToAll, sendBack, setWeek } from '../workspace/src/pay/week-acts.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'
import { touches, veiled } from '../workspace/src/server/veil.ts'

const was = process.env.TZ
beforeAll(() => { process.env.TZ = 'UTC'; return () => { process.env.TZ = was } })
const by = { by: 'ann', at: 1 }, moment = (text: string) => Date.parse(`${text}Z`), MON = '2026-03-09', NOW = moment('2026-03-16T09:00')
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', boss: 'ann', ...more })
const terms = (who: string, from: string, is: Terms['is'], cents: number, more: Partial<Terms> = {}): Terms => ({ ...by, id: `${who} ${from}`, who, from, is, cents, ...more })
const share = (id: string, bps: number | undefined, more: Partial<Share> = {}): Share => ({ ...by, id, from: '2026-01-01', ...(bps === undefined ? {} : { bps }), ...more })
const shift = (who: string, day: string, from: string, until: string | undefined, more: Partial<Shift> = {}): Shift => ({ id: `${who} ${day} ${from}`, who, start: moment(`${day}T${from}`), ...(until ? { end: moment(`${day}T${until}`) } : {}), ...more })
const order = (id: string, whose: string, price: number, day: string, more: Partial<Order> = {}): Order => ({ id, number: id, who: 'Alder', lines: [{ id: 'l', words: 'Lamp', count: 1, price, tax: '0' }], currency: 'USD', state: 'over', steps: [{ id: 's', to: 'over', by: 'ann', at: moment(`${day}T12:00`) }], by: whose, at: moment(`${day}T12:00`), ...more })
const paid = (id: string, amount: number, day: string) => ({ ...by, id: `p-${id}`, order: id, dir: 'in', how: 'bank', amount, currency: 'USD', at: moment(`${day}T13:00`) }) as unknown as Kinds['payment']
const rate = (currency: string, worth: string, from: string, per: Rate['per'] = 'ours', more: Partial<Rate> = {}): Rate => ({ id: `${currency} ${from}`, currency, rate: worth, per, from, by: 'ann', at: 1, ...more })
/** Five days of the week that begins on MON. */
const DAYS = ['2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13'], five = (who: string, from = '09:00', until = '17:00', more: Partial<Shift> = {}) => DAYS.map((day) => shift(who, day, from, until, more))
const PEOPLE = [person('ann', { access: 'owner', boss: undefined }), person('bo', { access: 'owner', boss: undefined }), person('cy'), person('dee'), person('eve', { boss: 'cy' }), person('bot', { agent: true })]
const held = (more: Held = {}, house: Partial<House> = {}): Held => { const start = bare({ name: 'Team', currency: 'USD', zone: 'UTC' }, { id: 'ann', name: 'ann' }); return { ...start, house: [{ ...start.house![0]!, ...house }], person: PEOPLE, role: [], ...more } }
/** The same box, and somebody else sits there. */
class As extends Box { as(who: string): this { this.me = who; return this } }
const box = (more: Held = {}, house: Partial<House> = {}) => { return new As({ read: async () => ({}), write: async () => {} }, held(more, house)) }
const parts = (on: As, who = 'eve', monday = MON) => countWeek(on, who, monday, NOW).pay?.parts.map((one) => [one.is, one.cents, ...(one.n === undefined ? [] : [one.n])])
const week = (on: Box, who = 'eve') => on.one('week', `${who} ${MON}`)!

describe('how somebody is paid', () => {
  it('hours past the usual ones of a week are paid at more, wherever in the week they fall', () => {
    const on = box({ terms: [terms('eve', '2026-01-01', 'hour', 1000, { over: { after: 38, bps: 15_000 } })], shift: five('eve') })
    expect(parts(on)).toEqual([['hours', 38_000, 3800], ['over', 3000, 200]]); expect(countWeek(on, 'eve', MON, NOW).pay!.sum).toBe(41_000)
  })
  it('a week over the end of a month counts them once: both months together are the week', () => {
    const days = ['2026-03-30', '2026-03-31', '2026-04-01', '2026-04-02', '2026-04-03'], on = box({ terms: [terms('eve', '2026-01-01', 'hour', 1000, { over: { after: 20, bps: 20_000 } })], shift: days.map((day) => shift('eve', day, '09:00', '17:00')) }), now = moment('2026-05-01T00:00')
    const month = (which: string) => countMonth(on, which, [], now).lines.find((one) => one.who === 'eve')!, all = countWeek(on, 'eve', '2026-03-30', now).pay!
    expect([month('2026-03').sum, month('2026-04').parts.map((one) => [one.is, one.n]), all.sum, all.months]).toEqual([16_000, [['hours', 400], ['over', 2000]], 60_000, { '2026-03': 16_000, '2026-04': 44_000 }]); expect(month('2026-04').sum).toBe(44_000)
  })
  it('a long shift with no break written down loses the break they agreed to; one that says how long it was does not', () => {
    const on = box({ terms: [terms('eve', '2026-01-01', 'hour', 1200, { pause: { over: 360, takes: 30 } })], shift: [shift('eve', DAYS[0]!, '09:00', '17:00'), shift('eve', DAYS[1]!, '09:00', '17:00', { rest: 0 }), shift('eve', DAYS[2]!, '09:00', '17:00', { rest: 45 }), shift('eve', DAYS[3]!, '09:00', '15:00')] }), count = countWeek(on, 'eve', MON, NOW)
    expect([count.minutes, count.pay!.parts]).toEqual([480 + 480 + 435 + 360, [{ is: 'hours', n: 2875, rate: 1200, cents: 34_500, off: 30 }]])
  })
  it('who left is counted until that day and not after, and nothing of before is lost when they come back', () => {
    const people = (more: Partial<Person>) => PEOPLE.map((one) => (one.id === 'eve' ? { ...one, ...more } : one)), all = { terms: [terms('eve', '2026-01-01', 'month', 310_000)] }, gone = box({ ...all, person: people({ left: moment('2026-03-11T18:00') }) })
    expect([parts(gone), parts(gone, 'eve', '2026-03-02'), parts(gone, 'eve', '2026-03-16') ?? []]).toEqual([[['month', 30_000, 3]], [['month', 70_000, 7]], []]); gone.patch('person', 'eve', { left: undefined }); expect([parts(gone, 'eve', '2026-03-02'), gone.all('terms').length]).toEqual([[['month', 70_000, 7]], 1])
  })
  it('nobody is paid for fewer than no hours, and who has no pay set is said and never counted as nothing', () => {
    const on = box({ terms: [terms('eve', '2026-01-01', 'hour', 1000)], shift: [shift('eve', DAYS[0]!, '09:00', '09:20', { rest: 60 }), ...five('dee')] })
    expect([countWeek(on, 'eve', MON, NOW).pay, countWeek(on, 'dee', MON, NOW).pay?.wants, countWeek(on, 'ann', MON, NOW).pay]).toEqual([expect.objectContaining({ sum: 0, parts: [] }), 'terms', undefined])
  })
  it('a fixed sum comes by the days of its month; without the new rules a month is what it always was', () => {
    const on = box({ terms: [terms('eve', '2026-01-01', 'month', 310_000)] }); expect(parts(on)).toEqual([['month', 70_000, 7]]); expect(countMonth(on, '2026-03', [], NOW).lines[0]!.parts).toEqual([{ is: 'month', rate: 310_000, cents: 310_000 }])
  })
  it('by what they sell only: the share of what was paid for in the week, less what came back', () => {
    const on = box({ terms: [terms('eve', '2026-01-01', 'sales', 0)], share: [share('s', 200, { who: 'eve' })], order: [order('1', 'eve', 100_000, DAYS[1]!), order('2', 'eve', 50_000, DAYS[2]!), order('3', 'dee', 9000, DAYS[2]!)], payment: [paid('1', 100_000, DAYS[1]!), paid('3', 9000, DAYS[2]!)] }), pay = countWeek(on, 'eve', MON, NOW).pay!
    expect([pay.sum, pay.shares, pay.terms]).toEqual([2000, [{ id: 's', bps: 200 }], [{ is: 'sales', cents: 0, from: '2026-01-01' }]])
  })
})

describe('in their own money', () => {
  it('whole cents both ways, half away from zero, and moneys that have no cents', () => {
    expect([abroad(10_000, 'USD', rate('VND', '25400', MON)).cents, abroad(2_540_000, 'VND', rate('USD', '25400', MON, 'theirs')).cents, abroad(10_835, 'USD', rate('EUR', '1.0835', MON, 'theirs')).cents, abroad(-1, 'USD', rate('EUR', '0.5', MON)).cents, abroad(1, 'USD', rate('EUR', '0.5', MON)).cents]).toEqual([2_540_000, 10_000, 10_000, -1, 1])
  })
  it('the newest rate that has begun holds, and of two on one day the last one written', () => {
    const all = [rate('EUR', '0.9', '2026-01-01'), rate('EUR', '0.92', '2026-03-01'), rate('EUR', '0.93', '2026-03-01', 'ours', { id: 'b', at: 2 }), rate('EUR', '0.95', '2026-04-01')]
    expect(['2025-12-31', '2026-02-01', '2026-03-15', '2026-04-01'].map((day) => rateOn(all, 'EUR', day)?.rate)).toEqual([undefined, '0.9', '0.93', '0.95'])
  })
  it('reads a rate as people write it, in both languages, and no words', () => {
    expect([readRate('25,400'), readRate('1.0835'), readRate('0,92'), readRate('25.400', 'vi'), readRate('1.234,5', 'vi'), readRate('0.925', 'vi'), readRate(''), readRate('0'), readRate('about 9'), readRate('-2')]).toEqual(['25400', '1.0835', '0.92', '25400', '1234.5', '0.925', undefined, undefined, undefined, undefined])
    expect([goodRate(rate('EUR', '0.92', MON), 'USD'), goodRate(rate('USD', '1', MON), 'USD'), goodRate(rate('EUR', '1,2', MON), 'USD')]).toEqual([true, false, false])
  })
  it('a later rate does not touch what went out, and no rate is said', () => {
    const start = { terms: [terms('eve', '2026-01-01', 'hour', 1000, { in: 'EUR' })], shift: five('eve') }, on = box(start, { rates: [rate('EUR', '0.9', '2026-03-01')] }); handIn(on.as('eve'), MON, { now: NOW }); expect(week(on).pay!.in).toEqual({ currency: 'EUR', rate: '0.9', per: 'ours', on: '2026-03-01', cents: 36_000 })
    expect(sayYes(on.as('cy'), week(on).id, 'x', undefined, NOW)).toBeUndefined(); on.as('ann').patch('house', 'house', { rates: [rate('EUR', '0.9', '2026-03-01'), rate('EUR', '0.8', '2026-03-10')] }); expect(week(on).pay!.in!.cents).toBe(36_000)
    const none = box(start); expect([countWeek(none, 'eve', MON, NOW).pay!.wants, countMonth(none, '2026-03', [], NOW).looks]).toEqual(['rate', expect.arrayContaining([{ is: 'rate', who: 'eve', currency: 'EUR' }])])
  })
})

describe('a week that is looked at', () => {
  const START = (): Held => ({ terms: [terms('eve', '2026-01-01', 'hour', 1000)], share: [share('s', 200)], shift: five('eve'), order: [order('1', 'eve', 100_000, DAYS[1]!)], payment: [paid('1', 100_000, DAYS[1]!)] })
  const sent = () => { const on = box(START()); expect(handIn(on.as('eve'), MON, { now: NOW })).toBeUndefined(); return on }
  it('handing it in keeps the hours of each day, the rate and the sum', () => { const one = week(sent()); expect([one.state, one.minutes, one.days, one.pay!.sum, one.pay!.months]).toEqual(['sent', 2400, [480, 480, 480, 480, 480, 0, 0], 42_000, { '2026-03': 42_000 }]) })
  it('a yes says what it saw, and holds only for that', () => {
    const on = sent().as('cy'), one = week(on); expect([wrongAgree(on, one, undefined, NOW), wrongAgree(on, one, { minutes: 2400, cents: 41_999 }, NOW), wrongAgree(on, one, { minutes: 2399 }, NOW), wrongAgree(on, one, { minutes: 2400, cents: 42_000 }, NOW)]).toEqual(['moved', 'moved', 'moved', undefined])
    expect(sayYes(on, one.id, 'agreed your week', undefined, NOW)).toBeUndefined(); expect(week(on)).toMatchObject({ state: 'yes', by: 'cy', saw: { minutes: 2400 } }); expect(on.all('notice')).toEqual([expect.objectContaining({ to: 'eve', words: 'agreed your week', on: { of: 'week', id: one.id } })])
  })
  it('hours that changed since are told day by day, and sent back it is counted anew', () => {
    const on = sent(); on.as('ann').patch('shift', `eve ${DAYS[1]} 09:00`, { end: moment(`${DAYS[1]}T19:00`) }); const one = week(on)
    expect(movedIn(one, countWeek(on, 'eve', MON, NOW))).toEqual([{ is: 'day', n: 1, was: 480, now: 600 }, { is: 'hours', was: 2400, now: 2520 }, { is: 'sum', was: 42_000, now: 44_000 }]); expect(sayYes(on, one.id, 'x', undefined, NOW)).toBe('moved')
    expect([sendBack(on, one.id, ' ', 'x', NOW), sendBack(on, one.id, 'Tuesday was longer', 'sent it back', NOW)]).toEqual(['why', undefined]); expect([week(on).pay!.sum, week(on).minutes]).toEqual([42_000, 2400])
    handIn(on.as('eve'), MON, { now: NOW }); expect(week(on)).toMatchObject({ state: 'sent', minutes: 2520, pay: { sum: 44_000 } }); expect(week(on)).not.toHaveProperty('why'); expect(sayYes(on.as('ann'), one.id, 'x', undefined, NOW)).toBeUndefined()
  })
  it('an hour that moved to another day is a change as well', () => { const on = sent(); on.as('ann').put('shift', { ...on.one('shift', `eve ${DAYS[4]} 09:00`)!, start: moment('2026-03-14T09:00'), end: moment('2026-03-14T17:00') }); expect(movedIn(week(on), countWeek(on, 'eve', MON, NOW))).toEqual([{ is: 'day', n: 4, was: 480, now: 0 }, { is: 'day', n: 5, was: 0, now: 480 }]); expect(sayYes(on, week(on).id, 'x', undefined, NOW)).toBe('moved') })
  it('new pay from a day before is a change, and never rewrites what was handed in', () => {
    const on = sent(); on.as('ann').put('terms', terms('eve', '2026-03-01', 'hour', 1100)); expect(movedIn(week(on), countWeek(on, 'eve', MON, NOW)).map((one) => one.is)).toEqual(['terms', 'sum']); expect(week(on).pay!.sum).toBe(42_000)
    const later = sent(); later.as('ann').put('order', order('9', 'eve', 50_000, DAYS[3]!)); later.put('payment', paid('9', 50_000, DAYS[3]!)); expect(movedIn(week(later), countWeek(later, 'eve', MON, NOW))).toEqual([{ is: 'sales', was: 100_000, now: 150_000 }, { is: 'sum', was: 42_000, now: 43_000 }])
  })
  it('whoever looks sets the share of this week alone; an empty box keeps it, a word is refused', () => {
    const on = sent().as('cy'), id = week(on).id; expect(setWeek(on, id, { bps: 500 }, NOW)).toBeUndefined(); expect([week(on).bps, week(on).pay!.sum]).toEqual([500, 45_000]); expect(countMonth(on, '2026-03', [], NOW).lines.find((one) => one.who === 'eve')!.sum).toBe(45_000)
    expect([typedShare('', 500), typedShare('7,5', 500), typedShare('0', 500), typedShare('lots', 500), typedShare('101', 500), typedShare('1e1', 500)]).toEqual([{ bps: 500 }, { bps: 750 }, { bps: 0 }, 'number', 'number', 'number']); expect(sayYes(on, id, 'x', undefined, NOW)).toBeUndefined(); expect(setWeek(on, id, { bps: 100 }, NOW)).toBe('state')
    const back = sent().as('cy'); setWeek(back, id, { bps: 500 }, NOW); sendBack(back, id, 'Look again', 'x', NOW); handIn(back.as('eve'), MON, { now: NOW }); expect([week(back).bps, week(back).pay!.sum]).toEqual([500, 45_000]); expect(setWeek(back.as('cy'), id, { bps: undefined }, NOW)).toBeUndefined(); expect(week(back).pay!.sum).toBe(42_000)
  })
  it('what is put on or taken off says what for, and stands in the month as well', () => {
    const on = sent().as('cy'), id = week(on).id, once = [{ id: 'x', who: 'eve', words: 'Broken lamp', cents: -1500 }]; expect([setWeek(on, id, { once: [{ ...once[0]!, words: ' ' }] }, NOW), setWeek(on, id, { once: [{ ...once[0]!, who: 'dee' }] }, NOW), setWeek(on, id, { once }, NOW)]).toEqual(['fixed', 'fixed', undefined])
    expect(week(on).pay!.parts.at(-1)).toEqual({ is: 'once', words: 'Broken lamp', cents: -1500 }); expect(countMonth(on, '2026-03', [], NOW).lines.find((one) => one.who === 'eve')!.sum).toBe(40_500); setWeek(on.as('eve'), id, { once: [] }, NOW); expect(week(on).once).toEqual(once)
  })
  it('several at once, and those that changed are left for somebody to look at', () => {
    const on = box({ ...START(), terms: [terms('eve', '2026-01-01', 'hour', 1000), terms('dee', '2026-01-01', 'hour', 1000)], shift: [...five('eve'), ...five('dee')] }); handIn(on.as('eve'), MON, { now: NOW }); handIn(on.as('dee'), MON, { now: NOW }); on.as('ann').drop('shift', `dee ${DAYS[0]} 09:00`)
    expect(sayYesToAll(on, [`eve ${MON}`, `dee ${MON}`], 'x', NOW)).toEqual({ done: [`eve ${MON}`], left: [`dee ${MON}`] }); expect([week(on).state, week(on, 'dee').state]).toEqual(['yes', 'sent'])
  })
  it('an owner’s own stands at once', () => { const on = box({ shift: five('ann') }); handIn(on.as('ann'), MON, { now: NOW }); expect(week(on, 'ann')).toMatchObject({ state: 'yes', by: 'ann', minutes: 2400 }); expect(week(on, 'ann').pay).toBeUndefined() })
})

describe('paid by the week', () => {
  const now = moment('2026-04-10T09:00'), monday = '2026-03-30', id = `eve ${monday}`
  const ready = () => { const on = box({ terms: [terms('eve', '2026-01-01', 'hour', 1000)], shift: ['2026-03-31', '2026-04-01', '2026-04-02'].map((day) => shift('eve', day, '09:00', '17:00')) }); handIn(on.as('eve'), monday, { now }); return on }, line = (on: As, month: string) => countMonth(on, month, [], now).lines.find((one) => one.who === 'eve')!
  it('only after a yes and by whoever pays; each month takes off what it had of it', () => {
    const on = ready().as('ann'); expect(payWeek(on, id, '2026-04-10', 'paid', now)).toBe('state'); sayYes(on, id, 'x', undefined, now); expect(payWeek(on.as('cy'), id, '2026-04-10', 'paid', now)).toBe('role'); expect(payWeek(on.as('ann'), id, '2026-04-10', 'paid', now)).toBeUndefined()
    expect([on.one('week', id)!.paid!.of, line(on, '2026-03'), line(on, '2026-04')]).toEqual([{ '2026-03': 8000, '2026-04': 16_000 }, expect.objectContaining({ sum: 8000, weeks: 8000, due: 0 }), expect.objectContaining({ sum: 16_000, weeks: 16_000, due: 0 })]); notPaid(on, id); expect(line(on, '2026-04').due).toBe(16_000)
  })
  it('a month that is agreed already paid its part, so the week pays the rest', () => {
    const on = ready().as('ann'); sayYes(on, id, 'x', undefined, now); askPay(on, countMonth(on, '2026-03', [], now), [], undefined, now); agree(on.as('bo'), '2026-03.1', now); expect(openPart(on, on.one('week', id)!)).toEqual({ '2026-04': 16_000 }); payWeek(on, id, '2026-04-10', 'paid', now); expect([line(on, '2026-03').due, line(on, '2026-04').due]).toEqual([0, 0])
  })
  it('hours put right after the yes are asked after, and come with the month', () => { const on = ready().as('ann'); sayYes(on, id, 'x', undefined, now); payWeek(on, id, '2026-04-10', 'paid', now); on.put('shift', shift('eve', '2026-04-03', '09:00', '11:00')); expect(line(on, '2026-04')).toMatchObject({ sum: 18_000, weeks: 16_000, due: 2000 }); expect(countMonth(on, '2026-04', [], now).looks).toContainEqual({ is: 'moved', who: 'eve', monday }) })
  it('pays in parts, refuses overpayment, keeps corrections as their own lines, and deducts advances from the month', () => {
    const on = ready().as('ann'); sayYes(on, id, 'x', undefined, now)
    // Total is 24_000 (8_000 in March + 16_000 in April). Advance of 10_000 covers March + 2_000 of April.
    expect(payWeekPart(on.as('ann'), id, 10_000, '2026-04-02', 'adv', { kind: 'advance', note: 'first', now })).toBeUndefined()
    expect(paidSumOf(on.one('week', id)!)).toBe(10_000)
    expect(weekBalance(on, on.one('week', id)!)).toMatchObject({ openSum: 24_000, paidSum: 10_000, left: 14_000, leftByMonth: { '2026-04': 14_000 }, over: 0 })
    expect(on.one('week', id)!.paid).toBeUndefined()
    expect(line(on, '2026-03')).toMatchObject({ sum: 8000, weeks: 8000, due: 0 })
    expect(line(on, '2026-04')).toMatchObject({ sum: 16_000, weeks: 2000, due: 14_000 })
    // Overpayment refused.
    expect(payWeekPart(on.as('ann'), id, 14_001, '2026-04-05', 'too much', { now })).toBe('over')
    // Refund appends a new negative line without editing or removing the advance.
    expect(correctWeekPayment(on.as('ann'), id, -3000, '2026-04-06', 'returned', 'refund', { kind: 'refund', now })).toBeUndefined()
    expect(on.one('week', id)!.payments).toHaveLength(2)
    expect(weekBalance(on, on.one('week', id)!)).toMatchObject({ paidSum: 7000, left: 17_000 })
    // Existing payment lines cannot be rewritten in place (same length, mutated prefix).
    const cur = on.one('week', id)!
    expect(wrongWeek(on, cur, { ...cur, payments: [{ ...cur.payments![0]!, cents: 1 }, cur.payments![1]!] }, on.one('person', 'ann')!, now)).toBe('fixed')
    // Nor while a fair new line is added behind them.
    const fair = { id: 'fair', kind: 'part' as const, cents: 100, of: { '2026-04': 100 }, on: '2026-04-07', by: 'ann', at: now }
    expect(wrongWeek(on, cur, { ...cur, payments: [...cur.payments!, fair] }, on.one('person', 'ann')!, now)).toBeUndefined()
    expect(wrongWeek(on, cur, { ...cur, payments: [{ ...cur.payments![0]!, on: '2026-04-01' }, cur.payments![1]!, fair] }, on.one('person', 'ann')!, now)).toBe('fixed')
    // Validator itself refuses overpayment (+1 cent) and refund over paidSum (+1 cent).
    expect(wrongWeek(on, cur, { ...cur, payments: [...cur.payments!, { id: 'ov', kind: 'part', cents: 17_001, of: { '2026-04': 17_001 }, on: '2026-04-07', by: 'ann', at: now }] }, on.one('person', 'ann')!, now)).toBe('over')
    expect(wrongWeek(on, cur, { ...cur, payments: [...cur.payments!, { id: 'un', kind: 'refund', cents: -7001, of: { '2026-04': -7001 }, on: '2026-04-07', by: 'ann', at: now, note: 'excess' }] }, on.one('person', 'ann')!, now)).toBe('under')
    // Refund greater than paid refused.
    expect(correctWeekPayment(on.as('ann'), id, -8000, '2026-04-07', 'too much', 'refund', { kind: 'refund', now })).toBe('under')
    // Paying the remaining balance stamps `paid`.
    expect(payWeek(on.as('ann'), id, '2026-04-10', 'final', now)).toBeUndefined()
    expect(on.one('week', id)!.paid?.of).toEqual({ '2026-03': 8000, '2026-04': 16_000 })
    expect(weekBalance(on, on.one('week', id)!)).toMatchObject({ paidSum: 24_000, left: 0, over: 0 })
  })
})

describe('the week day by day', () => {
  const duty = (id: string, who: string, day: string, from = 9, until = 17, more: object = {}) => { const one = { id, who, start: moment(`${day}T00:00`) + from * 3_600_000, end: moment(`${day}T00:00`) + until * 3_600_000, ...by }; return { ...one, told: { who, start: one.start, end: one.end, at: 1, ...more }, ...more } as Kinds['duty'] }
  it('hours, sales and who was beside them; whoever left in the middle stays on the days before', () => {
    const on = box({ person: PEOPLE.map((one) => (one.id === 'dee' ? { ...one, left: moment('2026-03-11T18:00') } : one)), terms: [terms('eve', '2026-01-01', 'hour', 1000)], shift: five('eve'), order: [order('1', 'eve', 4000, DAYS[1]!), order('2', 'eve', 6000, DAYS[1]!), order('3', 'dee', 100, DAYS[1]!)], duty: [...DAYS.map((day) => duty(`e${day}`, 'eve', day)), duty('d1', 'dee', DAYS[0]!), duty('d2', 'dee', DAYS[2]!), duty('c1', 'cy', DAYS[2]!, 7, 10), duty('c2', 'cy', DAYS[3]!, 17, 22), duty('c3', 'cy', DAYS[4]!, 9, 17, { place: 'Yard' })] })
    const days = weekDays(on, { who: 'eve', monday: MON }, on.all('duty'), NOW); expect(days.map((one) => one.beside)).toEqual([['dee'], [], ['cy', 'dee'], [], [], [], []]); expect(days.map((one) => one.minutes)).toEqual([480, 480, 480, 480, 480, 0, 0]); expect([days[1]!.sold, days[1]!.sales, days[2]!.sold]).toEqual([10_000, 2, 0])
  })
})

describe('the made-up shop', () => {
  it('has a week to look at: nine of thirteen handed it in, one is sent back, one changed since; one is paid by sales alone and one in another money', async () => {
    for (const [currency, lang, money] of [['USD', 'en', 'EUR'], ['VND', 'vi', 'USD']] as const) {
      const now = new Date(2026, 5, 16, 15, 20).getTime(), all = await shop({ now, house: { currency, lang } }), on = new Box({ read: async () => ({}), write: async () => {} }, all), last = lastMonday(now, all.house![0]!.zone), weeks = all.week!.filter((one) => one.monday === last); on.whole = true
      const crew = weeks.filter((one) => one.who !== 'nora'), counts = counter(on, now); expect([crew.filter((one) => one.state === 'sent').length, crew.filter((one) => one.state === 'back').map((one) => one.who)]).toEqual([9, ['duc']]); expect(crew.filter((one) => movedIn(one, counts(one.who, one.monday)).length).map((one) => one.who)).toEqual(['tomas'])
      expect(all.week!.filter((one) => one.monday < last).every((one) => one.state === 'yes' && !movedIn(one, counts(one.who, one.monday)).length)).toBe(true); const of = (who: string) => weeks.find((one) => one.who === who)!.pay!
      expect([of('lena').terms[0]!.is, of('lena').sum > 0, of('petra').in?.currency, of('rosa').parts.some((one) => one.is === 'over'), of('finn').parts.some((one) => !!one.off)]).toEqual(['sales', true, money, true, true])
      for (const run of all.payrun!.filter((one) => one.state === 'yes')) expect(countMonth(on, run.month, [], now).lines.filter((one) => one.due)).toEqual([])
    }
  }, 60_000)
})

describe('the paper of somebody\'s pay', () => {
  const RATES = [rate('EUR', '0.925', '2026-01-01')], setup = (lang: House['lang'], more: Partial<Terms> = {}) => { const on = box({ terms: [terms('eve', '2026-01-01', 'hour', 1850, { over: { after: 38, bps: 15_000 }, pause: { over: 360, takes: 30 }, in: 'EUR', always: [{ id: 'room', words: 'Room', cents: -5000 }], ...more })], share: [share('s', 200, { who: 'eve' })], shift: five('eve', '09:00', '18:00') }, { lang, rates: RATES }); expect(handIn(on.as('eve'), MON, { now: NOW })).toBeUndefined(); return on.as('ann') }
  const text = (on: As, of: 'week' | 'payrun', id: string, view?: string) => { const sheet = paperOf(on, { of, id, ...(view ? { view } : {}) }); return sheet ? { title: sheet.title, all: JSON.stringify(sheet.blocks), blocks: sheet.blocks } : undefined }
  it('says in the language of the house how they are paid, what counts, what was taken off and the rate, with as many places as the rate has', () => {
    const en = text(setup('en'), 'week', `eve ${MON}`)!, vi = text(setup('vi'), 'week', `eve ${MON}`)!
    for (const one of ['$18.50 an hour', '150% past 38 hours a week', '30 minutes off a shift over 6 hours', 'paid in EUR', '2%', '1 USD = 0.925 EUR', '42:30', 'handed in, not agreed yet']) expect(en.all).toContain(one)
    for (const one of ['một giờ', 'khi quá 38 giờ một tuần', 'trừ 30 phút', 'trả bằng EUR', '0,925', 'đã nộp, chưa duyệt']) expect(vi.all).toContain(one)
    expect([en.title.startsWith('Payslip'), vi.title.startsWith('Phiếu lương'), /handed in|an hour/.test(vi.all)]).toEqual([true, true, false])
  })
  it('stands as it was handed in: later terms, later rates and later hours change no paper', () => {
    const on = setup('en'), had = text(on, 'week', `eve ${MON}`)!.all; on.put('terms', terms('eve', '2026-02-01', 'hour', 9900)); on.patch('house', 'house', { rates: [...RATES, rate('EUR', '0.5', '2026-02-01')] }); on.put('shift', shift('eve', '2026-03-14', '09:00', '17:00')); expect(text(on, 'week', `eve ${MON}`)!.all).toBe(had)
  })
  it('there is none of a week that was sent back or never handed in, and a paid one says when', () => {
    const on = setup('en'), id = `eve ${MON}`; expect(kindsOf(on, 'week', 'dee x')).toEqual([]); expect(sayYes(on, id, 'x', { minutes: week(on).minutes, cents: week(on).pay!.sum }, NOW)).toBeUndefined(); expect(payWeek(on, id, '2026-03-20', 'x')).toBeUndefined(); expect(text(on, 'week', id)!.all).toMatch(/paid on .*20/)
    const back = setup('en'); sendBack(back, id, 'Friday is missing', 'x'); expect(text(back, 'week', id)).toBeUndefined()
  })
  it('of a month it is one person\'s line and nobody else\'s, with what went out by the week taken off', () => {
    const on = setup('en'), id = `eve ${MON}`, sum = week(on).pay!.sum; on.put('terms', terms('dee', '2026-01-01', 'month', 777_700)); sayYes(on, id, 'x', { minutes: week(on).minutes, cents: sum }, NOW); payWeek(on, id, '2026-03-20', 'x')
    const later = moment('2026-04-02T09:00'), count = countMonth(on, '2026-03', [], later), line = count.lines.find((one) => one.who === 'eve')!; on.put('payrun', { ...by, id: '2026-03', month: '2026-03', n: 1, state: 'yes', lines: count.lines, at: later } as Kinds['payrun'])
    const eve = text(on, 'payrun', '2026-03', 'eve')!; expect([line.weeks, line.due]).toEqual([sum, line.sum - sum]); expect(eve.all).toContain('Paid by the week'); expect(eve.all).toContain('Room'); expect(eve.all).not.toContain('7,777'); expect(text(on, 'payrun', '2026-03', 'dee')!.all).toContain('7,777'); expect(text(on, 'payrun', '2026-03')).toBeUndefined()
    // The books: the month costs all of it, and the money that left for the week is not a second cost.
    const today = '2026-04-02', bill = { ...by, id: 'w', way: 'out', number: 'w', who: 'eve', heap: 'Wages', lines: [{ id: 'l', words: 'Pay', count: 1, price: sum }], tax: '0', currency: 'USD', sent: '2026-03-20', due: '2026-03-20', paid: '2026-03-20', state: 'paid' } as unknown as Kinds['bill']; on.put('bill', bill)
    on.patch('house', 'house', { ledger: { on: true } as House['ledger'] }); const all = balancesAt(entriesOf(on, today), '9999'), whole = count.lines.reduce((n, one) => n + one.sum, 0); expect([all.get('c:wages'), all.get('payOwed')]).toEqual([whole, sum - whole])
  })
})

describe('what is typed about overtime and breaks', () => {
  const typed = (after = '', at = '', over = '', takes = '') => ({ after, at, over, takes })
  it('reads both of a pair or none, and half hours', () => { expect([extrasOf(typed()), extrasOf(typed('37,5', '150')), extrasOf(typed('', '', '6', '30')), typedFrom({ over: { after: 37.5, bps: 15_000 }, pause: { over: 360, takes: 30 } })]).toEqual([{}, { over: { after: 37.5, bps: 15_000 } }, { pause: { over: 360, takes: 30 } }, typed('37.5', '150', '6', '30')]) })
  it('refuses half of a pair, words, and what nobody can mean', () => { for (const one of [typed('38'), typed('', '150'), typed('38', '50'), typed('many', '150'), typed('200', '150'), typed('', '', '6'), typed('', '', '0.25', '30'), typed('', '', '6', '-5')]) expect(extrasOf(one), JSON.stringify(one)).toBe(false) })
})

describe('on the server', () => {
  const folder: string[] = [], opened: Served[] = []; afterEach(async () => { for (const one of opened.splice(0)) await one.close(); for (const one of folder.splice(0)) rmSync(one, { recursive: true, force: true }) })
  const HOURS: Role = { ...by, id: 'hours', name: 'Hours', icon: 'Clock:info', order: 1, opens: ['time'], tables: {}, parts: { hours: { sees: 'all' } } } as unknown as Role
  const start = async (more: Held = {}) => { const at = mkdtempSync(join(tmpdir(), 'weeks-')); folder.push(at); const all = held({ terms: [terms('eve', '2026-01-01', 'hour', 1000)], shift: five('eve'), role: [HOURS], person: [...PEOPLE, person('hal', { roles: ['hours'] })], ...more }), on = await serve({ keep: sqliteKeep(at), first: () => all }); opened.push(on); return on }
  const change = (of: Kind, item: string, had: unknown, now: unknown, who: string): Change => ({ id: newId(), of, item, was: had, now, by: who, at: Date.now() }) as Change, id = `eve ${MON}`
  const see = (on: Served, who: string): Held => Object.fromEntries(KINDS.map((of) => [of, on.box.all(of).filter((one) => sees(on.box, who, of, one as never)).map((one) => asSeen(on.box, who, of, one as never))])) as Held
  const said = (more: Partial<Week> = {}) => ({ id, who: 'eve', monday: MON, state: 'sent', minutes: 1, at: 5, ...more }) as Week, patch = async (on: Served, who: string, now: Partial<Week>) => { const had = on.box.one('week', id)!; await on.write(who, [change('week', id, Object.fromEntries(Object.keys(now).map((key) => [key, had[key as 'by'] ?? null])), Object.fromEntries(Object.entries(now).map(([key, one]) => [key, one ?? null])), who)]) }
  it('counts the week itself, whatever a page sends', async () => { const on = await start(); await on.write('eve', [change('week', id, null, said({ minutes: 9999, pay: { parts: [], sum: 1_000_000, months: {}, terms: [] } }), 'eve')]); expect(on.box.one('week', id)).toMatchObject({ minutes: 2400, days: [480, 480, 480, 480, 480, 0, 0], pay: { sum: 40_000 } }) })
  it('takes a yes only from whoever may, and only to what stands there now', async () => {
    const on = await start(); await on.write('eve', [change('week', id, null, said(), 'eve')]); const yes = (who: string, saw?: Week['saw']) => patch(on, who, { state: 'yes', by: who, at: 6, ...(saw ? { saw } : {}) })
    await expect(yes('eve', { minutes: 2400 })).rejects.toThrow('Somebody else'); await expect(yes('dee', { minutes: 2400 })).rejects.toThrow(); await expect(yes('cy')).rejects.toThrow('Look at what changed'); await expect(yes('cy', { minutes: 2400, cents: 1 })).rejects.toThrow('Look at what changed')
    await on.write('ann', [change('shift', `eve ${DAYS[0]} 09:00`, { end: moment(`${DAYS[0]}T17:00`), fixes: null }, { end: moment(`${DAYS[0]}T18:00`), fixes: [{ id: 'f', by: 'ann', at: 6, why: 'Closed later', was: { start: moment(`${DAYS[0]}T09:00`), end: moment(`${DAYS[0]}T17:00`) } }] }, 'ann')]); await expect(yes('cy', { minutes: 2400, cents: 40_000 })).rejects.toThrow('Look at what changed')
    await expect(patch(on, 'cy', { state: 'back', by: 'cy', at: 7 })).rejects.toThrow('Say why first'); await patch(on, 'cy', { state: 'back', by: 'cy', at: 7, why: 'An hour more on Monday' }); await patch(on, 'eve', { state: 'sent', by: undefined, why: undefined, at: 8 }); expect(on.box.one('week', id)).toMatchObject({ minutes: 2460, pay: { sum: 41_000 } }); await yes('cy', { minutes: 2460, cents: 41_000 }); expect(on.box.one('week', id)!.state).toBe('yes')
  })
  it('hours of a week that is handed in are not theirs to change; a clock that runs may still stop', async () => {
    const on = await start({ shift: [...five('eve'), shift('eve', '2026-03-15', '20:00', undefined)] }); await on.write('eve', [change('week', id, null, said(), 'eve')]); const one = on.box.one('shift', `eve ${DAYS[0]} 09:00`)!
    await expect(on.write('eve', [change('shift', one.id, { end: one.end }, { end: one.end! + 60_000 }, 'eve')])).rejects.toThrow('handed in'); await expect(on.write('eve', [change('shift', 'new', null, { ...shift('eve', '2026-03-14', '09:00', '10:00'), id: 'new' }, 'eve')])).rejects.toThrow('handed in'); await expect(on.write('eve', [change('shift', one.id, one, null, 'eve')])).rejects.toThrow('handed in')
    await on.write('eve', [change('shift', 'eve 2026-03-15 20:00', { end: null }, { end: moment('2026-03-15T21:00') }, 'eve')]); await on.write('eve', [change('shift', 'next', null, { ...shift('eve', '2026-03-16', '09:00', '10:00'), id: 'next' }, 'eve')])
  })
  it('what it is worth is seen by them, by those above them and by whoever pays; whoever sees all hours sees hours', async () => {
    const on = await start(); await on.write('eve', [change('week', id, null, said(), 'eve')]); const worth = (who: string) => see(on, who).week?.map((one) => one.pay?.sum)
    expect(['eve', 'cy', 'ann', 'hal', 'dee', 'bot'].map(worth)).toEqual([[40_000], [40_000], [40_000], [undefined], [], []]); expect(see(on, 'hal').week![0]!.minutes).toBe(2400)
  })
  it('the share of a week is set by whoever may see it, and paid by whoever pays', async () => {
    const on = await start(); await on.write('eve', [change('week', id, null, said({ bps: 10_000 }), 'eve')]).catch(() => {}); expect(on.box.one('week', id)?.bps).toBeUndefined(); if (!on.box.one('week', id)) await on.write('eve', [change('week', id, null, said(), 'eve')])
    await expect(patch(on, 'eve', { bps: 10_000 })).resolves.toBeUndefined(); expect(on.box.one('week', id)!.bps).toBeUndefined(); await expect(patch(on, 'cy', { bps: 10_001 })).rejects.toThrow(); await patch(on, 'cy', { bps: 300 }); await patch(on, 'cy', { state: 'yes', by: 'cy', at: 9, saw: { minutes: 2400, cents: 40_000 } })
    const pay = (who: string, cents: number) => patch(on, who, { paid: { on: '2026-03-20', of: { '2026-03': cents }, by: who, at: 9 } }); await expect(pay('cy', 40_000)).rejects.toThrow('Without a role you cannot'); await expect(pay('ann', 39_000)).rejects.toThrow('Look at what changed'); await pay('ann', 40_000); await expect(patch(on, 'ann', { state: 'back', why: 'x', by: 'ann' })).rejects.toThrow()
  })
  it('behind the second look the hours stay and the money goes; a yes needs no second look, a sum does', () => {
    const one = { ...said({ minutes: 60, saw: { minutes: 60, cents: 5 }, bps: 5 }), pay: { parts: [], sum: 5, months: {}, terms: [] } } as Week, here = { one: () => one } as never
    expect(veiled('week', one, one)).toEqual({ id, who: 'eve', monday: MON, state: 'sent', minutes: 60, at: 5, saw: { minutes: 60 } }); expect([touches(here, [change('week', id, { state: 'sent' }, { state: 'yes', saw: { minutes: 60 } }, 'cy')]), touches(here, [change('week', id, {}, { bps: 4 }, 'cy')])]).toEqual([false, true])
  })
  it('refuses pay that cannot be counted', async () => { const on = await start(), put = (more: Partial<Terms>) => on.write('ann', [change('terms', 'eve 2026-05-01', null, terms('eve', '2026-05-01', 'hour', 1000, more), 'ann')]); await expect(put({ over: { after: 38, bps: 5000 } })).rejects.toThrow(); await expect(put({ pause: { over: 20, takes: 30 } })).rejects.toThrow(); await expect(put({ in: 'euro' })).rejects.toThrow(); await put({ over: { after: 38, bps: 15_000 }, pause: { over: 360, takes: 30 }, in: 'EUR' }) })
})
