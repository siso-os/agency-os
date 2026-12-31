// @vitest-environment jsdom
// Everybody's day: repeats over a change of the clocks, days and nights, five at once, free hours, one line read in two languages, and
// all that has somebody's name on it.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import type { Repeat } from '@siso-blocks/bos'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Day, Held, Person, Row } from '../workspace/src/base/model.ts'
import { change, come, plan, takeOut, unsaid } from '../workspace/src/calendar/change.ts'
import { both, clashes, freeFor, joined, without } from '../workspace/src/calendar/free.ts'
import { bars, columns } from '../workspace/src/calendar/lay.ts'
import { sayRepeat } from '../workspace/src/calendar/say.ts'
import { DAY, HOUR, dayIn, fromWall, timeBy, timesIn, timesOf, wall } from '../workspace/src/calendar/times.ts'
import { finish, giveHour, handTo, heapsOf, jot, knownIn, loadOf, moveTo, putBefore, tasksTable, workOf } from '../workspace/src/mine/work.ts'
import { readLine } from '../workspace/src/mine/read.ts'
import { bare } from '../workspace/src/bare.ts'
import { sample } from '../workspace/src/sample.ts'
import { asSeen, mayWrite, turnsSight } from '../workspace/src/server/sight.ts'
import { setValue } from '../workspace/src/fields/values.ts'
import { act } from '../workspace/src/hands/deeds.ts'

const BERLIN = 'Europe/Berlin', SAIGON = 'Asia/Ho_Chi_Minh', at = (said: string, zone = 'UTC') => fromWall(Date.parse(`${said}:00Z`), zone), shows = (when: number, zone: string) => new Date(wall(when, zone)).toISOString().slice(0, 16)
const EVENT = (id: string, start: number, end: number, part: Partial<Day> = {}): Day => ({ id, title: id, start, end, people: ['ann'], tone: 'info', by: 'ann', ...part })
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: '', access: 'member', ...part })
const open = (zone = 'UTC', more: Held = {}) => { const held = bare({ name: 'Team', zone }, { id: 'ann', name: 'Ann' }); return new Box(memorySource(), { ...held, person: [...held.person!, PERSON('bob', { boss: 'ann' }), PERSON('cy')], ...more }) }
const onDays = (repeat: Repeat, start: string, from: string, until: string, zone = 'UTC') => timesOf([EVENT('e', at(`${start}T09:00`, zone), at(`${start}T10:00`, zone), { repeat })], at(`${from}T00:00`, zone), at(`${until}T00:00`, zone), zone)
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2026-12-23T10:00:00') }) })

