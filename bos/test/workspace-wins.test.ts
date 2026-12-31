// origin: siso build. Thank-yous, the road and what counts: who comes to which step when, that nothing counts twice, that a badge is told
// once, who may write what, and that an agent can hang a card on the wall.
import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { asksOf } from '../workspace/src/asks.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Person, Row, Rung, Table, Thanks } from '../workspace/src/base/model.ts'
import { LIST, speak } from '../workspace/src/hands/mcp.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { billSum } from '../workspace/src/money/sums.ts'
import { sample } from '../workspace/src/sample.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { happened } from '../workspace/src/story/happened.ts'
import { ideasFor } from '../workspace/src/wins/ideas.ts'
import { MARKS } from '../workspace/src/wins/marks.ts'
import { USUAL, comingOn, roadOf, stepName, walkerOf, walkersOf } from '../workspace/src/wins/road.ts'
import { treeOf } from '../workspace/src/wins/tree.tsx'
import { newsFor } from '../workspace/src/wins/use-news.ts'
import { beGlad, goodIn, thank } from '../workspace/src/wins/wall.ts'
import { together, wayFor } from '../workspace/src/wins/way.ts'
import { eventsOf, linesFor, plays, standingOf, thankedFor, weekBoard } from '../workspace/src/wins/work.ts'

const NOW = Date.UTC(2026, 9, 21, 12), DAY = 86_400_000
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: `${id[0]!.toUpperCase()}${id.slice(1)} Test`, role: '', team: '', email: '', access: 'member', presence: 'here', ...part })
const JOBS: Table = { id: 'jobs', name: 'Jobs', icon: 'Hammer', tone: 'action', by: 'boss', at: 0, key: 'n', fields: [{ id: 'n', name: 'Name', type: 'text' }, { id: 'who', name: 'Who', type: 'person' }, { id: 's', name: 'Status', type: 'choice', options: [{ id: 'todo', name: 'To do', tone: 'neutral' }, { id: 'done', name: 'Done', tone: 'ok' }] }], views: [] } as unknown as Table
const house = (held: Partial<Held> = {}, me = 'boss', road?: Rung[]) => new Box(memorySource(), {
  house: [{ id: 'house', name: 'Test', look: 'harbour', mode: 'light', currency: 'EUR', zone: 'Europe/Berlin', lang: 'en', ground: '', places: [], me, ...(road ? { road } : {}) }],
  person: [PERSON('boss', { access: 'owner', since: '2020-01-01' }), PERSON('mia', { boss: 'boss', since: '2025-10-21' }), PERSON('ana', { boss: 'mia', since: '2026-10-10' }), PERSON('ben', { boss: 'mia' }), PERSON('dot', { boss: 'mia', agent: true, since: '2026-01-01' }), PERSON('gus', { access: 'guest', since: '2026-01-01' }), PERSON('old', { left: 1, since: '2024-10-21' })],
  table: [JOBS], ...held,
} as Held)
const card = (id: string, by: string, to: string[], at = NOW, part: Partial<Thanks> = {}): Thanks => ({ id, by, to, words: 'Well done', mark: 'heart', at, ...part }) as Thanks

beforeEach(() => { vi.useFakeTimers({ now: NOW, toFake: ['Date'] }); setLocale('en') })
afterEach(() => { vi.useRealTimers() })

