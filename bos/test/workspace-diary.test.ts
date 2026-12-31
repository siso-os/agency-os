// origin: siso build. The diary, where such a thing goes wrong: a day that forgets its hour, a length counted in the wrong unit, a person booked
// twice that nobody notices, a booking carried to another person that takes everybody along.
import { beforeAll, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import type { Held, Person, Row, Table, View } from '../workspace/src/base/model.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { asksOf, calledFor, endAt, freshAt, hourOf, lanesOf, longs, putAt, USUAL, usualOf, whenOf, withHours } from '../workspace/src/tables/diary.ts'
import { READY } from '../workspace/src/ready/list.ts'
import { begin } from '../workspace/src/ready/open.ts'
import { makeFrom, study } from '../workspace/src/sheets-in/study.ts'
import { dayKey, hourKey, makeRow, momentAt, onDay, readHour, say, setValues, timeIn } from '../workspace/src/fields/values.ts'

beforeAll(() => setLocale('en'))
const DAY = '2027-03-04', at = (time: string, day = DAY) => new Date(`${day}T${time}`).getTime(), noon = at('12:00')
const VIEW: View = { id: 'v', name: 'Diary', kind: 'diary', tests: [], sort: [], hidden: [], date: 'day', group: 'who', until: 'long' } as unknown as View
const TABLE: Table = { id: 'b', name: 'Bookings', one: 'Booking', icon: 'Calendar', order: 1, views: [VIEW], by: 'ann', at: 1, fields: [
  { id: 'name', name: 'Name', type: 'text' }, { id: 'day', name: 'Day', type: 'date', hour: true }, { id: 'who', name: 'With', type: 'person', many: true }, { id: 'long', name: 'Minutes', type: 'number' }, { id: 'until', name: 'Until', type: 'date', hour: true },
  { id: 'hours', name: 'Hours', type: 'number' }, { id: 'room', name: 'Room', type: 'choice', options: [{ id: 'a', label: 'Room A', tone: 'action' }, { id: 'b', label: 'Room B', tone: 'warn' }] }, { id: 'state', name: 'State', type: 'choice', options: [{ id: 'new', label: 'New', tone: 'action' }, { id: 'done', label: 'Done', tone: 'ok' }] },
  { id: 'what', name: 'Services', type: 'link', to: 's' }, { id: 'takes', name: 'Takes', type: 'sum', sum: '{Services.Minutes}' }] } as unknown as Table
const SERVICES: Table = { id: 's', name: 'Services', one: 'Service', icon: 'Scissors', order: 2, views: [], by: 'ann', at: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'long', name: 'Minutes', type: 'number' }] } as unknown as Table
const person = (id: string, name: string): Person => ({ id, name, role: '', team: '', email: '', access: 'member' })
const row = (id: string, values: Row['values'], table = 'b'): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'ann', at: noon, made: 1 })
const open = (rows: Row[], held: Held = {}) => new Box({ read: async () => ({}), write: async () => {} }, { house: [{ id: 'house', name: 'Quay', look: 'day', mode: 'light', currency: 'EUR', zone: 'UTC', lang: 'en', ground: '', me: 'ann' }], person: [person('ann', 'Ann Lee'), person('bob', 'Bob Ray'), { ...person('bot', 'Scout'), agent: true, may: { setup: 'alone' } } as unknown as Person], table: [TABLE, SERVICES], row: rows, ...held } as unknown as Held)
const lanes = (box: Box, view: Partial<View> = {}, day = noon) => lanesOf(box, TABLE, { ...VIEW, ...view }, box.all('row').filter((one) => one.table === 'b'), day)
const told = (box: Box, view?: Partial<View>, day?: number) => lanes(box, view, day).map((one) => `${one.name || '-'}: ${one.booked.map((each) => `${each.row.id}${each.clash ? '!' : ''}`).join(' ')}`)

