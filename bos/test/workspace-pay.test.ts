// What people are paid. The rules come from a partner's engine, with its tests written again on made-up names and sums: hours by the clock, a fixed sum by the
// day, a share by the rule that held on the day of the sale, and a month that stands once it is agreed.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { KINDS, newId, type Change, type Held, type Kind, type Kinds, type Order, type PayLine, type PayRun, type Person, type Role, type Share, type Shift, type Table, type Terms, type Week } from '../workspace/src/base/model.ts'
import { Box } from '../workspace/src/base/box.ts'
import { bpsFor, countMonth, half, lastDay, lookGroups, ownLine, ruleFor, runBalance, shareOf, sharesOf, sumDue, termsOn, visibleLooks, wrongAsk, wrongRun, wrongYes, type Look } from '../workspace/src/pay/run.ts'
import { agree, askPay, correctRunPayment, payRunPart, payRunRest, sayNo, setPaid } from '../workspace/src/pay/acts.ts'
import { weekBalance, wrongWeek } from '../workspace/src/pay/week.ts'
import { correctWeekPayment } from '../workspace/src/pay/week-acts.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const was = process.env.TZ
beforeAll(() => { process.env.TZ = 'UTC'; return () => { process.env.TZ = was } })
const by = { by: 'ann', at: 1 }, moment = (text: string) => Date.parse(`${text}Z`)
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', boss: 'ann', ...more })
const terms = (who: string, from: string, is: Terms['is'], cents: number, more: Partial<Terms> = {}): Terms => ({ ...by, id: `${who} ${from}`, who, from, is, cents, ...more })
const share = (id: string, from: string, bps: number | undefined, more: Partial<Share> = {}): Share => ({ ...by, id, from, ...(bps === undefined ? {} : { bps }), ...more })
const shift = (who: string, start: string, end: string | undefined, rest = 0): Shift => ({ id: `${who} ${start}`, who, start: moment(start), ...(end ? { end: moment(end) } : {}), ...(rest ? { rest } : {}) })
const TABLE = { ...by, id: 'goods', name: 'Goods', one: 'thing', icon: 'Box', order: 1, views: [], sell: { price: 'price', group: 'group' }, stock: { field: 'left', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'group', name: 'Group', type: 'choice', options: [{ id: 'l', name: 'Lamps', tone: 'info' }, { id: 't', name: 'Tables', tone: 'info' }] }, { id: 'left', name: 'Left', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money' }] } as unknown as Table
const goods = (id: string, group: string) => ({ ...by, id, table: 'goods', order: 1, made: 1, values: { name: id, group } }) as unknown as Kinds['row']
/** An order that is handed over on a day, and paid in full on another. */
const order = (id: string, whose: string, price: number, day: string, more: Partial<Order> = {}): Order => ({ id, number: id, who: 'Alder', lines: [{ id: 'l', words: 'Lamp', count: 1, price, tax: '0', stock: 'lamp' }], currency: 'USD', state: 'over', steps: [{ id: 's', to: 'over', by: 'ann', at: moment(`${day}T12:00`) }], by: whose, at: moment(`${day}T12:00`), ...more })
const paid = (id: string, amount: number, day: string) => ({ ...by, id: `p-${id}`, order: id, dir: 'in', how: 'bank', amount, currency: 'USD', at: moment(`${day}T13:00`) }) as unknown as Kinds['payment']
const PEOPLE = [person('ann', { access: 'owner', boss: undefined }), person('bo', { access: 'owner', boss: undefined }), person('cy'), person('dee'), person('eve', { boss: 'cy' }), person('bot', { agent: true })]
const held = (more: Held = {}): Held => { const start = bare({ name: 'Team', currency: 'USD', zone: 'UTC' }, { id: 'ann', name: 'ann' }); return { ...start, person: PEOPLE, role: [], table: [TABLE], row: [goods('lamp', 'l'), goods('desk', 't')], ...more } }
const box = (more: Held = {}) => { const one = new Box({ read: async () => ({}), write: async () => {} }, held(more)); return Object.assign(one, { as: (who: string) => { one.me = who; return one } }) }
const line = (on: Box, who: string, month = '2026-03', once: PayRun['once'] = []) => countMonth(on, month, once, moment('2026-05-01T00:00')).lines.find((one) => one.who === who)
const said = (one: PayLine | undefined) => one?.parts.map(({ is, cents, n }) => (n === undefined ? [is, cents] : [is, cents, n]))

describe('one line', () => {
  it('half a cent goes up, and a return takes back just what its sale gave', () => {
    expect([half(5, 10), half(4, 10), half(-5, 10), half(15, 10)]).toEqual([1, 0, -1, 2]); for (const base of [1, 99, 333, 1005, 12_345]) expect(shareOf(base, 250) + shareOf(-base, 250)).toBe(0)
    expect([lastDay('2026-02'), lastDay('2028-02'), lastDay('2026-12')]).toEqual(['2026-02-28', '2028-02-29', '2026-12-31'])
  })
  it('hours come from the clock in hundredths, without the rest; one still running is not paid and is said', () => {
    const on = box({ terms: [terms('cy', '2026-01-01', 'hour', 1850)], shift: [shift('cy', '2026-03-02T09:00', '2026-03-02T17:20', 30), shift('cy', '2026-03-03T09:00', undefined)] }), count = countMonth(on, '2026-03', [], moment('2026-03-03T12:00'))
    expect(said(count.lines[0])).toEqual([['hours', 14_486, 783]]); expect(count.looks.filter((one) => 'who' in one && one.who === 'cy')).toEqual([{ is: 'clock', who: 'cy' }])
  })
  it('a night over the end of the month is paid in both months, and an agreed week is not asked after', () => {
    const on = box({ terms: [terms('cy', '2026-01-01', 'hour', 1000)], shift: [shift('cy', '2026-03-31T22:00', '2026-04-01T06:00')], week: [{ id: 'cy 2026-03-30', who: 'cy', monday: '2026-03-30', minutes: 480, state: 'yes', at: 1 }] as never })
    expect([said(line(on, 'cy')), said(line(on, 'cy', '2026-04'))]).toEqual([[['hours', 2000, 200]], [['hours', 6000, 600]]]); expect(countMonth(on, '2026-03').looks.some((one) => one.is === 'week')).toBe(false); expect(countMonth(box({ terms: on.all('terms'), shift: on.all('shift') }), '2026-03', [], moment('2026-04-06T00:00')).looks).toContainEqual({ is: 'week', who: 'cy', monday: '2026-03-30', minutes: 120 })
  })
  it('assigns a Sunday-night UTC shift (Monday morning local) to the house timezone week', () => {
    const start = bare({ name: 'VN Team', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'ann', name: 'ann' })
    const hcmHeld: Held = { ...start, person: PEOPLE, role: [], table: [TABLE], row: [goods('lamp', 'l')], terms: [terms('cy', '2026-01-01', 'hour', 10_000)], shift: [shift('cy', '2026-03-01T23:30', '2026-03-02T07:30')] }
    const on = new Box({ read: async () => ({}), write: async () => {} }, hcmHeld)
    // 2026-03-01T23:30Z is Monday 2026-03-02 06:30 in Asia/Ho_Chi_Minh (UTC+7), so its week Monday is 2026-03-02.
    const count = countMonth(on, '2026-03', [], moment('2026-04-01T00:00'))
    expect(count.looks.filter((one) => one.is === 'week' && one.who === 'cy')).toEqual([{ is: 'week', who: 'cy', monday: '2026-03-02', minutes: 480 }])
  })
  it('a longer rest than the shift never takes anything away', () => expect(line(box({ terms: [terms('cy', '2026-01-01', 'hour', 1000)], shift: [shift('cy', '2026-03-02T09:00', '2026-03-02T09:20', 60)] }), 'cy')).toBeUndefined())
  it('a new rate counts from its day on', () => {
    const on = box({ terms: [terms('cy', '2026-01-01', 'hour', 1000), terms('cy', '2026-03-16', 'hour', 1200)], shift: [shift('cy', '2026-03-13T09:00', '2026-03-13T17:00'), shift('cy', '2026-03-16T09:00', '2026-03-16T17:00')] })
    expect(said(line(on, 'cy'))).toEqual([['hours', 8000, 800], ['hours', 9600, 800]]); expect([termsOn(on, 'cy', '2026-03-15')?.cents, termsOn(on, 'cy', '2026-03-16')?.cents, termsOn(on, 'cy', '2025-12-31')]).toEqual([1000, 1200, undefined])
  })
  it('a fixed sum does not look at hours; who joins or leaves in between is paid by the day', () => {
    const on = box({ person: [...PEOPLE.slice(0, 2), person('cy'), person('dee', { since: '2026-03-17' }), person('eve', { left: moment('2026-03-10T15:00') })], terms: ['cy', 'dee', 'eve'].map((who) => terms(who, '2026-01-01', 'month', 310_000)), shift: [shift('cy', '2026-03-02T09:00', '2026-03-02T17:00')] })
    expect([said(line(on, 'cy')), said(line(on, 'dee')), said(line(on, 'eve')), line(on, 'eve', '2026-04')]).toEqual([[['month', 310_000]], [['month', 150_000, 15]], [['month', 100_000, 10]], undefined])
  })
  it('more or less every month, and this month only', () => {
    const on = box({ terms: [terms('cy', '2026-01-01', 'month', 200_000, { always: [{ id: 'a', words: 'Phone', cents: 3000 }, { id: 'b', words: 'Room', cents: -20_000 }] })] })
    expect(line(on, 'cy', '2026-03', [{ id: 'x', who: 'cy', words: 'New year', cents: 5000 }, { id: 'y', who: 'dee', words: 'Thanks', cents: 1000 }])).toMatchObject({ sum: 188_000, before: 0, due: 188_000 }); expect(line(on, 'dee', '2026-03', [{ id: 'y', who: 'dee', words: 'Thanks', cents: 1000 }])?.sum).toBe(1000)
  })
  it('somebody whose pay nobody wrote down is asked after, never left out in silence; an owner and an agent are not', () => expect(countMonth(box({ terms: [terms('cy', '2026-01-01', 'sales', 0)] }), '2026-03').looks).toEqual([{ is: 'none', who: 'dee' }, { is: 'none', who: 'eve' }]))
  it('a running clock matters only for people paid by the hour, never for fixed-month or sales-only staff', () => {
    const on = box({
      terms: [terms('cy', '2026-01-01', 'hour', 1850), terms('dee', '2026-01-01', 'month', 300_000), terms('eve', '2026-01-01', 'sales', 0)],
      shift: [shift('cy', '2026-03-03T09:00', undefined), shift('dee', '2026-03-03T09:00', undefined), shift('eve', '2026-03-03T09:00', undefined)],
    })
    const clocks = countMonth(on, '2026-03', [], moment('2026-03-03T12:00')).looks.filter((one) => one.is === 'clock')
    expect(clocks).toEqual([{ is: 'clock', who: 'cy' }])
  })
})

describe('look at these first', () => {
  it('collapses more than two looks of the same kind into one line with names and first target, keeping two separate', () => {
    const twoClocks = lookGroups([{ is: 'clock', who: 'a' }, { is: 'clock', who: 'b' }])
    expect(twoClocks).toHaveLength(2)
    expect(twoClocks.every((one) => !one.grouped)).toBe(true)

    const fiveClocks = lookGroups(['a', 'b', 'c', 'd', 'e'].map((who): Look => ({ is: 'clock', who })))
    expect(fiveClocks).toHaveLength(1)
    expect(fiveClocks[0]).toMatchObject({ is: 'clock', grouped: true, many: 5, who: ['a', 'b', 'c', 'd', 'e'], first: { is: 'clock', who: 'a' } })

    const threeWeeks = lookGroups([
      { is: 'week', who: 'a', monday: '2026-03-02', minutes: 480 },
      { is: 'week', who: 'b', monday: '2026-03-02', minutes: 420 },
      { is: 'week', who: 'c', monday: '2026-03-09', minutes: 360 },
    ])
    expect(threeWeeks).toHaveLength(1)
    expect(threeWeeks[0]).toMatchObject({ is: 'week', grouped: true, many: 3, who: ['a', 'b', 'c'], first: { is: 'week', who: 'a', monday: '2026-03-02' } })
  })
  it('sorts wrong money and unagreed weeks first and running clocks last', () => {
    const raw: Look[] = [
      { is: 'clock', who: 'c1' },
      { is: 'week', who: 'w1', monday: '2026-03-02', minutes: 480 },
      { is: 'moved', who: 'm1', monday: '2026-03-02' },
      { is: 'cost', many: 2 },
      { is: 'none', who: 'n1' },
      { is: 'rate', who: 'r1', currency: 'EUR' },
    ]
    expect(lookGroups(raw).map((one) => one.is)).toEqual(['rate', 'none', 'cost', 'moved', 'week', 'clock'])
  })
  it('shows at most five lines before Show all, and every line once expanded', () => {
    const groups = lookGroups([
      { is: 'rate', who: 'r1', currency: 'EUR' },
      { is: 'none', who: 'n1' },
      { is: 'cost', many: 2 },
      { is: 'moved', who: 'm1', monday: '2026-03-02' },
      { is: 'week', who: 'w1', monday: '2026-03-02', minutes: 480 },
      { is: 'clock', who: 'c1' },
      { is: 'clock', who: 'c2' },
    ])
    expect(groups).toHaveLength(7)
    const collapsed = visibleLooks(groups, false)
    expect(collapsed.shown).toHaveLength(5)
    expect(collapsed.more).toBe(2)
    expect(collapsed.shown.every((one) => one.is !== 'clock')).toBe(true)

    const expanded = visibleLooks(groups, true)
    expect(expanded.shown).toHaveLength(7)
    expect(expanded.more).toBe(0)
  })
})

describe('a share of what was sold', () => {
  const sold = { day: '2026-03-10', who: 'cy', channel: 'web', group: 'Lamps', kind: 'shop', net: 10_000 }
  it('the newest rule of its reach that has begun holds, and one without a share ends it', () => {
    const rules = [share('a', '2026-01-01', 200), share('b', '2026-03-01', 300), share('c', '2026-04-01', 900)]
    expect([ruleFor(rules, sold)?.id, ruleFor(rules, { ...sold, day: '2026-02-28' })?.id, ruleFor([...rules, share('d', '2026-03-05', undefined)], sold)]).toEqual(['b', 'a', undefined])
  })
  it('the one that says the most wins: a person, then the goods, then the customer, then where it was sold', () => {
    const all = [share('any', '2026-01-01', 100), share('where', '2026-01-01', 200, { channel: 'web' }), share('kind', '2026-01-01', 300, { kind: 'shop' }), share('goods', '2026-01-01', 400, { group: 'Lamps' }), share('who', '2026-01-01', 500, { who: 'cy' }), share('other', '2026-01-01', 900, { who: 'dee' })]
    const order = []; for (let left = all; ;) { const one = ruleFor(left, sold); if (!one) break; order.push(one.id); left = left.filter((each) => each !== one) }
    expect(order).toEqual(['who', 'goods', 'kind', 'where', 'any'])
  })
  it('a large line gives more, from its step on', () => { const rule = share('a', '2026-01-01', 100, { steps: [{ over: 50_000, bps: 200 }, { over: 200_000, bps: 300 }] }); expect([49_999, 50_000, 250_000].map((base) => bpsFor(rule, base))).toEqual([100, 200, 300]) })
  it('counts once it is handed over and paid in full, on the later of both days', () => {
    const on = box({ share: [share('a', '2026-01-01', 500)], order: [order('o1', 'cy', 10_000, '2026-02-20'), order('o2', 'cy', 20_000, '2026-03-05'), order('o3', 'cy', 40_000, '2026-03-06')], payment: [paid('o1', 10_000, '2026-03-02'), paid('o2', 20_000, '2026-03-01'), paid('o3', 39_999, '2026-03-06')] })
    expect(sharesOf(on).map((one) => [one.id, one.counts, one.cents])).toEqual([['o1', '2026-03-02', 500], ['o2', '2026-03-05', 1000]]); expect(line(on, 'cy')).toMatchObject({ sum: 1500, parts: [{ is: 'share', base: 30_000, bps: 500, many: 2 }] })
  })
  it('what comes back later takes its share back that month, at the rate of its own sale, though the rule has changed since', () => {
    const back = [{ id: 'r', by: 'dee', at: moment('2026-04-08T10:00'), lines: [{ line: 'l', count: 1 }] }], on = box({ share: [share('a', '2026-01-01', 500), share('b', '2026-04-01', 1000)], order: [order('o1', 'cy', 10_000, '2026-03-05', { back: back as never })], payment: [paid('o1', 10_000, '2026-03-05')] })
    expect([line(on, 'cy')?.sum, line(on, 'cy', '2026-04')]).toMatchObject([500, { sum: -500, parts: [{ is: 'back', base: -10_000, bps: 500, cents: -500 }] }]); expect(line(on, 'dee', '2026-04')).toBeUndefined()
  })
  it('of what it earned: nothing for a sale at a loss, and a cost nobody knows is said', () => {
    const lots = (cents?: number): Held => ({ batch: [{ ...by, id: 'b', row: 'lamp', code: '', came: '2026-01-01', ...(cents === undefined ? {} : { cents }) }] as never, trip: [{ id: 'i', row: 'lamp', batch: 'b', do: 'in', n: 1, on: '2026-01-01', at: moment('2026-01-01T12:00'), by: 'ann' }, { id: 'o', row: 'lamp', batch: 'b', do: 'out', n: 1, on: '2026-03-05', at: moment('2026-03-05T12:00'), by: 'ann', order: 'o1' }] as never })
    const see = (cents?: number) => { const on = box({ ...lots(cents), share: [share('a', '2026-01-01', 1000, { earned: true })], order: [order('o1', 'cy', 10_000, '2026-03-05')], payment: [paid('o1', 10_000, '2026-03-05')], row: [{ ...goods('lamp', 'l'), lots: { by: 'first', at: 0, on: '2026-01-01' } } as never] }); return [line(on, 'cy')?.sum ?? 0, countMonth(on, '2026-03').looks.some((one) => one.is === 'cost')] }
    expect([see(6000), see(12_000), see()]).toEqual([[400, false], [0, false], [0, true]])
  })
})

describe('one month', () => {
  const now = moment('2026-04-02T09:00'), START = { terms: [terms('cy', '2026-01-01', 'month', 200_000), terms('dee', '2026-01-01', 'hour', 1000), terms('eve', '2026-01-01', 'sales', 0)], shift: [shift('dee', '2026-03-02T09:00', '2026-03-02T17:00')] }
  const run = (on: Box, who: string, more: Partial<PayRun> = {}): PayRun => { const count = countMonth(on, '2026-03', more.once, now); return { id: `2026-03.${count.n}`, month: '2026-03', n: count.n, state: 'asked', once: [], lines: count.lines, by: who, at: now, ...more } }
  it('an owner agrees, and not to their own proposal while there is another owner', () => {
    const on = box(START), one = run(on, 'ann'); expect([wrongYes(on, one, 'ann', now), wrongYes(on, one, 'cy', now), wrongYes(on, one, 'bo', now)]).toEqual(['own', 'owner', undefined])
    const alone = box({ ...START, person: PEOPLE.filter((each) => each.id !== 'bo') }); expect(wrongYes(alone, run(alone, 'ann'), 'ann', now)).toBeUndefined()
  })
  it('what changed since it was counted has to be counted again', () => {
    const on = box(START), one = run(on, 'ann'); on.put('shift', shift('dee', '2026-03-03T09:00', '2026-03-03T17:00')); expect(wrongYes(on, one, 'bo', now)).toBe('moved'); expect(wrongYes(on, run(on, 'ann'), 'bo', now)).toBeUndefined()
  })
  it('what was agreed stands; what was wrong is paid by another run, which needs a reason and a difference', () => {
    const on = box(START); askPay(on.as('ann'), countMonth(on, '2026-03', [], now), [], undefined, now); expect(agree(on.as('bo'), '2026-03.1', now)).toBeUndefined()
    const first = on.one('payrun', '2026-03.1')!; expect([first.state, sumDue(first.lines)]).toEqual(['yes', 208_000])
    expect(wrongAsk(on, countMonth(on, '2026-03', [], now), 'x', '2026-04-02')).toBe('same'); on.put('shift', shift('dee', '2026-03-03T09:00', '2026-03-03T14:00'))
    const again = countMonth(on, '2026-03', [], now); expect([again.n, sumDue(again.lines), wrongAsk(on, again, ' ', '2026-04-02')]).toEqual([2, 5000, 'why'])
    askPay(on.as('bo'), again, [], 'Tuesday was left out', now); expect(agree(on.as('ann'), '2026-03.2', now)).toBeUndefined(); const second = on.one('payrun', '2026-03.2')!
    expect([ownLine(second, 'dee')?.due, ownLine(second, 'cy'), ownLine(first, 'cy')?.due, on.one('payrun', '2026-03.1')]).toEqual([5000, undefined, 200_000, first])
    expect(on.all('notice').filter((one) => one.to === 'cy').length).toBe(1); expect(on.all('notice').filter((one) => one.to === 'dee').length).toBe(2)
  })
  it('a sum for this month only stays in the count of what comes after it', () => {
    const on = box(START), once = [{ id: 'x', who: 'cy', words: 'Thanks', cents: 5000 }]; askPay(on.as('ann'), countMonth(on, '2026-03', once, now), once, undefined, now); agree(on.as('bo'), '2026-03.1', now)
    expect(countMonth(on, '2026-03', [], now).lines.every((one) => one.due === 0)).toBe(true)
  })
  it('sent back with a reason it can be counted and proposed again; after the yes only the payment is written', () => {
    const on = box(START); askPay(on.as('ann'), countMonth(on, '2026-03', [], now), [], undefined, now); expect(sayNo(on.as('bo'), '2026-03.1', ' ')).toBe('why'); expect(sayNo(on.as('bo'), '2026-03.1', 'Dee was ill')).toBeUndefined()
    const no = on.one('payrun', '2026-03.1')!; expect([no.state, no.said?.why]).toEqual(['no', 'Dee was ill']); askPay(on.as('ann'), countMonth(on, '2026-03', [], now), [], undefined, now); agree(on.as('bo'), no.id, now); const yes = on.one('payrun', no.id)!; expect(yes.said).toMatchObject({ by: 'bo' })
    setPaid(on.as('ann'), yes.id, '2026-04-03'); expect(on.one('payrun', yes.id)?.paid?.on).toBe('2026-04-03')
    expect([wrongRun(on, yes, { ...yes, lines: [] }, 'bo', now), wrongRun(on, yes, null, 'bo', now), wrongRun(on, yes, { ...yes, paid: { on: '2026-04-03', by: 'cy', at: now } }, 'bo', now)]).toEqual(['fixed', 'fixed', 'name'])
  })
  it('not before the month has begun, not twice at once, and not with sums of one’s own', () => {
    const on = box(START), count = countMonth(on, '2026-03', [], now), one = run(on, 'ann'); expect(wrongAsk(on, count, undefined, '2026-02-27')).toBe('early')
    expect(wrongRun(on, null, { ...one, lines: one.lines.map((each) => ({ ...each, due: each.due + 1 })) }, 'ann', now)).toBe('moved'); expect(wrongRun(on, null, { ...one, state: 'yes' }, 'ann', now)).toBe('fixed'); expect(wrongRun(on, null, one, 'bo', now)).toBe('name')
    on.put('payrun', one); expect(wrongAsk(on, count, undefined, '2026-04-02')).toBe('state')
  })
})

describe('on the server', () => {
  const folder: string[] = [], opened: Served[] = []; afterEach(async () => { for (const one of opened.splice(0)) await one.close(); for (const one of folder.splice(0)) rmSync(one, { recursive: true, force: true }) })
  const OPENS: Role = { ...by, id: 'books', name: 'Books', icon: 'Wallet:info', order: 1, opens: ['pay'], tables: {}, parts: { wages: { sees: 'all', add: true, change: true }, hours: { sees: 'all' }, orders: { sees: 'all' }, bills: { sees: 'all' } } } as unknown as Role
  const NONE: Role = { ...OPENS, id: 'none', name: 'None', parts: { wages: { sees: 'none' } } } as unknown as Role
  const start = async (more: Held = {}) => {
    const at = mkdtempSync(join(tmpdir(), 'pay-')); folder.push(at); const all = held({ role: [OPENS, NONE], person: [...PEOPLE.filter((one) => one.id !== 'dee'), person('dee', { roles: ['none'] }), person('mo', { roles: ['books'] })], terms: [terms('cy', '2026-01-01', 'month', 200_000), terms('dee', '2026-01-01', 'month', 150_000), terms('eve', '2026-01-01', 'month', 100_000), terms('mo', '2026-01-01', 'month', 90_000)], ...more })
    const on = await serve({ keep: sqliteKeep(at), first: () => all }); opened.push(on); return { on }
  }
  const month = new Date().toISOString().slice(0, 7), change = (of: Kind, item: string, was: unknown, now: unknown, who: string): Change => ({ id: newId(), of, item, was, now, by: who, at: Date.now() }) as Change
  /** What of it reaches somebody. */
  const see = (on: Served, who: string): Held => Object.fromEntries(KINDS.map((of) => [of, on.box.all(of).filter((one) => sees(on.box, who, of, one as never)).map((one) => asSeen(on.box, who, of, one as never))])) as Held
  it('everybody reads their own pay and nobody else’s, whatever their role; whoever keeps the wages reads all of it', async () => {
    const { on } = await start({ share: [share('s', '2026-01-01', 100, { who: 'cy' }), share('all', '2026-01-01', 50)] }), who = (id: string) => [see(on, id).terms?.map((one) => one.who).sort(), see(on, id).share?.map((one) => one.id).sort()]
    expect([who('cy'), who('dee'), who('eve'), who('mo'), who('ann'), who('bot')]).toEqual([[['cy', 'eve'], ['all', 's']], [['dee'], ['all']], [['eve'], ['all']], [['cy', 'dee', 'eve', 'mo'], ['all', 's']], [['cy', 'dee', 'eve', 'mo'], ['all', 's']], [[], []]])
  })
  it('a month goes from whoever keeps the wages to an owner; then each finds their own line in it', async () => {
    const { on } = await start(), here = new Box({ read: async () => ({}), write: async () => {} }, see(on, 'mo')), count = countMonth(here, month), id = `${month}.1`, one: PayRun = { id, month, n: 1, state: 'asked', once: [], lines: count.lines, by: 'mo', at: Date.now() }
    await expect(on.write('cy', [change('payrun', id, null, { ...one, by: 'cy' }, 'cy')])).rejects.toThrow(); await expect(on.write('mo', [change('payrun', id, null, { ...one, lines: one.lines.slice(1) }, 'mo')])).rejects.toThrow('Count it again')
    await on.write('mo', [change('payrun', id, null, one, 'mo')]); expect([see(on, 'cy').payrun, see(on, 'mo').payrun?.length]).toEqual([[], 1]); const yes = { ...one, state: 'yes', said: { by: 'mo', at: Date.now() } }
    await expect(on.write('mo', [change('payrun', id, one, yes, 'mo')])).rejects.toThrow('Only an owner'); await on.write('ann', [change('payrun', id, one, { ...yes, said: { ...yes.said, by: 'ann' } }, 'ann')])
    expect(['cy', 'dee', 'mo', 'bot'].map((who) => see(on, who).payrun?.map((run) => run.lines.map((each) => each.who).sort()))).toEqual([[['cy']], [['dee']], [['cy', 'dee', 'eve', 'mo']], []])
    const kept = see(on, 'ann').payrun![0]!; await expect(on.write('ann', [change('payrun', id, kept, { ...kept, lines: [] }, 'ann')])).rejects.toThrow('stays as it was made'); await on.write('mo', [change('payrun', id, kept, { ...kept, paid: { on: `${month}-28`, by: 'mo', at: 1 } }, 'mo')])
  })
  it('nobody writes their own pay but an owner, no share begins in a month that is agreed, and an agent has no part in it', async () => {
    const { on } = await start({ payrun: [{ ...by, id: '2026-03.1', month: '2026-03', n: 1, state: 'yes', once: [], lines: [] }] }), put = (who: string, of: Kind, item: { id: string }) => on.write(who, [change(of, item.id, null, { ...item, by: who }, who)])
    await expect(put('mo', 'terms', terms('mo', '2026-06-01', 'month', 1))).rejects.toThrow('Somebody else'); await put('mo', 'terms', terms('cy', '2026-06-01', 'month', 210_000)); await expect(put('cy', 'terms', terms('eve', '2026-06-01', 'month', 1))).rejects.toThrow('Without a role you cannot')
    await expect(put('mo', 'share', share('x', '2026-03-31', 100))).rejects.toThrow('That month is agreed'); await put('mo', 'share', share('y', '2026-04-01', 100)); await expect(put('bot', 'share', share('z', '2026-04-01', 100))).rejects.toThrow()
  })
  it('pays a month in parts, refuses overpayment with the exact sum left, keeps corrections immutable, hides other people’s parts, and lets only one concurrent payer through', async () => {
    const { on } = await start()
    const runId = '2026-03.1'
    const run: PayRun = {
      id: runId, month: '2026-03', n: 1, state: 'yes', once: [], by: 'mo', at: 1, said: { by: 'ann', at: 2 },
      lines: [
        { who: 'cy', parts: [{ is: 'month', cents: 74_000 }], sum: 74_000, before: 0, due: 74_000 },
        { who: 'dee', parts: [{ is: 'month', cents: 50_000 }], sum: 50_000, before: 0, due: 50_000 },
      ],
    }
    on.box.put('payrun', run)
    const p1 = { id: 'p-cy-1', who: 'cy', kind: 'advance' as const, cents: 30_000, on: '2026-03-15', by: 'ann', at: 10, note: 'Mid-month' }
    await on.write('ann', [change('payrun', runId, run, { ...run, payments: [p1] }, 'ann')])
    const after1 = on.box.one('payrun', runId)!
    expect(after1.paid).toBeUndefined()
    expect(runBalance(after1).byPerson.get('cy')).toEqual({ due: 74_000, paid: 30_000, left: 44_000, over: 0 })

    // Employee sees only their own payments, never a colleague's.
    expect(see(on, 'cy').payrun![0]!.payments?.map((one) => one.who)).toEqual(['cy'])
    expect(see(on, 'dee').payrun![0]!.payments).toEqual([])

    // Marking paid while money is still left is refused.
    await expect(on.write('ann', [change('payrun', runId, after1, { ...after1, paid: { on: '2026-03-31', by: 'ann', at: 11 } }, 'ann')])).rejects.toThrow()

    // Overpayment (+1 cent over $440.00 left) is refused with the exact sum left.
    const over = { id: 'p-cy-over', who: 'cy', kind: 'part' as const, cents: 44_001, on: '2026-03-20', by: 'ann', at: 12 }
    await expect(on.write('ann', [change('payrun', runId, after1, { ...after1, payments: [p1, over] }, 'ann')])).rejects.toThrow('$440.00')

    // Editing or removing an already paid line is refused.
    await expect(on.write('ann', [change('payrun', runId, after1, { ...after1, payments: [{ ...p1, cents: 20_000 }] }, 'ann')])).rejects.toThrow('stays as it was made')
    await expect(on.write('ann', [change('payrun', runId, after1, { ...after1, payments: [] }, 'ann')])).rejects.toThrow('stays as it was made')

    // Correction without a reason is refused; with who, when, why it appends as its own line.
    const noWhy = { id: 'p-cy-c0', who: 'cy', kind: 'correction' as const, cents: -5_000, on: '2026-03-21', by: 'ann', at: 13 }
    await expect(on.write('ann', [change('payrun', runId, after1, { ...after1, payments: [p1, noWhy] }, 'ann')])).rejects.toThrow()
    const corr = { ...noWhy, id: 'p-cy-c1', note: 'Duplicate transfer returned' }
    await on.write('ann', [change('payrun', runId, after1, { ...after1, payments: [p1, corr] }, 'ann')])
    const afterCorr = on.box.one('payrun', runId)!
    expect(afterCorr.payments).toHaveLength(2)
    expect(runBalance(afterCorr).byPerson.get('cy')).toEqual({ due: 74_000, paid: 25_000, left: 49_000, over: 0 })

    // Agent cannot pay a month.
    const botPay = { id: 'p-bot', who: 'cy', kind: 'part' as const, cents: 1000, on: '2026-03-22', by: 'bot', at: 14 }
    await expect(on.write('bot', [change('payrun', runId, afterCorr, { ...afterCorr, payments: [...afterCorr.payments!, botPay] }, 'bot')])).rejects.toThrow()

    // Two people paying Cy at the exact same second: one goes through, the other hears why with what is left.
    const payA = { id: 'p-race-a', who: 'cy', kind: 'part' as const, cents: 30_000, on: '2026-03-25', by: 'ann', at: 15 }
    const payB = { id: 'p-race-b', who: 'cy', kind: 'part' as const, cents: 30_000, on: '2026-03-25', by: 'bo', at: 15 }
    const [rA, rB] = await Promise.allSettled([
      on.write('ann', [change('payrun', runId, afterCorr, { ...afterCorr, payments: [...afterCorr.payments!, payA] }, 'ann')]),
      on.write('bo', [change('payrun', runId, afterCorr, { ...afterCorr, payments: [...afterCorr.payments!, payB] }, 'bo')]),
    ])
    expect([rA.status, rB.status].sort()).toEqual(['fulfilled', 'rejected'])
    const lost = rA.status === 'rejected' ? rA.reason : (rB as PromiseRejectedResult).reason
    expect(String(lost)).toContain('$190.00')

    // Paying what remains for both people stamps `paid`; clearing `paid` without a correction is refused.
    const beforeFinal = on.box.one('payrun', runId)!
    const restCy = { id: 'p-cy-rest', who: 'cy', kind: 'part' as const, cents: 19_000, on: '2026-03-31', by: 'ann', at: 16 }
    const restDee = { id: 'p-dee-rest', who: 'dee', kind: 'part' as const, cents: 50_000, on: '2026-03-31', by: 'ann', at: 16 }
    await on.write('ann', [change('payrun', runId, beforeFinal, { ...beforeFinal, payments: [...beforeFinal.payments!, restCy, restDee], paid: { on: '2026-03-31', by: 'ann', at: 16 } }, 'ann')])
    const settled = on.box.one('payrun', runId)!
    expect(settled.paid?.on).toBe('2026-03-31')
    expect(runBalance(settled)).toMatchObject({ due: 124_000, paid: 124_000, left: 0, over: 0 })
    await expect(on.write('ann', [change('payrun', runId, settled, { ...settled, paid: undefined }, 'ann')])).rejects.toThrow('stays as it was made')
  })
  it('handles concurrent week payers on the server, refuses agents, and reads a legacy whole-paid week and run unchanged', async () => {
    const { on } = await start()
    // Legacy kept week paid whole (no `payments` array): reads paid in full and refuses any extra part with $0.00 left.
    const legacyWeek = {
      id: 'cy 2026-02-02', who: 'cy', monday: '2026-02-02', state: 'yes' as const, minutes: 2400, at: 1, by: 'ann',
      pay: { parts: [{ is: 'hours' as const, n: 4000, rate: 1850, cents: 74_000 }], sum: 74_000, months: { '2026-02': 74_000 }, terms: [{ is: 'hour' as const, cents: 1850, from: '2026-01-01' }] },
      paid: { on: '2026-02-09', of: { '2026-02': 74_000 }, by: 'ann', at: 2 },
    }
    on.box.put('week', legacyWeek)
    expect(weekBalance(on.box, on.box.one('week', legacyWeek.id)!)).toMatchObject({ openSum: 74_000, paidSum: 74_000, left: 0, over: 0 })
    await expect(on.write('ann', [change('week', legacyWeek.id, legacyWeek, { ...legacyWeek, payments: [{ id: 'x', kind: 'part', cents: 100, on: '2026-02-10', by: 'ann', at: 3, of: { '2026-02': 100 } }] }, 'ann')])).rejects.toThrow('$0.00')

    // Legacy kept PayRun paid whole (no `payments` array): reads paid in full and refuses extra part on client and server.
    const legacyRun: PayRun = {
      id: '2026-02.1', month: '2026-02', n: 1, state: 'yes', once: [], by: 'mo', at: 1, said: { by: 'ann', at: 2 },
      lines: [{ who: 'cy', parts: [{ is: 'month', cents: 100_000 }], sum: 100_000, before: 0, due: 100_000 }],
      paid: { on: '2026-02-28', by: 'ann', at: 3 },
    }
    on.box.put('payrun', legacyRun)
    expect(runBalance(legacyRun)).toMatchObject({ due: 100_000, paid: 100_000, left: 0, over: 0 })
    expect(payRunPart(box({ payrun: [legacyRun] }).as('ann'), legacyRun.id, 'cy', 100, '2026-03-01')).toBe('over')
    await expect(on.write('ann', [change('payrun', legacyRun.id, legacyRun, { ...legacyRun, payments: [{ id: 'x', who: 'cy', kind: 'part', cents: 100, on: '2026-03-01', by: 'ann', at: 4 }] }, 'ann')])).rejects.toThrow('$0.00')

    // Concurrent payers on an open week: one wins, the other is refused with the remaining balance; agent refused.
    const openWeek = {
      id: 'dee 2026-03-02', who: 'dee', monday: '2026-03-02', state: 'yes' as const, minutes: 2400, at: 1, by: 'ann',
      pay: { parts: [{ is: 'hours' as const, n: 4000, rate: 1850, cents: 74_000 }], sum: 74_000, months: { '2026-03': 74_000 }, terms: [{ is: 'hour' as const, cents: 1850, from: '2026-01-01' }] },
    }
    on.box.put('week', openWeek)
    const wA = { id: 'wk-a', kind: 'part' as const, cents: 50_000, on: '2026-03-09', by: 'ann', at: 10, of: { '2026-03': 50_000 } }
    const wB = { id: 'wk-b', kind: 'part' as const, cents: 50_000, on: '2026-03-09', by: 'bo', at: 10, of: { '2026-03': 50_000 } }
    const [resA, resB] = await Promise.allSettled([
      on.write('ann', [change('week', openWeek.id, openWeek, { ...openWeek, payments: [wA] }, 'ann')]),
      on.write('bo', [change('week', openWeek.id, openWeek, { ...openWeek, payments: [wB] }, 'bo')]),
    ])
    expect([resA.status, resB.status].sort()).toEqual(['fulfilled', 'rejected'])
    const err = resA.status === 'rejected' ? resA.reason : (resB as PromiseRejectedResult).reason
    expect(String(err)).toContain('$240.00')
    const curWk = on.box.one('week', openWeek.id)!
    await expect(on.write('bot', [change('week', openWeek.id, curWk, { ...curWk, payments: [...curWk.payments!, { id: 'wk-bot', kind: 'part', cents: 1000, on: '2026-03-10', by: 'bot', at: 11, of: { '2026-03': 1000 } }] }, 'bot')])).rejects.toThrow()
  })
  it('payRunPart, payRunRest, and correctRunPayment enforce seen balance, one-tap rest, and corrections', () => {
    const on = box({
      payrun: [{
        id: '2026-03.1', month: '2026-03', n: 1, state: 'yes', once: [], by: 'ann', at: 1, said: { by: 'bo', at: 2 },
        lines: [{ who: 'cy', parts: [{ is: 'month', cents: 74_000 }], sum: 74_000, before: 0, due: 74_000 }],
      }],
    })
    expect(payRunPart(on.as('bot'), '2026-03.1', 'cy', 30_000, '2026-03-15')).toBe('role')
    expect(payRunPart(on.as('ann'), '2026-03.1', 'cy', 30_000, '2026-03-15', { seen: 70_000 })).toBe('moved')
    expect(payRunPart(on.as('ann'), '2026-03.1', 'cy', 30_000, '2026-03-15', { kind: 'advance', seen: 74_000, note: 'Half' })).toBeUndefined()
    expect(on.one('payrun', '2026-03.1')!.paid).toBeUndefined()
    expect(payRunRest(on.as('ann'), '2026-03.1', 'cy', '2026-03-20', { seen: 74_000 })).toBe('moved')
    expect(payRunRest(on.as('ann'), '2026-03.1', 'cy', '2026-03-20', { seen: 44_000 })).toBeUndefined()
    expect(on.one('payrun', '2026-03.1')!.paid?.on).toBe('2026-03-20')
    expect(setPaid(on.as('ann'), '2026-03.1', undefined)).toBe('fixed')
    expect(correctRunPayment(on.as('ann'), '2026-03.1', 'cy', -10_000, '2026-03-21', '')).toBe('why')
    expect(correctRunPayment(on.as('ann'), '2026-03.1', 'cy', -10_000, '2026-03-21', 'Overpaid bonus')).toBeUndefined()
    expect(on.one('payrun', '2026-03.1')!.paid).toBeUndefined()
    expect(runBalance(on.one('payrun', '2026-03.1')!).byPerson.get('cy')).toEqual({ due: 74_000, paid: 64_000, left: 10_000, over: 0 })
  })
  it('gives one person money back on a month or a week paid in one go, and nobody reads as unpaid', () => {
    const line = (who: string, due: number): PayLine => ({ who, parts: [{ is: 'month', cents: due }], sum: due, before: 0, due }), id = '2026-02.1', paid = { on: '2026-03-01', by: 'bo', at: 2 }
    const whole: PayRun = { id, month: '2026-02', n: 1, state: 'yes', at: 1, by: 'ann', once: [], lines: [line('cy', 100_000), line('dee', 60_000)], paid }
    const on = box({ payrun: [whole] }).as('ann')
    expect(correctRunPayment(on, id, 'cy', -5_000, '2026-03-10', 'Counted a day twice')).toBeUndefined()
    const after = on.one('payrun', id)!, each = runBalance(after).byPerson
    expect(each.get('dee')).toEqual({ due: 60_000, paid: 60_000, left: 0, over: 0 }); expect(each.get('cy')).toEqual({ due: 100_000, paid: 95_000, left: 5_000, over: 0 })
    expect(after.payments!.map((one) => [one.who, one.cents, one.on, one.by])).toEqual([['cy', 100_000, paid.on, 'bo'], ['dee', 60_000, paid.on, 'bo'], ['cy', -5_000, '2026-03-10', 'ann']])
    expect(wrongRun(on, whole, after, 'ann')).toBeUndefined()
    // The refund alone, without what was paid before it, is no way round.
    expect(wrongRun(on, whole, { ...after, payments: after.payments!.slice(-1) }, 'ann')).toBeTruthy()

    const week: Week = { id: 'cy 2026-02-02', who: 'cy', monday: '2026-02-02', state: 'yes', minutes: 2400, at: 1, by: 'ann', paid: { on: '2026-02-09', of: { '2026-02': 74_000 }, by: 'bo', at: 2 },
      pay: { parts: [{ is: 'hours', n: 4000, cents: 74_000 }], sum: 74_000, months: { '2026-02': 74_000 }, terms: [{ is: 'hour', cents: 1850, from: '2026-01-01' }] } }
    const weeks = box({ week: [week] }).as('ann')
    expect(correctWeekPayment(weeks, week.id, -4_000, '2026-02-11', 'One hour too many', '')).toBeUndefined()
    const next = weeks.one('week', week.id)!
    expect(weekBalance(weeks, next)).toMatchObject({ openSum: 74_000, paidSum: 70_000, left: 4_000, over: 0 }); expect(next.payments!.map((one) => [one.cents, one.on, one.by])).toEqual([[74_000, '2026-02-09', 'bo'], [-4_000, '2026-02-11', 'ann']])
    expect(wrongWeek(weeks, week, next, weeks.one('person', 'ann')!)).toBeUndefined(); expect(wrongWeek(weeks, week, { ...next, payments: next.payments!.slice(-1) }, weeks.one('person', 'ann')!)).toBeTruthy()
  })
})