describe('repeats', () => {
  it('stays at nine when the clocks change in Europe, both ways, and never moves in Vietnam', () => {
    const spring = onDays({ every: 'week' }, '2026-03-23', '2026-03-23', '2026-04-07', BERLIN), autumn = onDays({ every: 'day' }, '2026-10-24', '2026-10-24', '2026-10-27', BERLIN), south = onDays({ every: 'week' }, '2026-03-23', '2026-03-23', '2026-04-07', SAIGON)
    expect(spring.map((one) => shows(one.start, BERLIN).slice(11))).toEqual(['09:00', '09:00', '09:00']); expect(spring.map((one) => new Date(one.start).getUTCHours())).toEqual([8, 7, 7])
    expect(autumn.map((one) => new Date(one.start).getUTCHours())).toEqual([7, 8, 8]); expect(autumn.every((one) => one.end - one.start === HOUR)).toBe(true); expect(south.map((one) => new Date(one.start).getUTCHours())).toEqual([2, 2, 2])
  })
  it('gives an hour that is left out in spring the next one, and takes the first of one that comes twice', () => {
    expect(shows(at('2026-03-29T02:30', BERLIN), BERLIN)).toBe('2026-03-29T03:30'); expect(new Date(at('2026-10-25T02:30', BERLIN)).toISOString()).toBe('2026-10-25T00:30:00.000Z'); expect(shows(at('2026-03-29T02:30', SAIGON), SAIGON)).toBe('2026-03-29T02:30')
  })
  it('falls on the last day of a short month, on the 29th of February in a leap year, and stops when told', () => {
    expect(onDays({ every: 'month', date: 31 }, '2028-01-31', '2028-01-01', '2028-06-01').map((one) => one.on)).toEqual(['2028-01-31', '2028-02-29', '2028-03-31', '2028-04-30', '2028-05-31'])
    expect(onDays({ every: 'month', step: 12, date: 29 }, '2028-02-29', '2028-01-01', '2032-12-31').map((one) => one.on)).toEqual(['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29'])
    expect(onDays({ every: 'day', until: '2026-01-03' }, '2026-01-01', '2026-01-01', '2026-02-01')).toHaveLength(3)
  })
  it('stands on both days when it goes over midnight, every night', () => {
    const night = EVENT('n', at('2026-12-20T22:00'), at('2026-12-21T06:00'), { repeat: { every: 'day' } })
    expect(timesOf([night], at('2026-12-24T00:00'), at('2026-12-25T00:00'), 'UTC').map((one) => one.on)).toEqual(['2026-12-23', '2026-12-24'])
  })
  it('is said in words', () => {
    const say = (repeat: Repeat, start = '2026-12-22') => [sayRepeat(repeat, start, 'en'), sayRepeat(repeat, start, 'vi')]
    expect([1, 2, 3, 4, 5, 6, 7].map((one) => say({ every: 'week', days: [one] }).join())).toEqual(['every Monday,mỗi thứ hai', 'every Tuesday,mỗi thứ ba', 'every Wednesday,mỗi thứ tư', 'every Thursday,mỗi thứ năm', 'every Friday,mỗi thứ sáu', 'every Saturday,mỗi thứ bảy', 'every Sunday,mỗi chủ nhật'])
    expect(say({ every: 'week' })).toEqual(['every Tuesday', 'mỗi thứ ba']); expect(say({ every: 'week', days: [1, 2, 3, 4, 5] })).toEqual(['every weekday', 'mỗi ngày làm việc']); expect(say({ every: 'month', date: 31 })).toEqual(['every month on the 31st', 'mỗi tháng vào ngày 31'])
    expect(say({ every: 'week', step: 2, days: [1, 4] })).toEqual(['every other week on Monday and Thursday', 'cứ 2 tuần vào thứ hai và thứ năm']); expect(say({ every: 'month', step: 12, date: 22 })).toEqual(['every year on 22 December', 'mỗi năm vào 22 tháng 12']); expect(say({ every: 'never' })).toEqual(['', ''])
  })
})

describe('this one, this and after, all', () => {
  const start = at('2026-12-01T09:00'), round = () => { const box = open(); plan(box, EVENT('r', start, start + HOUR, { repeat: { every: 'week', days: [2] } })); return box }, days = (box: Box) => timesIn(box, at('2026-12-01T00:00'), at('2027-01-01T00:00')).map((one) => shows(one.start, 'UTC').slice(5)), third = (box: Box) => timeBy(box, 'r~2026-12-15')!
  it('moves one, and the others stay; undo puts it back in one step', () => {
    const box = round(), one = third(box); vi.advanceTimersByTime(2_000); change(box, one, { start: one.start + DAY, end: one.end + DAY }, 'one')
    expect(days(box)).toEqual(['12-01T09:00', '12-08T09:00', '12-16T09:00', '12-22T09:00', '12-29T09:00']); box.undo(); expect(days(box)).toEqual(['12-01T09:00', '12-08T09:00', '12-15T09:00', '12-22T09:00', '12-29T09:00'])
  })
  it('moves this and after: Tuesdays become Wednesdays from there on', () => {
    const box = round(), one = third(box); const next = change(box, one, { start: one.start + DAY + HOUR, end: one.end + DAY + HOUR }, 'after')
    expect(days(box)).toEqual(['12-01T09:00', '12-08T09:00', '12-16T10:00', '12-23T10:00', '12-30T10:00']); expect(box.one('day', 'r')!.repeat!.until).toBe('2026-12-14'); expect(next.repeat!.days).toEqual([3])
  })
  it('moves all of them, with the days that were taken out', () => {
    const box = round(); takeOut(box, timeBy(box, 'r~2026-12-08')!, 'one'); const one = third(box); change(box, one, { start: one.start + DAY, end: one.end + DAY }, 'all'); expect(days(box)).toEqual(['12-02T09:00', '12-16T09:00', '12-23T09:00', '12-30T09:00'])
  })
  it('this and after on the first one is all of them', () => { const box = round(), one = timeBy(box, 'r~2026-12-01')!; change(box, one, { title: 'New' }, 'after'); expect(box.all('day')).toHaveLength(1); expect(box.one('day', 'r')!.title).toBe('New') })
  it('takes out one, the rest, or all with the ones that were changed on their own', () => {
    const box = round(); change(box, third(box), { title: 'Other' }, 'one'); takeOut(box, timeBy(box, 'r~2026-12-22')!, 'after'); expect(days(box)).toEqual(['12-01T09:00', '12-08T09:00', '12-15T09:00']); takeOut(box, timeBy(box, 'r~2026-12-01')!, 'all'); expect(days(box)).toEqual([])
  })
  it('begins on a day it falls on, and an address of a day it does not is nothing', () => { const box = open(); plan(box, EVENT('w', start, start + HOUR, { repeat: { every: 'week', days: [5] } })); expect(dayIn(box.one('day', 'w')!.start, 'UTC')).toBe('2026-12-04'); expect(timeBy(box, 'w~2026-12-05')).toBeUndefined() })
})

