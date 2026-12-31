// Who waits for a word from us: the order, the hours we are open, and what counts as an answer.
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Evening, Held, Hours, Site, Table, Thread } from '../workspace/src/base/model.ts'
import { asksFor } from '../workspace/src/asks.ts'
import { rang } from '../workspace/src/calls/who.ts'
import { isOpen, openFor } from '../workspace/src/inbox/opening.ts'
import { owed, owedSum, promised } from '../workspace/src/inbox/owe.ts'
import { answer, setState, tooLong } from '../workspace/src/inbox/threads.ts'
import { fillIn } from '../workspace/src/booking/book.ts'

const MIN = 60_000, H = 60 * MIN, DAY = 24 * H, at = (when: string) => new Date(when).getTime()
/** A Friday, ten in the morning. */
const NOW = at('2026-12-18T10:00:00'), HOURS: Hours = { days: [1, 2, 3, 4, 5], from: '09:00', until: '18:00', soon: 60 }
const thread = (id: string, part: Partial<Thread> = {}): Thread => ({ id, wire: 'whatsapp', who: { name: id }, state: 'open', read: {}, at: NOW, made: 1, ...part })
const live = (part: Partial<Evening> = {}): Evening => ({ id: 'e', name: 'Lamps', state: 'over', shows: [], minutes: 30, most: 9, by: 'me', at: 1, said: [{ id: 'w1', who: 'Ola', words: 'how much is A3?', at: NOW - 3 * H, is: 'asks' }, { id: 'w2', who: 'Ola', words: 'and A4?', at: NOW - 2 * H, is: 'asks' }, { id: 'w3', who: 'Kim', words: 'lovely', at: NOW - 9 * H, is: 'other' }], ...part })
const boxOf = (part: Partial<Held> = {}, hours = HOURS) => { const start = bare({ name: 'Home shop' }, { id: 'me', name: 'Ann Lee' }); return new Box(memorySource(), { ...start, house: start.house!.map((one) => ({ ...one, zone: '', hours })), ...part }) }