describe('a day with its hour', () => {
  it('is read from the ways people write it, and stays a day where no hour is said', () => {
    const all: [string, string | undefined][] = [['2027-03-04 14:30', `${DAY}T14:30`], ['2027-03-04T09:05', `${DAY}T09:05`], ['04/03/2027 2:30 pm', `${DAY}T14:30`], ['4 Mar 2027, 12:15 am', `${DAY}T00:15`], ['4 Mar 2027 9h', `${DAY}T09:00`], ['4 Mar 2027 12 pm', `${DAY}T12:00`], ['2027-03-04', DAY], ['4 March 2027', DAY], ['2027-03-04 25:00', undefined], ['soon', undefined]]
    for (const [words, is] of all) expect(readHour(words), words).toBe(is)
  })
  it('keeps the hour on another day, and says it', () => {
    expect(onDay(`${DAY}T14:30`, '2027-03-11')).toBe('2027-03-11T14:30'); expect(onDay(DAY, '2027-03-11')).toBe('2027-03-11'); expect(timeIn(DAY)).toBe(''); expect(hourKey(momentAt(`${DAY}T14:30`))).toBe(`${DAY}T14:30`)
    const box = open([row('x', { day: `${DAY}T14:30` })]); expect(say(box, TABLE, box.one('row', 'x')!, TABLE.fields[1]!)).toMatch(/14:30/)
  })
  it('of a booking that comes back is the same hour the next time', () => {
    const box = open([{ ...row('x', { day: `${dayKey(Date.now())}T14:30`, until: `${dayKey(Date.now())}T15:10`, state: 'new' }), again: { repeat: { every: 'week', step: 1 }, start: dayKey(Date.now()) } } as Row]); setValues(box, box.one('row', 'x')!, { ...box.one('row', 'x')!.values, state: 'done' })
    const next = box.all('row').find((one) => one.table === 'b' && one.id !== 'x'); expect(next, 'comes back').toBeTruthy(); expect(String(next!.values.day)).toMatch(/T14:30$/); expect(next!.values.until).toBe(onDay(`${DAY}T15:10`, String(next!.values.day).slice(0, 10))); expect(String(next!.values.day) > String(box.one('row', 'x')!.values.day)).toBe(true)
  })
  it('comes along from a sheet that has it', () => {
    const box = open([]), read = study(box, { name: 'Visits', cells: [['Visit', 'When'], ['Kay', '04/03/2027 09:00'], ['Leo', '05/03/2027 14:15'], ['Mia', '25/03/2027 10:30']] })!, table = makeFrom(box, read), when = table.fields.find((one) => one.type === 'date')!
    expect(when.hour).toBe(true); expect(box.all('row').filter((one) => one.table === table.id).map((one) => one.values[when.id])).toEqual([`${DAY}T09:00`, '2027-03-05T14:15', '2027-03-25T10:30'])
  })
})

describe('how long it takes', () => {
  const box = open([row('cut', { long: 45 }, 's'), row('dye', { long: 90 }, 's')]), end = (values: Row['values'], until?: string) => (endAt(box, TABLE, { ...VIEW, until }, row('x', values), at('09:00')) - at('09:00')) / 60_000
  it('is said in minutes, in hours, by its end, or by what is done', () => {
    expect(end({ long: 20 }, 'long')).toBe(20); expect(end({ hours: 1.5 }, 'hours')).toBe(90); expect(end({ until: `${DAY}T10:10` }, 'until')).toBe(70); expect(end({ what: ['cut'] }, 'takes')).toBe(45); expect(end({ what: ['cut', 'dye'] }, 'takes')).toBe(135)
  })
  it('is the usual where nothing sensible is said', () => { for (const [values, until] of [[{}, undefined], [{}, 'long'], [{ long: 0 }, 'long'], [{ until: `${DAY}T08:00` }, 'until'], [{ until: DAY }, 'until'], [{}, 'takes']] as const) expect(end(values, until), String(until)).toBe(USUAL); expect(end({ long: 90_000 }, 'long')).toBe(1440) })
  it('can be said by any figure or another day, not by the day it stands on', () => expect(longs(TABLE, VIEW).map((one) => one.id)).toEqual(['long', 'until', 'hours', 'takes']))
  it('makes the hours tall enough to read a short one', () => { const of = (...long: number[]) => hourOf(box, TABLE, VIEW, long.map((one, n) => row(String(n), { long: one }))); expect(of(60, 90)).toBe(54); expect(of(15, 60)).toBe(96); expect(of(5)).toBe(100); expect(of()).toBe(54) })
})