describe('where they stand', () => {
  const lay = (...hours: [number, number][]) => { const found = columns(hours.map(([from, until], n) => ({ id: String(n), start: from * HOUR, end: until * HOUR }))); return hours.map((_, n) => { const one = found.get(String(n))!; return [one.at, one.of, one.wide] }) }
  it('puts what meets side by side, and gives back the room when nothing does', () => {
    expect(lay([9, 11], [9.5, 11], [10, 12], [14, 15])).toEqual([[0, 3, 1], [1, 3, 1], [2, 3, 1], [0, 1, 1]]); expect(lay([9, 10], [10, 11])).toEqual([[0, 1, 1], [0, 1, 1]]); expect(lay([9, 10], [10, 11], [9.25, 10.5])).toEqual([[0, 2, 1], [0, 2, 1], [1, 2, 1]])
    expect(lay([9, 10], [9, 10], [9, 10], [9, 10], [9, 10]).map((one) => one[0])).toEqual([0, 1, 2, 3, 4]); expect(lay([9, 9], [9, 9], [9, 9], [9, 9]).map((one) => one[1])).toEqual([4, 4, 4, 4]); expect(lay([9, 15], [9, 10], [9, 10], [12, 13])[3]).toEqual([1, 3, 2])
  })
  it('draws one bar over the days it takes, and goes on in the next week', () => {
    const days = Array.from({ length: 8 }, (_, n) => at('2026-12-21T00:00') + n * DAY), long = (id: string, from: number, until: number) => ({ id, start: days[0]! + from * DAY, end: days[0]! + until * DAY, all: true })
    const found = bars([long('a', -2, 3), long('b', 1, 4), long('c', 4, 9), { id: 'd', start: days[1]! + 9 * HOUR, end: days[1]! + 10 * HOUR, all: false }], days), said = Object.fromEntries(found.map((one) => [one.item.id, [one.from, one.days, one.level, one.before, one.after]]))
    expect(said).toEqual({ a: [0, 3, 0, true, false], b: [1, 3, 1, false, false], c: [4, 3, 0, false, true], d: [1, 1, 2, false, false] })
  })
})