describe('the order', () => {
  it('has the longest wait on top, whichever way they came', () => {
    const box = boxOf({ thread: [thread('new', { since: NOW - 5 * MIN }), thread('old', { since: NOW - 5 * H })], evening: [live()] })
    expect(owed(box, NOW).map((one) => one.name)).toEqual(['old', 'Ola', 'new']); expect(owed(box, NOW)[1]!.live).toMatchObject({ id: 'e', words: 'how much is A3?', more: 1 })
  })
  it('leaves out what is closed, however long it waited, and what waits for them', () => { expect(owed(boxOf({ thread: [thread('shut', { state: 'done', since: NOW - 9 * DAY }), thread('theirs', { state: 'waiting' })] }), NOW)).toEqual([]) })
  it('puts what came back by itself after everybody who waits for an answer', () => { expect(owed(boxOf({ thread: [thread('back', { state: 'later', until: NOW - DAY }), thread('asks', { since: NOW - MIN })] }), NOW).map((one) => one.name)).toEqual(['asks', 'back']) })
  it('leaves a comment to whoever speaks while the evening is on', () => { expect(owed(boxOf({ evening: [live({ state: 'on' })] }), NOW)).toEqual([]) })
})
describe('how long', () => {
  it('a night does not count, and neither does a weekend', () => {
    const house = { hours: HOURS, zone: '' }
    expect(openFor(house, at('2026-12-17T17:50:00'), NOW)).toBe(70 * MIN)
    expect(openFor(house, at('2026-12-18T17:30:00'), at('2026-12-21T09:15:00'))).toBe(45 * MIN)
    expect(tooLong(thread('t', { since: at('2026-12-19T12:00:00') }), house, at('2026-12-21T09:59:00'))).toBe(false); expect(tooLong(thread('t', { since: at('2026-12-19T12:00:00') }), house, at('2026-12-21T10:00:00'))).toBe(true)
  })
  it('a day the house is shut does not count, and one with other hours counts by those', () => {
    const house = { zone: '', hours: { ...HOURS, other: { '2026-12-17': null, '2026-12-18': { from: '09:30', until: '12:00' } } } }
    expect(openFor(house, at('2026-12-16T17:00:00'), NOW)).toBe(90 * MIN); expect(isOpen(house, at('2026-12-17T11:00:00'))).toBe(false); expect(isOpen(house, at('2026-12-18T13:00:00'))).toBe(false)
  })
  it('goes by the clock of the house, wherever this runs', () => { const there = { hours: HOURS, zone: 'Asia/Ho_Chi_Minh' }; expect(isOpen(there, Date.UTC(2026, 11, 18, 3))).toBe(true); expect(isOpen(there, Date.UTC(2026, 11, 18, 12))).toBe(false) })
  it('a house that never opens still sees who waits', () => { expect(openFor({ hours: { ...HOURS, days: [] }, zone: '' }, NOW - 2 * H, NOW)).toBe(2 * H) })
  it('a house that is shut for weeks does not run up a wait', () => { const other = Object.fromEntries(Array.from({ length: 40 }, (_, n) => [new Date(NOW - (n - 9) * DAY).toISOString().slice(0, 10), null])); expect(openFor({ hours: { ...HOURS, other }, zone: '' }, NOW - 2 * DAY, NOW)).toBe(0) })
  it('sums it up', () => { const all = owed(boxOf({ thread: [thread('a', { since: NOW - 20 * MIN }), thread('b', { since: at('2026-12-17T16:00:00') })] }), NOW); expect(owedSum(all)).toEqual({ n: 2, long: 1, first: at('2026-12-17T16:00:00') }); expect(promised(HOURS)).toEqual({ n: 1, of: 'h' }); expect(promised({ ...HOURS, soon: 90 })).toEqual({ n: 90, of: 'min' }) })
})
describe('what is an answer', () => {
  it('writing, closing it, and speaking on the phone', () => {
    const box = boxOf({ thread: [thread('a', { since: 1, heard: Date.now() }), thread('b', { since: 1 }), thread('c', { since: 1, row: 'r' })] })
    answer(box, box.one('thread', 'a')!, { words: 'Yes' }); setState(box, box.one('thread', 'b')!, 'done'); rang(box, { id: 'c', name: 'c', why: 'waits', thread: box.one('thread', 'c') }, 'missed'); expect(owed(box).map((one) => one.id)).toEqual(['c'])
    rang(box, { id: 'c', name: 'c', why: 'waits', thread: box.one('thread', 'c') }, 'spoke', { words: 'All good' }); expect(owed(box)).toEqual([])
  })
  it('a form with a way to reach them waits like a letter; one without has nobody to answer', () => {
    const table: Table = { id: 'asks', name: 'Questions', icon: 'Mail', one: 'question', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }], views: [], by: 'me', at: 1 }, box = boxOf({ table: [table] }), site: Site = { id: 's', kind: 'form', key: 'k', on: true, by: 'me', at: 1, table: 'asks', title: 'Ask us' }
    fillIn(box, site, table, { name: 'Nobody' }, {}); expect(owed(box)).toEqual([])
    fillIn(box, site, table, { name: 'Mia', phone: '+44 20 7946 0991' }, {}); expect(owed(box).map((one) => one.name)).toEqual(['Mia'])
  })
})
it('nobody has them yet: the owner hears of all of them as one thing to do', () => {
  const old = Date.now() - 20 * DAY, box = boxOf({ thread: [thread('a', { since: old }), thread('b', { since: old + 1 }), thread('c', { since: old, whose: 'me' })] })
  const all = asksFor('en').inbox(box); expect(all.map((one) => one.title)).toEqual(['c waits for you', '2 customers wait, and nobody has them yet'])
})
