// Nothing falls between two people: who is there to take something over, who is suggested instead, whose move a case is, and what it remembers of who had it.
import { beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import type { Case, CaseDeed, Duty, FlowStep, Leave, Person, Thread } from '../workspace/src/base/model.ts'
import { standOf, waitsFor, whoseMove, wrongCase, wrongDeed } from '../workspace/src/flow/run.ts'
import { inHeap } from '../workspace/src/inbox/threads.ts'
import { awakeFor, firstBack, offNow } from '../workspace/src/people/awake.ts'
import type { World } from '../workspace/src/base/line.ts'

beforeEach(() => setLocale('en'))
const HOUR = 3_600_000, NOON = Date.UTC(2026, 2, 4, 12), person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: 'Till', team: 'Shops', email: '', access: 'member', zone: 'UTC', ...more })
const world = (people: Person[], more: { duty?: Duty[]; leave?: Leave[] } = {}): World => { const held: Record<string, { id: string }[]> = { person: people, duty: more.duty ?? [], leave: more.leave ?? [], house: [{ id: 'house', zone: 'UTC' } as never] }; return { all: (of: string) => held[of] ?? [], one: (of: string, id: string) => held[of]?.find((one) => one.id === id) } as never }
const shift = (id: string, who: string, start: number, long = 8): Duty => ({ id, who, start, end: start + long * HOUR, by: 'x', at: 1, told: { who, start, end: start + long * HOUR, at: 1 } }) as unknown as Duty

describe('is somebody there to take it', () => {
  it('knows the night where they are, not where we are', () => {
    const here = person('ann'), far = person('bo', { zone: 'Asia/Tokyo' }), box = world([here, far])
    expect(offNow(box, here, NOON)).toBeUndefined()
    const at = Date.UTC(2026, 2, 4, 15), off = offNow(box, far, at)
    expect(off).toMatchObject({ is: 'asleep', next: Date.UTC(2026, 2, 4, 22) }); expect(offNow(box, here, at)).toBeUndefined()
    // Whoever has it open is not asleep.
    expect(offNow(box, far, at, true)).toBeUndefined()
  })
  it('knows days off, the rota, hours of their own, and that somebody is done for today', () => {
    const cy = person('cy'), box = world([cy], { leave: [{ id: 'l', who: 'cy', from: '2026-03-03', until: '2026-03-06', kind: 'holiday', state: 'yes', at: 1 } as never] })
    expect(offNow(box, cy, NOON)).toEqual({ is: 'away', until: '2026-03-06' })
    const rota = world([cy], { duty: [shift('a', 'cy', NOON - 30 * HOUR), shift('b', 'cy', NOON + 21 * HOUR)] })
    expect(offNow(rota, cy, NOON)).toEqual({ is: 'off', next: NOON + 21 * HOUR }); expect(offNow(rota, cy, NOON + 22 * HOUR)).toBeUndefined()
    const own = person('di', { work: { days: [1, 2, 3], from: '08:00', until: '11:00' } }); expect(offNow(world([own]), own, NOON)).toEqual({ is: 'off', next: Date.UTC(2026, 2, 9, 8) }); expect(offNow(world([own]), own, NOON - 2 * HOUR)).toBeUndefined()
    expect(offNow(world([cy]), { ...cy, presence: 'off' }, NOON)).toEqual({ is: 'done' })
  })
  it('suggests who does the same and has least to do, never an agent, a guest, or somebody off', () => {
    const all = [person('ann'), person('bo', { zone: 'America/Los_Angeles' }), person('cy', { role: 'Books', team: 'Office' }), person('di'), person('bot', { agent: true }), person('gus', { access: 'guest' }), person('eve', { left: 1 })]
    expect(awakeFor(world(all), { like: all[1], not: ['bo'], load: (one) => (one.id === 'ann' ? 4 : 1), most: 9 }, NOON).map((one) => one.id)).toEqual(['di', 'ann', 'cy'])
  })
  it('says who is back first when nobody is there', () => {
    const night = Date.UTC(2026, 2, 4, 2), all = [person('ann'), person('bo', { zone: 'Asia/Dhaka' })]
    expect(awakeFor(world(all), {}, night - 4 * HOUR).length).toBe(0); expect(firstBack(world(all), {}, night - 4 * HOUR)?.one.id).toBe('bo')
  })
})
it('puts whoever waits for an answer of ours on top, the longest first, and what is only open again under them', () => {
  const one = (id: string, more: Partial<Thread>) => ({ id, state: 'open', at: 9, made: 1, read: {}, who: { name: id }, wire: 'web', ...more }) as Thread
  expect(inHeap([one('again', { at: 1 }), one('late', { since: 5 }), one('longest', { since: 2 }), one('over', { state: 'done' })], 'open').map((each) => each.id)).toEqual(['longest', 'late', 'again'])
})