describe('a time that everybody has', () => {
  const day = (hour: number, on = '2026-12-28') => at(`${on}T00:00`) + hour * HOUR
  it('adds, takes away and lays over', () => { const span = (from: number, until: number) => ({ from, until }); expect(joined([span(5, 7), span(1, 3), span(3, 4)])).toEqual([span(1, 4), span(5, 7)]); expect(without([span(0, 10)], [span(2, 3), span(3, 4), span(9, 12)])).toEqual([span(0, 2), span(4, 9)]); expect(both([span(0, 5)], [span(3, 9)])).toEqual([span(3, 5)]) })
  it('counts what they have, days off, hours of work and where they are; a no is free', () => {
    const box = open('UTC', { day: [EVENT('a', day(10), day(11)), EVENT('b', day(13), day(15), { people: ['bob'] }), EVENT('c', day(15), day(16), { people: ['bob'], says: { bob: 'no' } })] }), hours = (who: string[], minutes = 60) => freeFor(box, who, day(0), day(24), minutes).map((one) => [(one.from - day(0)) / HOUR, (one.until - day(0)) / HOUR])
    expect(hours(['ann', 'bob'])).toEqual([[9, 10], [11, 13], [15, 18]]); expect(hours(['ann', 'bob'], 180)).toEqual([[15, 18]]); expect(hours(['ann', 'bob'], 200)).toEqual([])
    box.patch('person', 'cy', { zone: BERLIN }); expect(hours(['cy'])).toEqual([[8, 17]]); box.put('leave', { id: 'l', who: 'cy', from: '2026-12-28', until: '2026-12-28', kind: 'holiday', state: 'yes', at: 1 }); expect(hours(['ann', 'cy'])).toEqual([])
    expect(freeFor(box, ['ann'], day(0, '2026-12-26'), day(24, '2026-12-27'), 30)).toEqual([])
  })
  it('says before it is saved who is busy and which room is taken, on a later day of a repeating one too', () => {
    const box = open('UTC', { day: [EVENT('a', day(10), day(11), { books: ['room'], people: ['bob'] })] }), ask = EVENT('n', day(10.5, '2026-12-21'), day(11.5, '2026-12-21'), { books: ['room'], people: ['ann'] })
    expect(clashes(box, ask)).toEqual([]); expect(clashes(box, { ...ask, repeat: { every: 'week' } })).toMatchObject([{ book: 'room', with: { id: 'a' } }]); expect(clashes(box, { ...ask, start: day(10), end: day(11), people: ['bob'], books: [] })).toMatchObject([{ who: 'bob', with: { id: 'a' } }]); expect(clashes(box, { ...ask, start: day(11), end: day(12), people: ['bob'] })).toEqual([])
  })
})

describe('coming, and private', () => {
  const start = at('2026-12-28T10:00'), asked = () => { const box = open(); plan(box, EVENT('m', start, start + HOUR, { people: ['ann', 'bob', 'cy'], private: true, place: 'Room 1', about: 'Pay' })); return box }
  it('asks the others, and whoever asks has said yes', () => { const box = asked(), one = box.one('day', 'm')!; expect(one.says).toEqual({ ann: 'yes' }); expect([unsaid(one, 'bob'), unsaid(one, 'ann')]).toEqual([true, false]); expect(box.all('notice').filter((each) => each.on?.id === 'm').map((each) => each.to)).toEqual(['bob', 'cy']); box.me = 'bob'; come(box, 'm', 'maybe'); expect(box.one('day', 'm')!.says).toEqual({ ann: 'yes', bob: 'maybe' }) })
  it('is an hour somebody is busy, to everybody who is not in it, an owner too', () => {
    const box = asked(), one = box.one('day', 'm')!; box.patch('day', 'm', { people: ['bob'], by: 'bob' }); const own = box.one('day', 'm')!, seen = asSeen(box, 'ann', 'day', own)
    expect(seen).toMatchObject({ title: 'Busy', tone: 'neutral', start, end: start + HOUR, people: ['bob'] }); for (const key of ['place', 'about', 'says']) expect(seen).not.toHaveProperty(key); expect(asSeen(box, 'bob', 'day', own)).toBe(own)
    expect(mayWrite(box, 'ann', { of: 'day', was: own, now: { ...own, title: 'x' } })).toContain('Only the person'); expect(turnsSight(box, 'ann', { of: 'day', item: 'm', was: { people: one.people }, now: { people: ['bob'] } })).toBe(true); expect(turnsSight(box, 'cy', { of: 'day', item: 'm', was: { private: undefined, title: 'a' }, now: { private: true, title: 'b' } })).toBe(true); expect(turnsSight(box, 'bob', { of: 'day', item: 'm', was: { private: undefined }, now: { private: true } })).toBe(false)
  })
  it('lets nobody answer for somebody else, and keeps the answers of a part that is split off', () => {
    const box = open(); plan(box, EVENT('s', start, start + HOUR, { people: ['ann', 'bob'], repeat: { every: 'week' } })); box.me = 'bob'; come(box, 's', 'yes'); const was = box.one('day', 's')!
    expect(mayWrite(box, 'cy', { of: 'day', was, now: { ...was, says: { ...was.says, bob: 'no' } } })).toContain('somebody else’s name'); expect(mayWrite(box, 'bob', { of: 'day', was, now: { ...was, says: { ...was.says, bob: 'no' } } })).toBe(true)
    box.me = 'ann'; const next = change(box, timeBy(box, 's~2027-01-11')!, { title: 'After' }, 'after'); expect(next.says).toEqual({ ann: 'yes', bob: 'yes' }); expect(mayWrite(box, 'ann', { of: 'day', was: null, now: next })).toBe(true); expect(mayWrite(box, 'ann', { of: 'day', was: null, now: { ...next, of: undefined } })).not.toBe(true)
  })
})