describe('the columns', () => {
  it('are the people, with what is nobody’s last', () => {
    const box = open([row('a', { day: `${DAY}T09:00`, who: ['ann'], long: 30 }), row('b', { day: `${DAY}T10:00`, who: ['ann', 'bob'], long: 30 }), row('c', { day: `${DAY}T10:00` }), row('later', { day: '2027-03-05T10:00', who: ['bob'] }), row('none', {})]); expect(told(box)).toEqual(['Ann Lee: a b', 'Bob Ray: b', '-: c'])
    box.drop('row', 'c'); expect(told(box)).toEqual(['Ann Lee: a b', 'Bob Ray: b'])
  })
  it('are the choices or the rows there are', () => {
    const box = open([row('a', { day: `${DAY}T09:00`, room: 'b' }), row('cut', {}, 's'), row('dye', {}, 's'), row('z', { day: `${DAY}T09:00`, what: ['dye'] })]); expect(told(box, { group: 'room' })).toEqual(['Room A: ', 'Room B: a', '-: z']); expect(told(box, { group: 'what' })).toEqual(['cut: ', 'dye: z', '-: a'])
  })
  it('say who is taken twice, and one after the other is not twice', () => {
    const box = open([row('a', { day: `${DAY}T09:00`, who: ['ann'], long: 60 }), row('b', { day: `${DAY}T10:00`, who: ['ann'], long: 60 }), row('c', { day: `${DAY}T10:59`, who: ['ann'], long: 5 }), row('d', { day: `${DAY}T10:30`, who: ['bob'], long: 5 }), row('e', { day: DAY, who: ['ann'] })])
    expect(told(box)).toEqual(['Ann Lee: e a b! c!', 'Bob Ray: d']); expect(lanes(box)[0]!.booked[0]).toMatchObject({ loose: true })
  })
  it('of a state hold as many as there are', () => expect(told(open([row('a', { day: `${DAY}T09:00`, state: 'new' }), row('b', { day: `${DAY}T09:00`, state: 'new' })]), { group: 'state' })).toEqual(['New: a b', 'Done: ']))
  it('know who is away and who works other hours', () => {
    const box = open([row('a', { day: `${DAY}T09:00`, who: ['ann'] }), row('b', { day: `${DAY}T09:00`, who: ['bob'] })], { leave: [{ id: 'l', who: 'ann', state: 'yes', from: DAY, until: DAY, kind: 'rest', at: 1 }], duty: [{ id: 'd', told: { who: 'bob', start: at('10:00'), end: at('15:30') } }] } as unknown as Held)
    expect(lanes(box).map(({ off, work }) => ({ off, work }))).toEqual([{ off: true, work: undefined }, { off: undefined, work: { from: 10, until: 15.5 } }])
  })
})

