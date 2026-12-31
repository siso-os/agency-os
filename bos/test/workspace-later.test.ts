// origin: siso build. Words that wait: they go out at their moment as if they were written then, follow the days off of whoever they wait
// for, and nobody but their writer sees them before.
import { describe, expect, it, vi } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import type { Later, Leave } from '../workspace/src/base/model.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { moments } from '../workspace/src/calendar/moments.ts'
import { sample } from '../workspace/src/sample.ts'
import { mayWrite, sees } from '../workspace/src/server/sight.ts'
import { isLong, pageOf } from '../workspace/src/talk/make.ts'
import { dueOf, goOut, remind, sayDue, sayLater, worksFrom } from '../workspace/src/talk/later.ts'

const HOUR = 3_600_000, open = () => { const box = new Box({ read: async () => ({}), write: async () => {} }, sample()); box.me = 'ines'; for (const one of [...box.all('later')]) box.drop('later', one.id); return box }
const said = (box: Box, room: string) => box.all('message').filter((one) => one.room === room)

describe('a message for later', () => {
  it('goes out at its moment, once, by whoever wrote it, and tells whoever is named', () => {
    const box = open(), room = box.one('room', 'work')!, before = said(box, 'work').length, now = Date.now()
    sayLater(box, room, now + HOUR, 'Ask @[person:leo] first. See #/tables/tasks/t1'); sayDue(box, 'ines', now); expect(said(box, 'work')).toHaveLength(before)
    sayDue(box, 'hana', now + 2 * HOUR); expect(said(box, 'work')).toHaveLength(before)
    sayDue(box, undefined, now + 2 * HOUR); sayDue(box, undefined, now + 3 * HOUR)
    expect(said(box, 'work')).toHaveLength(before + 1); expect(said(box, 'work').at(-1)).toMatchObject({ by: 'ines', words: 'Ask @[person:leo] first. See #/tables/tasks/t1', carries: { of: 'row', id: 't1' } }); expect(box.all('later')).toHaveLength(0)
    expect(box.all('notice').filter((one) => one.to === 'leo' && one.on?.at === said(box, 'work').at(-1)!.id)).toHaveLength(1)
  })
  it('for somebody who is away it waits for their first hour back, and moves when they do', () => {
    vi.useFakeTimers({ now: new Date('2027-03-02T10:00:00Z'), toFake: ['Date'] })
    try {
      const box = open(), off = (until: string): Leave => ({ id: 'off', who: 'leo', from: '2027-03-01', until, kind: 'holiday', state: 'yes', at: 1 }); box.patch('person', 'leo', { zone: 'Asia/Tokyo', away: undefined }); for (const one of [...box.all('duty')]) box.drop('duty', one.id); box.put('leave', off('2027-03-05'))
      const wait = sayLater(box, box.one('room', 'work')!, Date.now() + HOUR, 'Welcome back', { back: 'leo' })
      // Friday is the last day off: Monday at nine, in Tokyo.
      expect(new Date(dueOf(box, wait)).toISOString()).toBe('2027-03-08T00:00:00.000Z'); box.put('leave', off('2027-03-02')); expect(new Date(dueOf(box, wait)).toISOString()).toBe('2027-03-03T00:00:00.000Z')
      // On the rota it is their next shift that they were told of, not the hours of the house.
      const shift = (from: string, told: boolean) => { const one = { who: 'leo', start: Date.parse(from), end: Date.parse(from) + 6 * HOUR, at: 1 }; return { ...one, id: from, by: 'ines', ...(told ? { told: one } : {}) } }; box.put('duty', shift('2027-03-04T03:00:00Z', false)); box.put('duty', shift('2027-03-04T09:00:00Z', true)); expect(new Date(dueOf(box, wait)).toISOString()).toBe('2027-03-04T09:00:00.000Z'); for (const one of [...box.all('duty')]) box.drop('duty', one.id)
      vi.setSystemTime(new Date('2027-03-03T00:01:00Z')); expect(worksFrom(box, box.one('person', 'leo')!)).toBe(Date.now()); sayDue(box); expect(said(box, 'work').at(-1)!.words).toBe('Welcome back')
    } finally { vi.useRealTimers() }
  })
  it('is not said in a room its writer is no longer in, nor in one that is gone, and says so', () => {
    const box = open(), room = box.one('room', 'care')!, before = said(box, 'care').length, one = sayLater(box, room, 1, 'Too late'); box.patch('room', 'care', { people: ['hana'] }); goOut(box, one)
    expect(said(box, 'care')).toHaveLength(before); expect(box.all('notice').at(-1)).toMatchObject({ to: 'ines', words: 'Could not be sent: Too late' })
    const lost = sayLater(box, room, 1, 'Nobody'); box.drop('room', 'care'); goOut(box, lost); expect(box.all('later')).toHaveLength(0)
    const agent = { ...sayLater(box, box.one('room', 'work')!, 1, 'I am switched off'), by: 'scout' } as Later; box.patch('person', 'scout', { off: true }); const many = said(box, 'work').length; goOut(box, agent); expect(said(box, 'work')).toHaveLength(many)
  })
  it('a message comes back to whoever asked, once, at the last moment they chose', () => {
    const box = open(), message = box.one('message', 'm-pages')!, now = Date.now(); remind(box, message, now + HOUR); remind(box, message, now + 5 * HOUR); expect(box.all('later')).toHaveLength(1)
    sayDue(box, 'ines', now + 2 * HOUR); expect(box.all('later')).toHaveLength(1); sayDue(box, 'ines', now + 6 * HOUR); expect(box.all('later')).toHaveLength(0); expect(box.all('notice').at(-1)).toMatchObject({ to: 'ines', by: 'ines', on: { of: 'room', id: 'work', at: 'm-pages' } })
  })
})
it('nobody else sees what waits, or puts words in another mouth', () => {
  const box = open(), one = sayLater(box, box.one('room', 'work')!, 5, 'Between me and the clock')
  expect(sees(box, 'ines', 'later', one)).toBe(true); expect(sees(box, 'priya', 'later', one)).toBe(false)
  expect(mayWrite(box, 'ines', { of: 'later', was: null, now: one })).toBe(true); expect(mayWrite(box, 'priya', { of: 'later', was: null, now: one })).not.toBe(true); expect(mayWrite(box, 'priya', { of: 'later', was: one, now: null })).not.toBe(true)
})
it('the moments are ahead of us on every hour of the week', () => { for (let hour = 0; hour < 168; hour++) { const now = Date.parse('2027-03-01T00:30:00') + hour * HOUR, all = moments(now); expect(all.every(([, at]) => at > now)).toBe(true); expect(new Set(all.map(([id]) => id)).size).toBe(all.length); expect(all.length).toBeGreaterThan(1) } })
it('a long text becomes a page, called what its first line says, with the names in it still names', () => {
  const box = open(), body = Array.from({ length: 30 }, (_, n) => `Line ${n} for @[person:leo]`).join('\n'); expect(isLong(body)).toBe(true); expect(isLong('Short.')).toBe(false)
  const { carries } = pageOf(box, `# How we close\n${body}`), doc = box.one('doc', carries!.id)!; expect(doc.title).toBe('How we close'); expect(JSON.stringify(doc.body)).toContain('Line 29'); expect(JSON.stringify(doc.body)).not.toContain('How we close')
  expect(box.one('doc', pageOf(box, 'word '.repeat(400)).carries!.id)!.title.length).toBeLessThan(80)
})
it('an agent has words wait too, and takes them away again', () => {
  const box = open(), said = (given: object) => act(box, 'scout', 'say', given); for (const one of [...box.all('duty')]) box.drop('duty', one.id); box.patch('person', 'scout', { may: {} })
  const told = said({ to: ['Tom Becker'], words: 'The letter is in Files.', when: 'back' }), one = box.all('later')[0]!; expect(told.wrong, told.text).toBeUndefined(); expect(one).toMatchObject({ by: 'scout', back: 'tom', words: 'The letter is in Files.' }); expect(one.due).toBe(dueOf(box, one)); expect(box.all('message').some((each) => each.by === 'scout' && each.words.startsWith('The letter'))).toBe(false)
  expect(said({ to: ['#Projects'], words: 'x', when: 'back' }).text).toContain('one person'); expect(said({ to: ['#Projects'], words: 'x', when: '2020-01-01 09:00' }).text).toContain('is over'); expect(said({ to: ['#Projects'], words: 'x', when: '2099-01-01 09:00', choices: ['a', 'b'] }).wrong).toBe(true)
  expect(act(box, 'scout', 'remove', { what: [`later/${one.id}`] }).text).toMatch(/^Took away/); expect(box.all('later')).toHaveLength(0)
})