describe('one line', () => {
  const NOW = { day: '2026-12-23', minute: 600 }, KNOWN = [{ words: 'Anna Ruiz', is: 'who', value: 'anna' }, { words: 'High', is: 'choice', field: 'how', value: 'hi' }, { words: 'Customers', is: 'choice', field: 'kind', value: 'cust', many: true }, { words: 'Khách hàng', is: 'table', value: 'khach' }] as const, read = (line: string, now = NOW) => readLine(line, now, [...KNOWN])
  const said = (line: string, now = NOW) => { const { title, day, time, until } = read(line, now); return [title, day, time, ...(until === undefined ? [] : [until])] }
  it('reads the two it was made for', () => {
    expect(read('Call Mai tomorrow 9am !high #customers')).toMatchObject({ title: 'Call Mai', day: '2026-12-24', time: 540, values: { how: 'hi', kind: ['cust'] } }); expect(read('Gọi Mai mai 9h')).toMatchObject({ title: 'Gọi Mai', day: '2026-12-24', time: 540, who: [], marks: [{ from: 8, until: 11, is: 'day' }, { from: 12, until: 14, is: 'time' }] })
  })
  it.each([['Pay rent friday', 'Pay rent', '2026-12-25', undefined], ['Pay rent next friday', 'Pay rent', '2027-01-01', undefined], ['Meet 23 jan 14:30', 'Meet', '2027-01-23', 870], ['Meet Jan 5th at 3', 'Meet', '2027-01-05', 900], ['Send it 31/12', 'Send it', '2026-12-31', undefined], ['Order wood in 2 weeks', 'Order wood', '2027-01-06', undefined], ['Read 2027-02-28', 'Read', '2027-02-28', undefined], ['Call 8:00', 'Call', '2026-12-24', 480], ['Call 11:00', 'Call', '2026-12-23', 660],
    ['Gửi báo giá thứ sáu', 'Gửi báo giá', '2026-12-25', undefined], ['Họp hôm nay 18:00', 'Họp', '2026-12-23', 1080], ['Họp 3h chiều mai', 'Họp', '2026-12-24', 900], ['Giao hàng ngày 5/1 lúc 8 giờ rưỡi', 'Giao hàng', '2027-01-05', 510], ['Dọn kho thứ hai tuần sau', 'Dọn kho', '2026-12-28', undefined], ['Báo cáo ngày kia', 'Báo cáo', '2026-12-25', undefined]])('%s', (line, title, day, time) => expect(said(line)).toEqual([title, day, time]))
  it.each(['Thu tiền chị Hoa', 'Gọi chị Thu', 'Gọi khách thử', 'Treo thử đèn mới', 'Gọi chị Thu Hải', 'Gửi hàng Thu Hải', 'Thu 2 triệu của anh Ba', 'Thu 2,5 triệu của anh Ba', 'Thu 2.500.000 của anh Ba', 'Thu hai triệu', 'Thu năm triệu', 'Thu 3 đơn',
    'In thử 2 bản', 'Mở thư 2', 'Giao lần thứ 2 cho anh Ba', 'Mua đèn chữ nhật', 'Gọi chị Tuệ', 'Đặt món', 'Mua sắt', 'Mua 2 máy in', 'Sửa máy 2'])('keeps %s whole: nothing in it is a day', (line) => expect(readLine(line, { ...NOW, vi: true })).toMatchObject({ title: line, marks: [] }))
  it('keeps "Thu" where Vietnamese is spoken, and reads it as Thursday where it is not', () => {
    const vi = { ...NOW, vi: true }; for (const line of ['Thu tien chi Hoa', 'Goi chi Thu']) expect(readLine(line, vi)).toMatchObject({ title: line, marks: [] })
    expect(readLine('Gọi chị Thu', NOW)).toMatchObject({ title: 'Gọi chị Thu', marks: [] }); expect(readLine('Thu tiền chị Hoa hôm nay', vi)).toMatchObject({ title: 'Thu tiền chị Hoa', day: '2026-12-23' }); expect(readLine('Gọi chị Thu ngày mai', vi)).toMatchObject({ title: 'Gọi chị Thu', day: '2026-12-24' })
    expect(said('Call Ann Thu')).toEqual(['Call Ann', '2026-12-24', undefined]); expect(said('Call Ann Thu 3pm')).toEqual(['Call Ann', '2026-12-24', 900]); expect(readLine('Call Ann on Thu', vi)).toMatchObject({ title: 'Call Ann', day: '2026-12-24' })
  })
  it.each([['Gọi khách thứ 2', '2026-12-28'], ['Gọi khách thu 2', '2026-12-28'], ['Goi khach thu 2', '2026-12-28'], ['Gọi khách Thứ Hai', '2026-12-28'], ['Goi khach thu hai', '2026-12-28'], ['Gọi khách T2', '2026-12-28'], ['Gọi khách thứ ba', '2026-12-29'], ['Goi khach thu tu', '2026-12-30'], ['Gọi khách thứ tư', '2026-12-30'], ['Gọi khách thứ năm', '2026-12-24'], ['Goi khach thu nam', '2026-12-24'],
    ['Gọi khách thứ sáu', '2026-12-25'], ['Gọi khách thu 6', '2026-12-25'], ['Gọi khách thứ bảy', '2026-12-26'], ['Gọi khách thứ bẩy', '2026-12-26'], ['Gọi khách thứ 7', '2026-12-26'], ['Gọi khách chủ nhật', '2026-12-27'], ['Goi khach chu nhat', '2026-12-27'], ['Gọi khách CN', '2026-12-27'], ['Thứ 7 gọi khách', '2026-12-26'], ['Gọi khách thứ hai tuần sau', '2026-12-28']])('reads the day of the week in %s', (line, day) => expect(readLine(line, { ...NOW, vi: true })).toMatchObject({ day, title: expect.stringMatching(/^g[oọ]i kh[aá]ch$/i) }))
  it('brings goods on Monday once, and every week only when it says so', () => {
    const vi = { ...NOW, vi: true }, weekly = { every: 'week', days: [1] }; expect(readLine('Giao hàng thứ hai', vi)).toMatchObject({ title: 'Giao hàng', day: '2026-12-28' }); expect(readLine('Giao hàng thứ hai', vi).again).toBeUndefined()
    expect(readLine('Giao hàng thứ hai hàng tuần', vi)).toMatchObject({ title: 'Giao hàng', again: weekly, day: '2026-12-28' }); expect(readLine('Kiểm kho mỗi thứ hai', vi).again).toEqual(weekly); expect(readLine('Kiểm kho hằng thứ hai', vi).again).toEqual(weekly); expect(readLine('Kiem kho moi thu 2', vi).again).toEqual(weekly)
  })
  it('reads from and until', () => { expect(said('Workshop tomorrow 14:00-15:30')).toEqual(['Workshop', '2026-12-24', 840, 930]); expect(said('Workshop 2-4pm friday')).toEqual(['Workshop', '2026-12-25', 840, 960]); expect(said('Trực 22h-6h tối nay')).toEqual(['Trực', '2026-12-23', 1320, 1800]); expect(said('Paint tomorrow 9am for 2 hours')).toEqual(['Paint', '2026-12-24', 540, 660]) })
  it('reads what comes round again, from the first day it does', () => {
    expect(read('Stand up every weekday 6am', { day: '2026-12-25', minute: 540 })).toMatchObject({ title: 'Stand up', day: '2026-12-28', time: 360, again: { every: 'week', days: [1, 2, 3, 4, 5] } }); expect(read('Water plants every 2 fridays')).toMatchObject({ title: 'Water plants', again: { every: 'week', step: 2, days: [5] }, day: '2026-12-25' })
    expect(read('Invoice every 31st')).toMatchObject({ again: { every: 'month', date: 31 }, day: '2026-12-31' }); expect(read('Kiểm kho mỗi thứ hai')).toMatchObject({ title: 'Kiểm kho', again: { every: 'week', days: [1] }, day: '2026-12-28' }); expect(read('Tưới cây hằng ngày')).toMatchObject({ title: 'Tưới cây', again: { every: 'day' } }); expect(read('Backup daily').again).toEqual({ every: 'day' })
    for (const line of ['Look every 0 days', 'Look every 1000 days', 'The Daily mail']) expect(read(line).again).toBeUndefined()
  })
  it('leaves alone what only looks like something', () => { for (const line of ['Ping them re issue 7', 'Done!', 'Write to anna@example.com', 'Room 9 key', 'Order 3 chairs', 'We sat down together', 'Gọi Mai', 'Dùng một ít sơn', 'Fix #42 now', 'Version 1.2.3', '']) expect(read(line)).toMatchObject({ title: line, marks: [] }) })
  it('finds a name without marks, and never marks one place twice', () => { expect(read('Hỏi giá #khach').table).toBe('khach'); expect(read('Ask @anna !1')).toMatchObject({ title: 'Ask', who: ['anna'], values: { how: 'hi' } }); const { marks } = read('Lunch today tomorrow 12:00 1pm @anna'); marks.forEach((one, n) => expect(one.from).toBeGreaterThanOrEqual(marks[n - 1]?.until ?? 0)) })
})