describe('the road', () => {
  it('says how long a step is as somebody would, in both languages', () => {
    expect(USUAL.map((one) => stepName(one, 'en'))).toEqual(['2 weeks', '1 month', '2 months', '3 months', '6 months', '1 year', '2 years', '3 years', '5 years']); expect(stepName({ days: 14 }, 'vi')).toBe('2 tuần'); expect(stepName({ days: 10 }, 'en')).toBe('10 days'); expect(stepName({ months: 18 }, 'en')).toBe('18 months')
  })
  it('promises nothing until an owner has said what is given', () => { expect(USUAL.every((one) => !one.gives)).toBe(true); expect(ideasFor({ months: 12 }, 'en')).toHaveLength(3) })
  it('is in order however it was written, and every usual step has a look of its own', () => {
    expect(roadOf(house({}, 'boss', [{ id: 'b', months: 12 }, { id: 'a', days: 14 }, { id: 'none' }])).map((one) => one.id)).toEqual(['a', 'b']); expect(new Set(USUAL.map((one) => treeOf(one))).size).toBe(USUAL.length)
  })
  it('is walked by whoever works here and whose first day is known', () => { expect(walkersOf(house()).map((one) => one.person.id)).toEqual(['boss', 'mia', 'ana']) })
  it('knows how far somebody is: every step as far from the next', () => {
    const box = house(), boss = walkerOf(box, box.one('person', 'boss')!), ana = walkerOf(box, box.one('person', 'ana')!); expect(boss.at).toBe(1); expect(boss.ladder.next).toBeFalsy(); expect(ana.at).toBeGreaterThan(0); expect(ana.at).toBeLessThan(1 / USUAL.length); expect(ana.ladder.next?.id).toBe('w2')
  })
  it('knows who comes to a step soon, and whose day it is', () => {
    const box = house(); expect(comingOn(box, 0, 14).map((one) => [one.person.id, one.step.id, one.in])).toEqual([['mia', 'y1', 0], ['ana', 'w2', 3]]); expect(comingOn(box, 0, 0).map((one) => one.person.id)).toEqual(['mia']); expect(comingOn(box, 14, 0, NOW + 5 * DAY).map((one) => one.in)).toEqual([-5, -2])
  })
})

describe('the drawing of it', () => {
  it('puts every step on it, and nobody walks backwards', () => {
    for (const wide of [340, 600, 800, 1180]) {
      const way = wayFor(9, wide); expect(way.steps).toHaveLength(9); expect(way.down).toBe(wide === 340); expect(way.d.startsWith('M')).toBe(true)
      for (const one of way.steps) { expect(one.x).toBeGreaterThan(20); expect(one.x).toBeLessThan(wide - 20); expect(one.y).toBeLessThan(way.high) }
      const parts = Array.from({ length: 10 }, (_, done) => [0, .5, .99].map((share) => way.along(done, share))).flat(); for (let n = 1; n < parts.length; n += 1) expect(parts[n]!).toBeGreaterThanOrEqual(parts[n - 1]!); expect(Math.min(...parts)).toBeGreaterThanOrEqual(0); expect(Math.max(...parts)).toBeLessThanOrEqual(1)
    }
  })
  it('never lays a face on the picture of a step, on a desk or a phone', () => {
    for (const [wide, away] of [[340, 44], [1180, 60]] as const) { const way = wayFor(9, wide); for (let done = 1; done < 9; done += 1) for (const share of [0, .5, 1]) { const spot = way.spot(way.along(done, share)); for (const step of way.steps) expect(Math.hypot(spot.x - step.x, spot.y - step.y)).toBeGreaterThan(away) } }
  })
  it('a road of one step, or none, is no error', () => { expect(wayFor(0, 800).d).toBe(''); expect(wayFor(1, 800).steps).toHaveLength(1) })
  it('whoever stands close together stands as one group', () => { const some = together([{ part: .1, n: 1 }, { part: .11, n: 2 }, { part: .5, n: 3 }], 1000); expect(some.map((one) => one.those.map((who) => who.n))).toEqual([[3], [2, 1]]) })
})

