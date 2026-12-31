// The first page says something of its own in each moment of the day, out of what is there, and tells no quiet day as a loss.
import { beforeAll, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import { goodOf, momentOf, momentSays } from '../workspace/src/home/moment.ts'

beforeAll(() => { setLocale('en') })
/** A Wednesday. */
const at = (hour: number, day = 16) => new Date(2026, 11, day, hour, 0).getTime()
const open = () => { const box = new Box(memorySource(), bare({ name: 'Test' })); box.put('person', { ...box.one('person', box.me)!, since: '2024-01-01' }); return box }
const table = { id: 'jobs', name: 'Jobs', one: 'job', icon: 'Table2', order: 1, by: 'me', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'who', name: 'Who', type: 'person' }, { id: 'state', name: 'State', type: 'choice', options: [{ id: 'open', label: 'Open', tone: 'idle' }, { id: 'done', label: 'Done', tone: 'ok', done: true }] }] }
const finish = (box: Box, id: string, when: number, who = box.me) => { if (!box.one('table', 'jobs')) box.put('table', table as never); box.put('row', { id, table: 'jobs', order: 1, by: who, at: when, made: 1, done: when, values: { name: id, who, state: 'done' } } as never) }

describe('the moment of the day', () => {
  it('is another one in the morning, at work, in the evening, on a first day, on a day off and after a week away', () => {
    const box = open(), off = open(), fresh = open()
    off.put('leave', { id: 'l', who: off.me, from: '2026-12-16', until: '2026-12-17', kind: 'holiday', state: 'yes', at: 1 }); fresh.put('person', { ...fresh.one('person', fresh.me)!, since: '2026-12-16' })
    expect([momentOf(box, at(8)), momentOf(box, at(14)), momentOf(box, at(21)), momentOf(fresh, at(9)), momentOf(off, at(9)), momentOf(box, at(9), at(9, 8))]).toEqual(['morning', 'day', 'evening', 'first', 'off', 'back'])
    expect(momentOf(box, at(9), at(9, 14))).toBe('morning')
    const said = [momentSays(box, 'en', at(8)), momentSays(box, 'en', at(14)), momentSays(box, 'en', at(21)), momentSays(fresh, 'en', at(9)), momentSays(off, 'en', at(9)), momentSays(box, 'en', at(9), at(9, 8))].map((one) => one.words)
    expect(new Set(said).size).toBe(6); for (const one of said) { expect(one).toMatch(/[.?!”]$/); expect(one).not.toMatch(/undefined|NaN|\b0\b|!/) }
  })
  it('says it in Vietnamese too', () => { const box = open(); for (const hour of [8, 14, 21]) expect(momentSays(box, 'vi', at(hour)).words).toMatch(/[ạ-ỹà-ừđ]/i) })
  it('marks what tells that something is not there, so that it is not told when nobody could read it', () => {
    const box = open(); expect(momentSays(box, 'en', at(14)).nothing).toBe(true); finish(box, 'a', at(13)); const said = momentSays(box, 'en', at(14)); expect(said.nothing).toBeUndefined(); expect(said.words).toContain('one task')
  })
  it('after a week away it counts what was done meanwhile, and no nought', () => {
    const box = open(); expect(momentSays(box, 'en', at(9), at(9, 8)).words).not.toMatch(/\b0\b|no tasks/); finish(box, 'a', at(12, 10)); finish(box, 'b', at(12, 11)); expect(momentSays(box, 'en', at(9), at(9, 8)).words).toContain('2 tasks were finished')
  })
})
describe('one good thing from yesterday', () => {
  it('thanks before a count; and where nothing is on record, nothing is said', () => {
    const box = open(); expect(goodOf(box, 'en', at(9))).toBeUndefined()
    finish(box, 'a', at(12, 15)); expect(goodOf(box, 'en', at(9))!.words).toBe('You finished one task yesterday.')
    box.put('person', { id: 'hana', name: 'Hana Ito', role: '', team: '', email: '', access: 'member' }); box.put('thanks', { id: 't', by: 'hana', to: [box.me], words: 'You saved the evening', at: at(17, 15) } as never)
    expect(goodOf(box, 'en', at(9))!.words).toBe('Yesterday Hana thanked you: “You saved the evening”')
  })
  it('what was done two days ago is not yesterday', () => { const box = open(); finish(box, 'a', at(12, 14)); expect(goodOf(box, 'en', at(9))).toBeUndefined() })
})