describe('my work', () => {
  const TASKS = (box: Box) => tasksTable(box.all('table'))!
  it('gathers rows, lines of a page and checklists with my name on them, and leaves out what is done', () => {
    const box = new Box(memorySource(), sample()), before = workOf(box, 'ines'); expect(before.some((one) => one.of === 'row')).toBe(true); const doc = box.all('doc')[0]!
    box.patch('doc', doc.id, { body: [...doc.body, { id: 'b1', type: 'checkListItem', props: { checked: false }, content: [{ type: 'mention', props: { of: 'person', id: 'ines' } }, { type: 'text', text: ' order the keys', styles: {} }] }] }); const todo = workOf(box, 'ines').find((one) => one.of === 'todo')!; expect(todo).toMatchObject({ title: 'order the keys', where: doc.title }); finish(box, todo); expect(workOf(box, 'ines')).toHaveLength(before.length)
  })
  it('writes down a line with its hour, stands it where that hour is, and moves both', () => {
    const box = open(), row = jot(box, readLine('Call Mai tomorrow 9am !high', { day: '2026-12-23', minute: 600 }, knownIn(box, TASKS(box))))!; expect(row.values).toMatchObject({ name: 'Call Mai', who: ['ann'], due: '2026-12-24' }); expect(Object.values(row.values)).toContain('high')
    const [one] = workOf(box, 'ann'); expect(one!.hour).toMatchObject({ row: row.id, title: 'Call Mai' }); moveTo(box, one!, '2026-12-30'); expect(workOf(box, 'ann')[0]).toMatchObject({ due: '2026-12-30', hour: undefined }); giveHour(box, workOf(box, 'ann')[0]!, at('2026-12-23T15:00')); expect([...heapsOf(workOf(box, 'ann'), '2026-12-23')].find(([, some]) => some.length)![0]).toBe('today')
  })
  it('keeps the order of my hand', () => { const box = open(); for (const line of ['a today', 'b today', 'c today']) jot(box, readLine(line, { day: '2026-12-23', minute: 600 })); const heap = () => heapsOf(workOf(box, 'ann'), '2026-12-23', box.one('person', 'ann')!.sort).get('today')!; putBefore(box, heap(), heap()[2]!.key, heap()[0]!.key); expect(heap().map((one) => one.title)).toEqual(['c', 'a', 'b']) })
  it('comes back once when it is done, today at the earliest, and undo takes that back too', () => {
    const box = open(), row = jot(box, readLine('Bins every friday', { day: '2026-12-01', minute: 600 }))!, table = TASKS(box), state = table.fields[1]!; expect(row.values.due).toBe('2026-12-04'); vi.advanceTimersByTime(2_000)
    setValue(box, box.one('row', row.id)!, state.id, 'done'); const next = box.all('row').filter((one) => one.id !== row.id); expect(next).toMatchObject([{ values: { name: 'Bins', due: '2026-12-25', [state.id]: 'todo' }, again: { start: '2026-12-04' } }]); setValue(box, box.one('row', row.id)!, state.id, 'todo'); setValue(box, box.one('row', row.id)!, state.id, 'done'); expect(box.all('row')).toHaveLength(2)
  })
  it('counts the parts of a task, and hands one on', () => {
    const box = open(), table = TASKS(box), whole = jot(box, readLine('Move house', { day: '2026-12-23', minute: 0 }))!, part = jot(box, readLine('Pack', { day: '2026-12-23', minute: 0 }), { inside: whole })!; jot(box, readLine('Lift', { day: '2026-12-23', minute: 0 }), { inside: whole }); setValue(box, part, table.fields[1]!.id, 'done')
    const work = workOf(box, 'ann'), one = work.find((each) => each.id === whole.id)!; expect(one.parts).toEqual({ done: 1, of: 2 }); expect(work.find((each) => each.title === 'Lift')!.inside).toBe('Move house'); handTo(box, one, 'ann', 'bob'); expect(workOf(box, 'bob').map((each) => each.title)).toEqual(['Move house']); handTo(box, workOf(box, 'bob')[0]!, 'bob', null); expect(workOf(box, null).map((each) => each.title)).toEqual(['Move house'])
  })
  it('says how full a week is: the calendar and what is due, a day off counts for nothing', () => {
    const box = open('UTC', { day: [EVENT('a', at('2026-12-22T10:00'), at('2026-12-22T13:00'))] }), ann = box.one('person', 'ann')!; jot(box, readLine('Pack today', { day: '2026-12-23', minute: 0 })); expect(loadOf(box, ann)).toMatchObject({ meetings: 180, tasks: 60, minutes: 240, of: 2400 })
    box.put('leave', { id: 'l', who: 'ann', from: '2026-12-24', until: '2026-12-25', kind: 'holiday', state: 'yes', at: 1 }); expect(loadOf(box, ann).of).toBe(1440)
  })
})