describe('what counts', () => {
  const row = (id: string, who: string[], s = 'todo'): Row => ({ id, table: 'jobs', by: 'boss', at: NOW - 40 * DAY, made: NOW - 40 * DAY, order: 1, ...(s === 'done' ? { done: NOW - 40 * DAY } : {}), values: { n: id, who, s } })
  it('a row remembers when it was finished, and forgets it when it is opened again', () => {
    const box = house({ row: [row('a', ['mia'])] }), set = (s: string) => box.patch('row', 'a', { values: { ...box.one('row', 'a')!.values, s } }); expect(eventsOf(box)).toEqual([])
    set('done'); expect(box.one('row', 'a')!.done).toBe(NOW); expect(eventsOf(box)).toMatchObject([{ who: 'mia', rule: 'finish', at: new Date(NOW).toISOString() }]); vi.setSystemTime(NOW + DAY); box.patch('row', 'a', { values: { ...box.one('row', 'a')!.values, n: 'Another name' } }); expect(box.one('row', 'a')!.done).toBe(NOW)
    set('todo'); expect(box.one('row', 'a')!.done).toBeUndefined(); expect(eventsOf(box)).toEqual([])
  })
  it('leaves out what was finished before it came here: an example, a sheet somebody brought in', () => { const { done, ...old } = row('a', ['mia'], 'done'); expect(done).toBeTruthy(); expect(eventsOf(house({ row: [old] }))).toEqual([]) })
  it('counts for everybody who is on it, once each, and says where every point is from', () => { const box = house({ row: [row('a', ['mia', 'ana'], 'done')], thanks: [card('t', 'mia', ['ana'])] }); expect(eventsOf(box).map((one) => `${one.who} ${one.rule}`).sort()).toEqual(['ana finish', 'ana thanked', 'mia finish', 'mia thanks']); expect(linesFor(box, 'ana').length).toBe(2) })
  it('ten lines to a customer in a row are one answer', () => {
    const turn = (id: string, way: string, n: number) => ({ id, thread: 'th', way, by: way === 'out' ? 'mia' : undefined, at: NOW - DAY + n * 1000, words: id }), box = house({ turn: [turn('1', 'in', 1), turn('2', 'out', 2), turn('3', 'out', 3), turn('4', 'note', 4), turn('5', 'in', 5), turn('6', 'out', 6)] } as unknown as Partial<Held>); expect(eventsOf(box).filter((one) => one.rule === 'answer').map((one) => one.id)).toEqual(['2', '6'])
  })
  it('whoever does not want to be counted is not on the board, nor is an agent or a guest', () => {
    const box = house({ thanks: [card('t', 'mia', ['ana', 'ben'])] }); expect(weekBoard(box).rows.map((one) => one.who).sort()).toEqual(['ana', 'ben', 'boss', 'mia']); box.patch('person', 'mia', { plain: true }); expect(plays(box.one('person', 'mia'))).toBe(false); expect(weekBoard(box).rows.map((one) => one.who)).not.toContain('mia')
  })
  it('says what somebody is thanked for, the most often first', () => { const box = house({ thanks: [card('1', 'mia', ['ana']), card('2', 'ben', ['ana'], NOW, { mark: 'key' }), card('3', 'boss', ['ana'], NOW, { mark: 'key' })] }); expect(thankedFor(box, 'ana')).toEqual([{ mark: 'key', many: 2 }, { mark: 'heart', many: 1 }]) })
})

describe('a thank-you', () => {
  it('tells everybody it is for, never oneself, and stands in the room too', () => {
    const box = house({ room: [{ id: 'all', name: 'General', about: '', kind: 'open', who: [], by: 'boss', at: 0 }] } as unknown as Partial<Held>), one = thank(box, { to: ['ana', 'boss', 'ana', 'nobody'], words: ' You saved Friday ', mark: 'bolt' }, { room: 'all' })
    expect(one).toMatchObject({ by: 'boss', to: ['ana'], words: 'You saved Friday' }); expect(box.all('notice')).toMatchObject([{ to: 'ana', by: 'boss', on: { of: 'thanks', id: one.id }, words: 'thanked you: You saved Friday' }]); expect(box.all('message')).toMatchObject([{ room: 'all', carries: { of: 'thanks', id: one.id } }]); expect(goodIn(box)[0]).toMatchObject({ is: 'thanks', id: one.id })
    box.undo(); expect(box.all('thanks')).toEqual([]); expect(box.all('notice')).toEqual([]); expect(box.all('message')).toEqual([])
  })
  it('others can be glad with it, and take that back', () => { const box = house({ thanks: [card('t', 'mia', ['ana'])] }); beGlad(box, box.one('thanks', 't')!); expect(box.one('thanks', 't')!.glad).toEqual({ boss: true }); beGlad(box, box.one('thanks', 't')!); expect(box.one('thanks', 't')!.glad).toEqual({}) })
  it('the wall has the steps too, but nobody who is still to come', () => { const all = goodIn(house({ person: [PERSON('boss', { access: 'owner' }), PERSON('mia', { since: '2025-10-21' }), PERSON('new', { since: '2026-10-15' }), PERSON('soon', { since: '2026-11-01' })] } as Partial<Held>)); expect(all.map((one) => one.id).sort()).toEqual(['mia y1', 'new new']) })
  it('is part of what happened that day', () => { const box = house({ thanks: [card('t', 'mia', ['ana', 'ben'])] }); expect(happened(box, NOW - DAY, NOW + DAY, 'en').some((one) => one.id === 't' && JSON.stringify(one.says).includes('Ana, Ben'))).toBe(true) })
})

