// origin: siso build. The morning paper: the biggest thing leads, a bad day is told like a good one, nobody reads in it what they may not
// see, and it comes once, on a day the house works, to whoever asked for it.
import { beforeAll, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import type { Bill, Goal, Held, Person, Row, Table, Thread, Turn } from '../workspace/src/base/model.ts'
import { sample } from '../workspace/src/sample.ts'
import { bring, comesNow } from '../workspace/src/paper/boy.ts'
import { aloud, editionOf, inShort, stretchOf } from '../workspace/src/paper/edition.ts'
import { dayKey } from '../workspace/src/fields/values.ts'

beforeAll(() => setLocale('en'))
const HOUR = 3_600_000, DAY = 24 * HOUR, at = (text: string) => new Date(text).getTime()
// A Wednesday, at breakfast.
const now = at('2027-03-03T08:00'), yesterday = at('2027-03-02T15:00')
const TABLE: Table = { id: 'jobs', name: 'Jobs', one: 'Job', icon: 'Hammer', order: 1, views: [], by: 'ann', at: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'state', name: 'State', type: 'choice', options: [{ id: 'on', label: 'On', tone: 'info' }, { id: 'done', label: 'Done', tone: 'ok' }] }, { id: 'who', name: 'Who', type: 'person' }, { id: 'price', name: 'Price', type: 'money' }] }
const person = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id === 'ann' ? 'Ann Lee' : 'Bob Ray', role: '', team: '', email: '', access: 'member', since: '2026-03-02', ...part })
const bill = (id: string, part: Partial<Bill> = {}): Bill => ({ id, way: 'in', number: id, who: 'Kay & Co', lines: [{ id: 'l', words: 'Work', count: 1, price: 120_000 }], tax: '0', currency: 'EUR', sent: '2027-02-10', due: '2027-03-10', state: 'sent', by: 'ann', at: 1, ...part })
const row = (id: string, values: Row['values'], part: Partial<Row> = {}): Row => ({ id, table: 'jobs', order: 1, values: { name: id, ...values }, by: 'ann', at: 1, made: 1, ...part })
const open = (held: Held = {}, days = [1, 2, 3, 4, 5]) => { const box = new Box({ read: async () => ({}), write: async () => {} }, { house: [{ id: 'house', name: 'Quay', look: 'day', mode: 'light', currency: 'EUR', zone: 'UTC', lang: 'en', ground: '', places: [], me: 'ann', work: { days, hours: 40 } as never }], person: [person('ann', { access: 'owner' }), person('bob')], table: [TABLE], ...held }); box.me = 'ann'; return box }

