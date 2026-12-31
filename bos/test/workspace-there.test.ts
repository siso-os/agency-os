// Their clock beside ours, whom a call would wake, what is asked where a country has several clocks, and what goes along when a customer is handed over.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Start, Thread, Turn } from '../workspace/src/base/model.ts'
import { bare } from '../workspace/src/bare.ts'
import { briefOf } from '../workspace/src/inbox/brief.ts'
import { clocksOf, countryOf, everyClock, goodHour, mayIRing, talkOf, thereOf } from '../workspace/src/inbox/there.ts'
import { give, turnsOf } from '../workspace/src/inbox/threads.ts'

const at = (iso: string) => Date.parse(iso), NOON = at('2026-12-15T12:00:00Z')
const house = (zone: string, more: Partial<Start> = {}) => { const empty = bare({}); return new Box(memorySource(), { ...empty, house: [{ ...empty.house![0]!, zone, currency: 'GBP' }], ...more } as Start) }
const thread = (who: Partial<Thread['who']> = {}): Thread => ({ id: 't', wire: 'whatsapp', who: { name: 'Noa Lind', phone: '819055550143', ...who }, state: 'open', read: {}, at: NOON, made: NOON })
const turn = (n: number, way: Turn['way'], words: string): Turn => ({ id: `u${n}`, thread: 't', way, by: way === 'in' ? '' : 'idris', at: NOON + n * 60_000, words })

describe('their clock', () => {
  it('knows every clock it names, and finds the country in front of a number', () => {
    for (const zone of everyClock()) expect(() => new Intl.DateTimeFormat('en', { timeZone: zone }), zone).not.toThrow()
    expect(['442079460156', '819055550178', '77015550167', '79165550167', '971505550167', '3585550167'].map(countryOf)).toEqual(['44', '81', '77', '7', '971', '358']); expect(countryOf('12')).toBeUndefined()
    expect(clocksOf('999')).toEqual([])
  })
  it('stands beside ours, and says when they sleep, past midnight too', () => {
    const box = house('Europe/London'), hour = (iso: string) => { const one = thereOf(box, { phone: '+81 90 5555 0143' }, at(iso))!; return [new Date(one.from).getUTCHours(), one.night] }
    expect(hour('2026-12-15T12:00:00Z')).toEqual([21, 'no']); expect(hour('2026-12-15T13:00:00Z')).toEqual([22, 'all']); expect(hour('2026-12-15T18:00:00Z')).toEqual([3, 'all']); expect(hour('2026-12-15T22:00:00Z')).toEqual([7, 'no'])
  })
  it('is left out for whoever lives here, has the same clock, or has a number that says nothing', () => {
    const box = house('Europe/London')
    expect(thereOf(box, { phone: '020 7946 0156' }, NOON)).toBeUndefined(); expect(thereOf(box, { phone: '+351 91 555 0143' }, NOON)).toBeUndefined(); expect(thereOf(box, {}, NOON)).toBeUndefined(); expect(thereOf(box, { phone: '12' }, NOON)).toBeUndefined()
  })
  it('counts the house as at home where its own number is, whatever clock it hangs by', () => {
    const site = { id: 's', kind: 'front', key: 'k', on: true, by: 'me', at: 0, phone: '+44 20 7946 0100' }, box = house('Asia/Ho_Chi_Minh', { site: [site] } as unknown as Partial<Start>)
    expect(thereOf(box, { phone: '+44 20 7946 0156' }, NOON)).toBeUndefined(); expect(thereOf(box, { phone: '+81 90 5555 0143' }, NOON)).toBeDefined()
  })
  it('asks where a country has several clocks, until one is written down', () => {
    const box = house('Europe/London'), many = thereOf(box, { phone: '+1 415 555 0143' }, NOON)!
    expect(many).toMatchObject({ ask: true, night: 'some' }); expect(new Date(many.from).getUTCHours()).toBe(2); expect(many.to).toBeGreaterThan(many.from)
    expect(mayIRing(box, many, 'en', String, NOON)).toBe('Which city are you in? I would like to ring you at an hour that suits you.')
    expect(thereOf(box, { phone: '+1 415 555 0143', zone: 'America/Los_Angeles' }, NOON)).toMatchObject({ ask: false, night: 'all', zones: ['America/Los_Angeles'] })
  })
  it('gives the hour of a call in their time first, when it is day there and we are open', () => {
    const box = house('Europe/London'), there = thereOf(box, { phone: '819055550143' }, NOON)!, when = goodHour(box.one('house', 'house'), 'Asia/Tokyo', at('2026-12-15T16:00:00Z')), say = (shown: number) => new Date(shown).toISOString().slice(11, 16)
    expect(new Date(when).getUTCHours()).toBeGreaterThanOrEqual(0); expect(new Date(when + 9 * 3_600_000).getUTCHours()).toBeGreaterThanOrEqual(9); expect(new Date(when + 9 * 3_600_000).getUTCHours()).toBeLessThan(20)
    const words = mayIRing(box, there, 'en', say, at('2026-12-15T16:00:00Z')), [theirs, ours] = [...words.matchAll(/(\d\d):00/g)].map((one) => Number(one[1]))
    expect(words).toContain('your time'); expect((theirs! - ours! + 24) % 24).toBe(9)
  })
  it('finds the talk by a number written at home or from abroad', () => {
    const box = house('Europe/London', { thread: [thread({ phone: '442079460156' })] })
    expect(talkOf(box, '020 7946 0156')?.id).toBe('t'); expect(talkOf(box, '+44 20 7946 0156')?.id).toBe('t'); expect(talkOf(box, '')).toBeUndefined()
  })
})