describe('the news', () => {
  it('says nothing about what was before anybody asked, and every new thing once', () => {
    const box = house({ thanks: Array.from({ length: 4 }, (_, n) => card(`t${n}`, 'mia', ['ana'], NOW - n * 1000)) }, 'mia'), first = newsFor(box); expect(first.news).toEqual([]); expect(first.all).toHaveProperty('y1'); box.patch('person', 'mia', { wins: first.all }); expect(newsFor(box)).toEqual({ all: {}, news: [] })
    thank(box, { to: ['ben'], words: 'Thanks', mark: 'star' }); const next = newsFor(box); expect(next.news).toMatchObject([{ is: 'trophy', trophy: { id: 'thanks-2', finish: 'silver' } }]); box.patch('person', 'mia', { wins: { ...first.all, ...next.all } }); expect(newsFor(box).news).toEqual([])
  })
  it('a step is told on its day, and to whoever was away a week later, not months late', () => { const box = house({}, 'ana'); box.patch('person', 'ana', { wins: {} }); expect(newsFor(box, NOW + 2 * DAY).news).toEqual([]); expect(newsFor(box, NOW + 3 * DAY).news).toMatchObject([{ is: 'step', step: { id: 'w2' } }]); expect(newsFor(box, NOW + 9 * DAY).news).toHaveLength(1); expect(newsFor(box, NOW + 60 * DAY).news.map((one) => one.is === 'step' && one.step.id)).toEqual(['m2']) })
  it('whoever does not want to be counted hears of steps, not of trophies', () => { const box = house({ thanks: Array.from({ length: 5 }, (_, n) => card(`t${n}`, 'mia', ['ana'])) }, 'mia'); box.patch('person', 'mia', { plain: true, wins: {} }); expect(newsFor(box).news.every((one) => one.is === 'step')).toBe(true); expect(newsFor(box).news.length).toBeGreaterThan(0) })
  it('what somebody has been told of stays theirs, though the work it was for is gone', () => { const box = house({}, 'mia'); box.patch('person', 'mia', { wins: { kind: '2026-10-01' } }); expect(standingOf(box, 'mia').badges.find((one) => one.id === 'kind')?.at).toBe('2026-10-01') })
})

describe('who may', () => {
  const box = house({ thanks: [card('t', 'mia', ['ana'])] }), one = box.one('thanks', 't')!, write = (who: string, was: Thanks | null, now: Thanks | null) => mayWrite(box, who, { of: 'thanks', was, now }) === true
  it('say thanks: in one’s own name, never to oneself', () => { expect(write('ben', null, card('n', 'ben', ['ana']))).toBe(true); expect(write('ben', null, card('n', 'mia', ['ana']))).toBe(false); expect(write('ben', null, card('n', 'ben', ['ben', 'ana']))).toBe(false) })
  it('change it: only whoever said it, and be glad only for oneself', () => { expect(write('mia', one, { ...one, words: 'Better' })).toBe(true); expect(write('ben', one, { ...one, words: 'Worse' })).toBe(false); expect(write('mia', one, { ...one, to: ['ben'] })).toBe(false); expect(write('ben', one, { ...one, glad: { ben: true } })).toBe(true); expect(write('ben', one, { ...one, glad: { mia: true } })).toBe(false) })
  it('take it down: whoever said it or an owner', () => { expect(write('mia', one, null)).toBe(true); expect(write('boss', one, null)).toBe(true); expect(write('ana', one, null)).toBe(false) })
  it('say a gift is arranged: whoever is above them, not they themselves', () => { const ana = box.one('person', 'ana')!, now = { ...ana, gifts: { w2: NOW } }; expect(mayWrite(box, 'mia', { of: 'person', was: ana, now })).toBe(true); expect(mayWrite(box, 'ana', { of: 'person', was: ana, now })).not.toBe(true); expect(mayWrite(box, 'ana', { of: 'person', was: ana, now: { ...ana, plain: true } })).toBe(true) })
})

