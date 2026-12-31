// @vitest-environment jsdom
// The day played back: what is read off the records, who may see it, runs of small work, the film's pace, and the light of an hour.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Deed, Held, Person, Row, Table } from '../workspace/src/base/model.ts'
import { dayStart } from '../workspace/src/base/words.ts'
import { bare } from '../workspace/src/bare.ts'
import { sample } from '../workspace/src/sample.ts'
import { figuresOf, filmOf, hoursOf, skyAt } from '../workspace/src/story/film.ts'
import { happened, lineOf, type Happening } from '../workspace/src/story/happened.ts'

const HOUR = 3_600_000, MINUTE = 60_000, NOW = new Date('2026-12-23T18:00:00').getTime(), day = dayStart(NOW), at = (hour: number, minute = 0) => day + hour * HOUR + minute * MINUTE
const words = (one?: Happening) => one?.says.map((piece) => piece.words).join('')
const PERSON = (id: string, name: string, part: Partial<Person> = {}): Person => ({ id, name, role: '', team: '', email: '', access: 'member', ...part })
const TASKS: Table = { id: 'tasks', name: 'Tasks', icon: 'ListTodo:info', at: 0, by: 'ann', fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'kind', name: 'Kind', type: 'text' }], views: [] } as unknown as Table
const ROW = (id: string, kind: string, when: number, by = 'scout'): Row => ({ id, table: 'tasks', order: 1, values: { name: `Task ${id}`, kind }, by, at: when, made: 1 })
const did = (id: string, when: number, part: Partial<Deed> = {}): Deed => ({ id: `d${id}`, by: 'scout', at: when, state: 'done', changes: [{ of: 'row', item: id, was: ROW(id, '', 1), now: ROW(id, 'Call', when) }], ...part }) as Deed
const open = (more: Held) => { const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann Lee' }); return new Box(memorySource(), { ...held, person: [...held.person!, PERSON('bob', 'Bob Ray'), PERSON('scout', 'Scout', { agent: true } as Partial<Person>)], table: [...(held.table ?? []), TASKS], doc: [], ...more }) }
const all = (box: Box, lang: 'en' | 'vi' = 'en') => happened(box, day, day + 24 * HOUR, lang)
beforeEach(() => { vi.useFakeTimers({ now: NOW }) })

describe('what happened', () => {
  it('puts small things an agent did one after another into one run, and leaves what came an hour later alone', () => {
    const found = all(open({ row: ['a', 'b', 'c', 'd'].map((id) => ROW(id, 'Call', at(10))), deed: [did('a', at(10)), did('b', at(10, 5)), did('c', at(10, 11)), did('d', at(12))] })).filter((one) => one.by === 'scout')
    expect(found.map((one) => [one.at, one.since, one.many, one.changes?.length])).toEqual([[at(10, 11), at(10), 3, 3], [at(12), undefined, undefined, 1]])
  })
  it('tells a thing an agent did once: by its deed, not again by the thing', () => { expect(all(open({ row: [ROW('a', 'Call', at(10))], deed: [did('a', at(10))] })).filter((one) => one.sort === 'table')).toHaveLength(1) })
  it('says the yes and what came of it, in that order', () => {
    const found = all(open({ row: [ROW('a', 'Call', at(11))], deed: [did('a', at(9), { said: { by: 'ann', at: at(11), words: 'Go on' } } as Partial<Deed>)] }))
    expect(found.map((one) => [one.by, one.sort, one.quote])).toEqual([['ann', 'word', 'Go on'], ['scout', 'table', undefined]]); expect(words(found[0])).toMatch(/^Said yes: Scout, /)
  })
  it('leaves out talk of others: a room you are not in, and what two people write each other', () => {
    const say = (id: string, room: string) => ({ id, room, by: 'bob', at: at(9), words: `in ${id}` })
    const box = open({ room: [{ id: 'open', name: 'Open', kind: 'room', people: [], at: 0 }, { id: 'shut', name: 'Shut', kind: 'room', people: ['bob'], secret: true, closed: true, private: true, at: 0 }, { id: 'two', name: '', kind: 'direct', people: ['bob', 'scout'], at: 0 }] as unknown as Held['room'], message: [say('m1', 'open'), say('m2', 'shut'), say('m3', 'two')] as unknown as Held['message'] })
    expect(all(box).map((one) => one.quote)).toEqual(['in m1'])
  })
  it('puts many rows of one hand together, one alone by its name, and nothing of another day', () => {
    const found = all(open({ row: [ROW('a', '', at(9), 'bob'), ROW('b', '', at(9, 2), 'bob'), ROW('c', '', at(15), 'bob'), ROW('old', '', at(-5), 'bob'), ROW('gone', '', at(9, 1), 'bob')].map((one) => (one.id === 'gone' ? { ...one, bin: true } : one)) as Row[] }))
    expect(found.map(words)).toEqual(['Changed 2 things in Tasks', 'Changed Task c']); expect(found.map((one) => one.many)).toEqual([2, undefined])
  })
  it('has every hour of the sample in both languages: in order, each thing once, nothing empty, nothing still to come', () => {
    for (const lang of ['en', 'vi'] as const) {
      const box = new Box(memorySource(), sample()), found = happened(box, day, Date.now(), lang)
      expect(found.length).toBeGreaterThan(30); expect(new Set(found.map((one) => one.id)).size).toBe(found.length); expect(found.map((one) => one.at)).toEqual(found.map((one) => one.at).sort((a, z) => a - z))
      for (const one of found) { expect(words(one)!.trim(), one.id).not.toBe(''); expect(words(one), one.id).not.toMatch(/undefined|NaN|\||\{n\}/); expect(one.by ? box.one('person', one.by) : one.name, one.id).toBeTruthy() }
      const lines = new Set(found.map(lineOf)); expect([...lines].filter((one) => box.one('person', one)?.agent).length).toBeGreaterThan(1)
    }
  })
})
describe('the film', () => {
  const things = [{ at: at(8) }, { at: at(8, 1) }, { at: at(17), quiet: true }]
  it('never runs back, stops at everything, and is quick over the hours between', () => {
    const film = filmOf(things, day, at(18)); let last = -1, stood = 0
    for (let n = 0; n <= film.length + 1; n += .01) { const now = film.clockAt(n); expect(now).toBeGreaterThanOrEqual(last); if (now === at(8)) stood += .01; last = now }
    expect(film.clockAt(film.length)).toBe(at(18)); expect(stood).toBeCloseTo(1.1, 1); expect(film.clockAt(film.secondOf(at(12)))).toBeCloseTo(at(12), -2); expect(film.length).toBeLessThan(6)
  })
  it('is no longer than it may be, however much happened', () => { expect(filmOf(Array.from({ length: 900 }, (_, n) => ({ at: at(6) + n * MINUTE / 2 })), day, at(20)).length).toBeCloseTo(60, 3) })
  it('keeps the dots of its big clock in their own place, also where the country writes 7:30 AM', () => {
    expect(figuresOf('07:30')).toEqual(['0', '7', ':', '3', '0', '']); expect(figuresOf('7:30 AM')).toEqual(['', '7', ':', '3', '0', 'AM']); expect(figuresOf('12:05\u00a0PM')).toEqual(['1', '2', ':', '0', '5', 'PM'])
  })
  it('is there for a day with nothing in it', () => { const film = filmOf([], day, at(4)); expect(film.length).toBeGreaterThan(0); expect(film.clockAt(99)).toBe(at(4)); const hours = hoursOf([], day, at(18)); expect(hours.until - hours.from).toBeGreaterThanOrEqual(4 * HOUR) })
  it('draws from the hour before the first thing to the one after the last', () => { expect(hoursOf([{ at: at(8, 10) }, { at: at(16, 50) }], day, at(18))).toEqual({ from: at(7), until: at(18) }) })
  it('is dark at night, light at noon, and glows in between', () => { expect(skyAt(at(2)).night).toBe(1); expect(skyAt(at(12))).toEqual({ night: 0, glow: 0 }); expect(skyAt(at(18, 36)).glow).toBeCloseTo(1); expect(skyAt(at(23)).night).toBe(1) })
})