describe('put somewhere else', () => {
  const values = { day: `${DAY}T09:00`, who: ['ann', 'bob'], long: 30, hours: .5, room: 'a', name: 'Kay' }
  it('says the new hour and takes along only whom it was carried from', () => {
    expect(putAt(TABLE, VIEW, values, at('11:15'), at('12:00'), 'ann', 'ann')).toEqual({ ...values, day: `${DAY}T11:15`, long: 45 }); expect(putAt(TABLE, VIEW, values, at('09:00'), at('09:30'), 'ann', 'cy').who).toEqual(['bob', 'cy']); expect(putAt(TABLE, VIEW, values, at('09:00'), at('09:30'), 'ann', 'bob').who).toEqual(['bob']); expect(putAt(TABLE, VIEW, values, at('09:00'), at('09:30'), 'ann', '').who).toEqual(['bob'])
    expect(putAt(TABLE, { ...VIEW, group: 'room', until: 'hours' }, values, at('09:00'), at('10:15'), 'a', 'b')).toMatchObject({ room: 'b', hours: 1.25, who: ['ann', 'bob'] }); expect(putAt(TABLE, { ...VIEW, until: 'takes' }, values, at('09:00'), at('10:15'), 'ann')).not.toHaveProperty('takes')
  })
  it('a new one begins in the column that was pressed', () => expect(freshAt(TABLE, VIEW, at('14:00'), at('15:00'), 'bob')).toMatchObject({ day: `${DAY}T14:00`, long: 60, who: ['bob'] }))
  it('a table whose day had no hour gets one', () => { const plain = { ...TABLE, fields: TABLE.fields.map((one) => ({ ...one, hour: undefined })) } as Table; expect(withHours(plain, 'day').filter((one) => one.hour).map((one) => one.id)).toEqual(['day']); expect(withHours(TABLE, 'day')).toBe(TABLE.fields); expect(whenOf(plain, {} as View)?.id).toBe('day') })
})

describe('somebody on the phone', () => {
  const asked = async (id: string, name: string) => { const box = open([], { table: [] }); await begin(box, id, {}); const table = box.all('table').find((one) => one.name === name)!, view = table.views.find((one) => one.kind === 'diary')!, rows = box.all('row').filter((one) => one.table === table.id), { who, what, count, join } = asksOf(box, table, view, rows); return { who: who?.name, what: what?.name, count: count?.name, join, usual: usualOf(box, table, view, rows) } }
  it.each([['salon', 'Visits', { who: 'Client', what: 'Service', count: undefined, join: ', ' }], ['vet', 'Visits', { who: 'Pet', what: 'Kind', count: undefined, join: ': ' }], ['restaurant', 'Bookings', { who: 'Guest', what: undefined, count: 'Seats', join: ', ' }], ['gym', 'Classes', { who: undefined, what: undefined, count: undefined }]] as const)('%s: is asked what its bookings are made of', async (id, name, is) => {
    expect(READY.some((one) => one.id === id)).toBe(true); const got = await asked(id, name); expect(got).toMatchObject(is); expect(got.usual).toBeGreaterThanOrEqual(15); expect(got.usual % 15).toBe(0)
  })
  it('is called after whoever comes and what for', () => { expect(calledFor('Hanna Brook', ['Cut and blow-dry', 'Gloss'], ', ')).toBe('Hanna Brook, cut and blow-dry + gloss'); expect(calledFor('Bramble', ['Check-up'], ': ')).toBe('Bramble: check-up'); expect(calledFor('Mia ', [], ', ')).toBe('Mia') })
  it('begins in the first state, not in the first of whatever else can be chosen', () => { const box = open([]); expect(makeRow(box, TABLE, {}).values).toMatchObject({ state: 'new' }); expect(makeRow(box, TABLE, {}).values.room).toBeUndefined() })
})

it('an agent makes one in one go, and books an hour in it', () => {
  const box = open([]), made = act(box, 'bot', 'set_up', { tables: [{ name: 'Lessons', fields: [{ name: 'Lesson', type: 'text' }, { name: 'Day', type: 'date', time: true }, { name: 'Teacher', type: 'person' }, { name: 'Minutes', type: 'number' }], rows: [{ Lesson: 'Scales', Day: `${DAY} 16:00`, Teacher: 'Bob Ray', Minutes: 45 }] }] } as never)
  expect(made.wrong, made.text).toBeFalsy(); const table = box.all('table').find((one) => one.name === 'Lessons')!, view = table.views.find((one) => one.kind === 'diary')!; expect(view).toBeTruthy()
  expect(lanesOf(box, table, view, box.all('row').filter((one) => one.table === table.id), noon).flatMap((one) => one.booked.map((each) => [one.name, timeIn(each.row.values[whenOf(table, view)!.id]), (each.end - each.start) / 60_000]))).toEqual([['Bob Ray', '16:00', 45]])
})