describe('a gift that is due', () => {
  const road: Rung[] = [{ id: 'w2', days: 14, gives: 'Lunch' }, { id: 'y1', months: 12 }], mine = (box: Box) => asksOf(box, 'en').filter((one) => one.id.startsWith('step '))
  it('waits for whoever answers for them, until it is arranged, and never for one without a gift', () => {
    const box = house({}, 'mia', road); expect(mine(box)).toMatchObject([{ id: 'step ana w2' }]); expect(mine(house({}, 'ben', road))).toEqual([]); expect(mine(house({}, 'boss', road)).map((one) => one.id)).not.toContain('step mia y1'); box.patch('person', 'ana', { gifts: { w2: NOW } }); expect(mine(box)).toEqual([])
  })
})

describe('an agent', () => {
  const open = () => new Box(memorySource(), { ...sample(), deed: [] }), say = (box: Box, name: string, input: unknown) => speak({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: input } }, box, 'scout') as unknown as { body: { result: { isError?: boolean; content: { text: string }[] } } }
  it('hangs a card on the wall, and its deed says so', () => {
    const box = open(), had = box.all('thanks').length, told = say(box, 'say', { to: ['Marcus Reid'], words: 'You found the wrong price before the customer did.', thanks: 'key' }).body.result, one = box.all('thanks').find((card) => card.by === 'scout'); expect(told.isError, told.content[0]!.text).toBeFalsy(); expect(box.all('thanks')).toHaveLength(had + 1); expect(told.content[0]!.text).toContain(`thanks/${one!.id}`); expect(one).toMatchObject({ mark: 'key', by: 'scout' }); expect(box.all('deed').some((deed) => JSON.stringify(deed).includes('thanks'))).toBe(true)
  })
  it('cannot thank itself, a room or with a mark there is not', () => { const box = open(); for (const input of [{ to: ['Scout'], words: 'Me', thanks: 'key' }, { to: ['#general'], words: 'All', thanks: 'key' }, { to: ['Marcus Reid'], words: 'You', thanks: 'cake' }]) expect(say(box, 'say', input).body.result.isError).toBe(true) })
  it('sees on its first page who comes to a step soon', () => { const text = say(open(), 'look', {}).body.result.content[0]!.text; expect(text).toContain('## Time here'); expect(LIST.find((one) => one.name === 'say')!.inputSchema.properties).toHaveProperty('thanks') })
  it('and every mark it may use is one the wall can draw', () => { expect(MARKS).toHaveLength(8) })
})
it('hangs a goal the made-up shop reached, and its invoices add up to what the card says', async () => {
  for (const now of [Date.parse('2026-12-30T12:00Z'), Date.parse('2027-03-12T17:30Z')]) {
    const held = await shop({ now }), box = new Box(memorySource(), held as never), hung = goodIn(box, now).flatMap((one) => (one.is === 'goal' ? [one] : []))
    expect(hung).toHaveLength(1)
    const { goal, at } = hung[0]!, day = new Date(at).toISOString().slice(0, 10), paid = held.bill!.filter((one) => one.way === 'in' && one.state === 'paid' && one.paid && one.paid >= goal.from && one.paid <= day)
    expect(at).toBeLessThan(now); expect(goal.won!.value).toBeGreaterThanOrEqual(goal.to)
    expect(goal.won!.value * 100).toBeCloseTo(paid.reduce((sum, one) => sum + billSum(one).all, 0), 0)
  }
})