describe('agents', () => {
  const box = () => new Box(memorySource(), { ...sample(), deed: [] }), run = (own: Box, tool: string, input: unknown) => act(own, 'scout', tool, input).text
  it('plans what repeats, says which one it changes, finds a time and answers', () => {
    const own = box(), made = run(own, 'plan', { title: 'Shelves', start: '2026-12-29 09:00', repeats: 'every Tuesday', people: ['Leo', 'me'] }); expect(made).toContain('every Tuesday'); const id = /event\/(\w+)/.exec(made)![1]!
    expect(run(own, 'open', { what: '2027-01-05' })).toContain('Shelves'); run(own, 'plan', { event: `event/${id}~2027-01-05`, start: '2027-01-06 09:00' }); expect(run(own, 'open', { what: '2027-01-05' })).not.toContain('Shelves'); expect(run(own, 'open', { what: '2027-01-12' })).toContain('Shelves')
    expect(run(own, 'plan', { title: 'x', start: '2026-12-29', repeats: 'now and then' })).toContain('is not a rule'); expect(run(own, 'free', { people: ['Amara', 'Ines'], minutes: 30, from: '2026-12-28', until: '2026-12-30' })).toMatch(/2026-12-28 \d\d:\d\d to/); expect(run(own, 'free', {})).toContain('Say whose time')
    own.put('day', EVENT('ask', at('2026-12-28T10:00'), at('2026-12-28T11:00'), { people: ['ines', 'scout'], by: 'ines', says: { ines: 'yes' } })); expect(run(own, 'plan', { event: 'event/ask', answer: 'yes' })).toContain('Said yes'); expect(own.one('day', 'ask')!.says).toEqual({ ines: 'yes', scout: 'yes' })
  })
  it('sees a private one as busy, and a task that comes back', () => { const own = box(); own.put('day', EVENT('hid', at('2026-12-28T10:00'), at('2026-12-28T11:00'), { title: 'Pay talk', people: ['ines'], by: 'ines', private: true })); const day = run(own, 'open', { what: '2026-12-28' }); expect(day).toContain('Busy'); expect(day).not.toContain('Pay talk'); expect(run(own, 'find', { words: 'pay talk' })).toContain('Nothing'); run(own, 'put_rows', { table: 'Tasks', rows: [{ values: { Task: 'Bins' }, repeats: 'every Friday' }] }); expect((own.all('row') as Row[]).find((row) => row.values.name === 'Bins')!.again!.repeat).toEqual({ every: 'week', days: [5] }) })
})