describe('a case that remembers who had it', () => {
  const STEPS: FlowStep[] = [{ id: 'look', words: 'Look', who: [], fill: [] }, { id: 'mend', words: 'Mend', who: ['bo'], fill: [] }, { id: 'yes', words: 'Agree', who: ['*owners'], fill: [], yes: true }]
  const people = [person('ann', { access: 'owner' }), person('bo'), person('cy', { boss: 'ann' }), person('di'), person('bot', { agent: true }), person('gone', { left: 1 })], box = world(people)
  const one = (trail: CaseDeed[] = [], by = 'cy'): Case => ({ id: 'c', flow: 'f', name: 'Broken bowl', steps: STEPS, trail, by, made: 1, at: 1 }), deed = (did: CaseDeed['did'], by: string, more: Partial<CaseDeed> = {}): CaseDeed => ({ id: `${did}-${by}-${more.to ?? ''}`, did, by, at: 2, step: 'look', ...more })
  const pass = (by: string, to: string, more: Partial<CaseDeed> = {}) => deed('hand', by, { to, why: 'I am off', ...more })
  it('is passed on by whoever has it, with why, to somebody who works here', () => {
    const mine = one([deed('take', 'bo')])
    expect(wrongDeed(box, mine, pass('bo', 'di'))).toBeUndefined(); expect(wrongDeed(box, mine, pass('bo', 'di', { why: ' ' }))).toBe('why'); expect(wrongDeed(box, mine, pass('di', 'cy'))).toBe('theirs'); expect(wrongDeed(box, mine, pass('ann', 'di'))).toBeUndefined()
    for (const to of ['bo', 'bot', 'gone', 'nobody']) expect(wrongDeed(box, mine, pass('bo', to)), to).toBe('gone')
    const now = one([deed('take', 'bo'), pass('bo', 'di')]); expect(standOf(now).open[0]!.holds).toBe('di'); expect(waitsFor(box, now, standOf(now).open[0]!)).toEqual(['di'])
    // Only whoever has it goes on with it, and nothing of who had it can be written over.
    expect(wrongDeed(box, now, deed('done', 'bo', { answers: {} }))).toBe('taken'); expect(wrongCase(box, now, { ...now, trail: [now.trail[1]!] }, 'di')).toBe('fixed'); expect(wrongCase(box, now, { ...now, trail: [...now.trail, pass('bo', 'cy')] }, 'di')).toBe('name')
  })
  it('has one next move, and it is always somebody’s', () => {
    const move = (it: Case, at = box) => whoseMove(at, it, standOf(it).open[0]!)
    // Anybody may take it: until then it is for whoever opened it.
    expect(move(one())).toBe('cy'); expect(move(one([deed('take', 'di')]))).toBe('di')
    expect(move(one([deed('take', 'di'), deed('free', 'di')]))).toBe('cy')
    expect(move(one([deed('done', 'di', { answers: {} })]))).toBe('bo')
    const without = (...ids: string[]) => world(people.map((each) => (ids.includes(each.id) ? { ...each, left: 5 } : each)))
    expect(move(one(), without('cy'))).toBe('ann'); expect(move(one([deed('take', 'di')]), without('di'))).toBe('cy'); expect(move(one([deed('done', 'di', { answers: {} })]), without('bo'))).toBe('ann')
    // A yes is never asked of whoever wants it.
    expect(move(one([deed('done', 'di', { answers: {} }), deed('done', 'bo', { step: 'mend', answers: {} })]))).toBe('ann')
  })
})