describe('what is in it', () => {
  it('tells of the last day the house worked, and of the weekend with it', () => {
    expect(stretchOf(open(), now)).toEqual({ from: at('2027-03-02T00:00'), until: at('2027-03-03T00:00') })
    expect(stretchOf(open(), at('2027-03-01T08:00'))).toEqual({ from: at('2027-02-26T00:00'), until: at('2027-03-01T00:00') })
    expect(stretchOf(open({}, [1, 2, 3, 4, 5, 6, 7]), at('2027-03-01T08:00')).from).toBe(at('2027-02-28T00:00'))
  })
  it('puts the biggest thing first, and does not fill the page with one kind of it', () => {
    const goal: Goal = { id: 'g', name: 'Forty clinics', from: '2027-01-01', ask: { of: 'table', table: 'jobs', figure: 'many' }, won: { at: yesterday, who: ['bob'] } } as unknown as Goal
    const held: Held = { bill: [bill('7', { state: 'paid', paid: '2027-03-02' }), bill('8', { due: '2027-03-02' })], row: [row('Roof', { state: 'done', who: ['bob'], price: 4000 }, { done: yesterday })] }
    const one = editionOf(open(held), now); expect(one.lead).toMatchObject({ sort: 'money', head: 'Kay & Co paid €1,200' }); expect(one.lead.body).toContain('on time'); expect(one.more.map((each) => each.sort)).toEqual(['work', 'money'])
    expect(one.more[0]).toMatchObject({ head: 'Roof is done', body: 'Worth €4,000. Bob saw it through.' }); expect(one.more[1]).toMatchObject({ head: 'Kay & Co did not pay on time' }); expect(one.money).toMatchObject({ in: 120_000, owed: 120_000, late: 120_000, lateMany: 1 }); expect(one.money!.weeks.at(-1)!.sum).toBe(120_000)
    expect(editionOf(open({ ...held, goal: [goal] }), now).lead.head).toBe('Reached: Forty clinics')
  })
  it('says one sum that is late, in its story and in its box: money already sent is on its way, and not late', () => {
    const sent = (id: string, bill: string, cents: number) => ({ id, how: 'transfer', bill, cents, currency: 'EUR', on: '2027-03-02', by: 'ann', at: yesterday })
    const bills = [bill('8', { due: '2027-03-02' }), bill('9', { due: '2027-02-20', who: 'Finch' }), bill('10', { due: '2027-02-20', who: 'Moss' })], told = (transit: ReturnType<typeof sent>[]) => { const one = editionOf(open({ bill: bills, transit } as unknown as Held), now); return { ...one, story: [one.lead, ...one.more].find((each) => each.id === 'missed') } }
    expect(told([]).story?.body).toBe('€1,200 was due. Together €3,600 is late now.'); expect(told([]).money?.late).toBe(360_000)
    const some = told([sent('a', '9', 120_000), sent('b', '10', 20_000)]); expect(some.money?.late).toBe(220_000); expect(some.story?.body).toBe('€1,200 was due. Together €2,200 is late now.')
    expect(told([sent('a', '9', 120_000), sent('b', '10', 120_000)]).story?.body).toBe('€1,200 was due. It is the only one that is late.')
    // Kay & Co has sent it: nobody reads in the morning that they did not pay.
    expect(told([sent('a', '8', 120_000)]).story).toBeUndefined()
  })
  it('says so when there was nothing, and counts nothing that was before or is thrown away', () => {
    const one = editionOf(open({ bill: [bill('7', { state: 'paid', paid: '2027-02-20' })], row: [row('Roof', { state: 'done', price: 4000 }, { done: yesterday, bin: 1 }), row('Wall', { state: 'done', price: 4000 }, { done: yesterday - 3 * DAY })] }), now)
    expect(one.lead.head).toBe('A quiet day'); expect(one.more).toEqual([]); expect(one.work.done).toBe(0)
  })
  it('knows how long customers waited, and who still does', () => {
    const talk = (id: string, part: Partial<Thread>): Thread => ({ id, wire: 'web', who: { name: id }, state: 'waiting', read: {}, at: yesterday, made: yesterday, ...part }), turn = (id: string, thread: string, way: Turn['way'], when: number) => ({ id, thread, way, at: when, words: 'x', state: 'sent' }) as Turn
    const one = editionOf(open({ thread: [talk('Kay', {}), talk('Leo', { state: 'open', since: yesterday - 3 * HOUR })], turn: [turn('1', 'Kay', 'in', yesterday), turn('2', 'Kay', 'out', yesterday + 12 * 60_000), turn('3', 'Leo', 'in', yesterday - 3 * HOUR)] }), now)
    expect(one.customers).toMatchObject({ wrote: 2, answered: 1, wait: 12 }); expect([one.lead, ...one.more].map((each) => each.head)).toContain('2 new people wrote to us')
  })
  it('holds no money for whoever is shown no invoices, and nothing of customers for a guest', () => {
    const box = open({ row: [row('Roof', { state: 'done', who: ['bob'] }, { done: yesterday })] }); box.me = 'bob'; expect(editionOf(box, now).money).toBeUndefined()
    const guest = open({ person: [person('ann', { access: 'guest' })], thread: [{ id: 't', wire: 'web', who: { name: 'Kay' }, state: 'open', since: 1, read: {}, at: yesterday, made: yesterday }] }); expect(editionOf(guest, now).customers).toBeUndefined()
  })
  it('stands for the whole sample, in one breath and read aloud', () => {
    const box = new Box({ read: async () => ({}), write: async () => {} }, sample()); box.me = 'ines'; const one = editionOf(box)
    expect(one.more).toHaveLength(4); expect(inShort(box, one).startsWith(`${one.lead.head}.`)).toBe(true); expect(aloud(box, one).split('\n').length).toBeGreaterThanOrEqual(5); expect(JSON.stringify(one)).not.toMatch(/undefined|NaN|@\[/)
  })
})
describe('how it comes', () => {
  it('at the hour asked for, on a day of work, to whoever is here, and once', () => {
    const with_ = (part: Partial<Person>, held: Held = {}) => open({ person: [person('ann', { access: 'owner', paper: '07:30', ...part })], ...held }), comes = (box: Box, when = now) => comesNow(box, box.one('person', 'ann')!, when)
    const box = with_({}); expect(comes(box)).toBe(true); expect(comes(box, at('2027-03-03T07:29'))).toBe(false); expect(comes(box, at('2027-03-03T11:31'))).toBe(false); expect(comes(box, at('2027-03-06T08:00'))).toBe(false)
    expect(comes(with_({ paper: undefined }))).toBe(false); expect(comes(with_({ away: { until: '2027-03-04' } as never }))).toBe(false); expect(comes(with_({ left: 1 }))).toBe(false); expect(comes(with_({}, { leave: [{ id: 'l', who: 'ann', from: '2027-03-01', until: '2027-03-05', kind: 'holiday', state: 'yes', at: 1 }] }))).toBe(false)
    bring(box, box.one('person', 'ann')!, box, now); expect(box.all('notice')).toHaveLength(1); expect(box.one('notice', `paper ann ${dayKey(now)}`)).toMatchObject({ to: 'ann', words: 'A quiet day.', on: { of: 'paper' } }); expect(comes(box)).toBe(false)
  })
})