describe('handed to somebody else', () => {
  // A day is told with its year once that year is over, so the clock stands an hour after the talk.
  beforeEach(() => { vi.useFakeTimers({ now: NOON + 3_600_000, toFake: ['Date'] }) }); afterEach(() => { vi.useRealTimers() })
  const talked = [turn(1, 'in', 'Hello. Could you send the sofa to Osaka? We are four.'), turn(2, 'in', 'We move in on the 20th.'), turn(3, 'note', 'Will we send it?'), turn(4, 'out', 'Of course. We will ring you with a price tomorrow.')]
  it('reads out what was said, what they want and what we promised, with its day', () => {
    setLocale('en'); const box = house('Europe/London', { thread: [thread()], turn: talked })
    expect(briefOf(box, thread())).toEqual({ said: 'We move in on the 20th. (15 Dec)', wants: 'Could you send the sofa to Osaka?', promised: 'We will ring you with a price tomorrow. (15 Dec)' })
  })
  it('does not say the wish twice', () => {
    const box = house('Europe/London', { thread: [thread()], turn: [turn(1, 'in', 'Hello. When does it come? The painters are nearly done.')] })
    expect(briefOf(box, thread())).toEqual({ said: 'The painters are nearly done. (15 Dec)', wants: 'When does it come?' })
  })
  it('makes nothing up: a promise that is not there is left out', () => {
    const box = house('Europe/London', { thread: [thread()], turn: [turn(1, 'in', 'Hello there.')] })
    expect(briefOf(box, thread())).toEqual({ said: 'Hello there. (15 Dec)' }); expect(briefOf(house('Europe/London'), thread())).toEqual({})
  })
  it('stands in the talk as a note, and nobody is told of what they gave themselves', () => {
    const box = house('Europe/London', { thread: [thread()], turn: talked })
    give(box, box.one('thread', 't')!, 'lena', 'idris', 'Noa Lind', { wants: 'The sofa' })
    expect(turnsOf(box.all('turn'), 't').at(-1)).toMatchObject({ way: 'note', by: 'idris', words: 'The sofa', brief: { to: 'lena', wants: 'The sofa' } }); expect(box.all('notice').at(-1)).toMatchObject({ to: 'lena' })
    const before = box.all('turn').length; give(box, box.one('thread', 't')!, 'idris', 'idris', '', { wants: 'The sofa' }); expect(box.all('turn')).toHaveLength(before)
  })
})
