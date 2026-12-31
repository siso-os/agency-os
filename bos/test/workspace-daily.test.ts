// The day's report. The rules are a partner's, told again: sent as often as one likes until it closes, once and marked late after that, and what the day shows is
// written by whoever keeps the book.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { KINDS, newId, type Change, type Daily, type Held, type Kind, type Kinds, type Order, type Person, type Thread, type Turn } from '../workspace/src/base/model.ts'
import { dailyId, isAsked, maySend, owedBy, sealed, seenOf, shutsAt, standOf, teamOn } from '../workspace/src/daily/day.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const ZONE = 'Asia/Bangkok', at = (moment: string) => Date.parse(`${moment}:00+07:00`), DAY = '2026-03-04'
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', boss: 'ann', ...more })
const heldOf = (more: Partial<Held> = {}, house: Partial<Kinds['house']> = {}): Held => { const base = bare({ name: 'Team' }, { id: 'ann', name: 'ann' }); return { ...base, person: [...base.person!, person('bo'), person('cy', { boss: 'bo' }), person('di')], ...more, house: [{ ...base.house![0]!, zone: ZONE, daily: { from: '2026-03-01', who: [], until: 33 * 60 }, ...house }] } }
const here = (held: Held) => ({ all: (of: Kind) => (held[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never })
const daily = (who: string, day = DAY, more: Partial<Daily> = {}): Daily => ({ id: dailyId(who, day), who, day, saw: [], at: at(`${day}T18:00`), ...more })

describe('when it may be sent', () => {
  const box = here(heldOf()), had = daily('cy')
  it('closes at the set hour of the next morning, by the clock of the house', () => expect(shutsAt(box, DAY)).toBe(at('2026-03-05T09:00')))
  it('not before the day begins', () => expect([maySend(box, undefined, DAY, at('2026-03-03T23:59')), maySend(box, undefined, DAY, at('2026-03-04T00:00'))]).toEqual([{ cannot: 'early' }, { late: false }]))
  it('again and again until it closes, never late', () => expect([at('2026-03-04T18:00'), at('2026-03-05T08:59')].map((now) => maySend(box, had, DAY, now))).toEqual([{ late: false }, { late: false }]))
  it('from that minute on a sent one stands, and one never sent goes once, late', () => expect([maySend(box, had, DAY, at('2026-03-05T09:00')), maySend(box, undefined, DAY, at('2026-03-05T09:00')), maySend(box, daily('cy', DAY, { late: true }), DAY, at('2026-03-06T10:00'))]).toEqual([{ cannot: 'shut' }, { late: true }, { cannot: 'shut' }]))
  it('a rule beyond a noon or two days is held inside them', () => expect([60, 90 * 60].map((until) => shutsAt(here(heldOf({}, { daily: { from: DAY, who: [], until } })), DAY))).toEqual([at('2026-03-04T12:00'), at('2026-03-06T00:00')]))
  it('says where it stands', () => { const shuts = shutsAt(box, DAY); expect([standOf(undefined, shuts, shuts - 1), standOf(undefined, shuts, shuts), standOf(had, shuts, shuts + 9), standOf(daily('cy', DAY, { late: true }), shuts, shuts + 9)]).toEqual(['todo', 'missing', 'sent', 'late']) })
})

describe('of whom', () => {
  it('on days of work, of whoever is not away, never of the owner', () => expect([isAsked(here(heldOf()), 'cy', DAY), isAsked(here(heldOf()), 'cy', '2026-03-07'), isAsked(here(heldOf()), 'ann', DAY), isAsked(here(heldOf()), 'cy', '2026-02-27'), isAsked(here(heldOf({ leave: [{ id: 'l', who: 'cy', from: DAY, until: DAY, kind: 'holiday', state: 'yes', at: 1 }] })), 'cy', DAY), isAsked(here(heldOf({}, { daily: undefined })), 'cy', DAY)]).toEqual([true, false, false, false, false, false]))
  it('and on a day off that was worked', () => expect(isAsked(here(heldOf({ shift: [{ id: 's', who: 'cy', start: at('2026-03-07T10:00'), end: at('2026-03-07T12:00') }] })), 'cy', '2026-03-07')).toBe(true))
  it('only of those it names', () => { const box = here(heldOf({}, { daily: { from: DAY, who: ['ann', 'di'], until: 33 * 60 } })); expect(['ann', 'bo', 'di'].map((who) => isAsked(box, who, DAY))).toEqual([true, false, true]) })
  it('the team of a day: everybody asked, and whoever sent one anyway', () => { const box = here(heldOf({ daily: [daily('cy'), daily('ann')] })); expect(teamOn(box, DAY, at('2026-03-05T10:00'), () => true).map((one) => [one.who, one.is])).toEqual([['ann', 'sent'], ['bo', 'missing'], ['cy', 'sent'], ['di', 'missing']]) })
  it('is asked for in the last hours, and what was never sent goes on asking', () => {
    const box = here(heldOf({ daily: [daily('cy', '2026-03-03')] })); expect([at('2026-03-04T12:00'), at('2026-03-04T21:30'), at('2026-03-05T09:30')].map((now) => owedBy(box, 'cy', now).filter((one) => one.day >= '2026-03-03').map((one) => [one.day, one.late]))).toEqual([[], [[DAY, false]], [[DAY, true]]])
  })
})

describe('what the day shows', () => {
  const order = (id: string, when: string, more: Partial<Order> = {}): Order => ({ id, number: id, who: 'x', by: 'cy', at: at(when), currency: 'USD', state: 'over', steps: [{ id: 's', to: 'over', by: 'cy', at: at(when) }], lines: [{ id: 'l', words: 'mug', price: 1000, count: 2, tax: '0' }], ...more }) as Order
  const turn = (id: string, when: string, way: Turn['way'], by?: string): Turn => ({ id, thread: 't', at: at(when), way, words: id, ...(by ? { by } : {}) }) as Turn
  it('nothing for an empty day', () => expect(seenOf(here(heldOf()), 'cy', DAY)).toEqual([]))
  it('hours cut at midnight, what was handed over and no drafts, by who it is given to', () => {
    const box = here(heldOf({ shift: [{ id: 's', who: 'cy', start: at('2026-03-04T22:00'), end: at('2026-03-05T01:00') }], order: [order('a', '2026-03-04T10:00'), order('b', '2026-03-04T12:00', { whose: 'di' }), order('c', '2026-03-04T11:00', { state: 'draft', steps: [] }), order('d', '2026-03-05T12:00'), order('e', '2026-03-04T11:00', { state: 'confirmed', steps: [] })] }, { currency: 'USD' }))
    expect(seenOf(box, 'cy', DAY, at('2026-03-05T10:00'))).toEqual([{ is: 'minutes', n: 120 }, { is: 'sold', n: 1, cents: 2000, back: 0 }]); expect(seenOf(box, 'di', DAY, at('2026-03-05T10:00'))).toEqual([{ is: 'sold', n: 1, cents: 2000, back: 0 }])
  })
  it('an answer is the first line after theirs: ten in a row are one, a note is none', () => expect(seenOf(here(heldOf({ turn: [turn('1', '2026-03-04T09:00', 'in'), turn('n', '2026-03-04T09:01', 'note', 'cy'), turn('2', '2026-03-04T09:05', 'out', 'cy'), turn('3', '2026-03-04T09:06', 'out', 'cy'), turn('4', '2026-03-04T10:00', 'in'), turn('5', '2026-03-04T10:01', 'out', 'di')] })), 'cy', DAY, at('2026-03-04T18:00'))).toEqual([{ is: 'answers', n: 1 }]))
  it('who still waits is said of today, and not of a day long gone', () => {
    const box = here(heldOf({ thread: [{ id: 't', whose: 'cy', state: 'open', since: at('2026-03-04T09:00'), who: 'x', last: at('2026-03-04T09:00') } as unknown as Thread] })); expect([at('2026-03-04T18:00'), at('2026-03-09T10:00')].map((now) => seenOf(box, 'cy', DAY, now).map((one) => one.is))).toEqual([['waits'], []])
  })
  it('is written when it is sent, whatever the sender says', () => expect(sealed(here(heldOf()), { ...daily('cy'), saw: [{ is: 'sold', n: 99, cents: 1 }], late: true, at: 1 }, at('2026-03-04T18:00'))).toEqual({ ...daily('cy'), saw: [], at: at('2026-03-04T18:00') }))
})

describe('by whoever keeps the book', () => {
  let dir: string | undefined, os: Served | undefined
  afterEach(async () => { await os?.close(); os = undefined; if (dir) rmSync(dir, { recursive: true, force: true }); dir = undefined })
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(Date.now()), back = (days: number) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(Date.now() - days * 86_400_000)
  const open = async (held: Held) => { dir = mkdtempSync(join(tmpdir(), 'daily-')); os = await serve({ keep: sqliteKeep(dir), first: () => held }); return os }, put = (who: string, now: Daily | null, was: Daily | null = null) => os!.write(who, [{ id: newId(), of: 'daily', item: (now ?? was)!.id, was, now, by: who, at: Date.now() } as Change])
  it('stamps the time, the lateness and the counts; a sent one may be sent again today, never one of a closed day', async () => {
    const one = await open(heldOf()), mine = daily('cy', today(), { good: 'fine', at: 5, late: true, saw: [{ is: 'sold', n: 50 }] })
    await put('cy', mine); const kept = one.box.one('daily', mine.id)!; expect([kept.saw, kept.late, kept.at > 5, kept.good]).toEqual([[], undefined, true, 'fine'])
    await put('cy', { ...kept, good: 'better' }, kept)
    const old = daily('cy', back(4)); await put('cy', old); const late = one.box.one('daily', old.id)!; expect(late.late).toBe(true); await expect(put('cy', { ...late, good: 'x' }, late)).rejects.toThrow()
  })
  it('nobody writes for somebody else, before the day, or takes one away', async () => {
    const one = await open(heldOf()), mine = daily('cy', today()); await expect(put('ann', mine)).rejects.toThrow(); await expect(put('cy', daily('cy', back(-2)))).rejects.toThrow(); await expect(put('cy', { ...mine, id: 'other' })).rejects.toThrow()
    await put('cy', mine); const kept = one.box.one('daily', mine.id)!; await expect(put('cy', null, kept)).rejects.toThrow()
  })
  it('is read by whoever sent it and those above, by nobody beside them', () => { const held = heldOf(), box = here(held) as never, one = daily('cy'); expect(KINDS).toContain('daily'); expect(['cy', 'bo', 'ann', 'di'].map((who) => sees(box, who, 'daily', one))).toEqual([true, true, true, false]); expect(asSeen(box, 'bo', 'daily', one)).toEqual(one) })
})
