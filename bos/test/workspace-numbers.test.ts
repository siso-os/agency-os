import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Card, Goal, Held, Question, Row, Shift, Table, Thread, Turn } from '../workspace/src/base/model.ts'
import { seenBy } from '../workspace/src/base/seen.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { fully, gap, inStretch, lastDay, mondayIn, moveStretch, stretchesTo } from '../workspace/src/numbers/days.ts'
import { answerTo, because, begun, behind, gone, minutesByDay, moveOf } from '../workspace/src/numbers/facts.ts'
import { fits, readyFor } from '../workspace/src/numbers/fit.ts'
import { roundUp, standingOf, toWin, whoseWork, win } from '../workspace/src/numbers/goals.ts'
import { titleOf } from '../workspace/src/numbers/names.ts'
import { between, nearest, pack, type Piece } from '../workspace/src/numbers/pack.ts'
import { cardSays, questionOf } from '../workspace/src/numbers/say.ts'
import { fillBoard, firstBoard } from '../workspace/src/numbers/start.ts'
import { bare } from '../workspace/src/bare.ts'
import { sample } from '../workspace/src/sample.ts'
import { carriedIn } from '../workspace/src/talk/stands.ts'

const NOON = Date.UTC(2026, 11, 23, 12)
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOON, toFake: ['Date'] }); return () => { vi.useRealTimers() } })
const open = (part: Held = {}, house = {}) => { const held = { ...bare({ zone: 'UTC', ...house }), ...part }; return new Box(memorySource(), held) }
let n = 0
const bill = (way: Bill['way'], price: number, paid?: string, part: Partial<Bill> = {}): Bill => ({ id: `b${n += 1}`, way, number: `N${n}`, who: 'Aldgate', lines: [{ id: 'l', words: 'Work', count: 1, price }], tax: '0', currency: 'USD', sent: '2026-10-01', due: '2026-10-15', state: paid ? 'paid' : 'sent', ...(paid ? { paid } : {}), by: 'me', at: 0, ...part })
const ask = (box: Box, question: Question, now = NOON) => answerTo(box, question, now)!
const goal = (part: Partial<Goal>): Goal => ({ id: `g${n += 1}`, name: 'Goal', ask: { of: 'money', figure: 'in' }, from: '2026-12-01', until: '2026-12-31', start: 0, to: 100, who: 'me', by: 'me', at: 0, ...part })

describe('money', () => {
  it('adds whole cents, so a hundred dimes are ten and not nearly ten', () => {
    const box = open({ bill: Array.from({ length: 101 }, () => bill('in', 10, '2026-12-02')) })
    expect(ask(box, { of: 'money', figure: 'in' }).all).toBe(10.1)
  })
  it('says what is left, and both ways side by side', () => {
    const box = open({ bill: [bill('in', 100_05, '2026-12-02'), bill('in', 50_00, '2026-11-30'), bill('out', 30_06, '2026-12-22'), bill('in', 999_99), bill('in', 7_00, '2026-12-03', { state: 'void' })] })
    expect(ask(box, { of: 'money', figure: 'left', step: 'month', many: 2 }).dots.map((one) => one.value)).toEqual([50, 69.99])
    const both = ask(box, { of: 'money', figure: 'both', step: 'month', many: 2 }); expect(both.lines.map((one) => [one.key, ...one.dots.map((dot) => dot.value)])).toEqual([['in', 50, 100.05], ['out', 0, 30.06]])
  })
  it('counts only the money of the house and says how many it left out', () => {
    const answer = ask(open({ bill: [bill('in', 1_00, '2026-12-02'), bill('in', 500_00, '2026-12-02', { currency: 'EUR' })] }), { of: 'money', figure: 'in' }); expect([answer.all, answer.others]).toEqual([1, 1])
  })
  it('knows how much was late at the end of each week, paid since or not', () => {
    const box = open({ bill: [bill('in', 10_00, '2026-12-16', { due: '2026-12-08' }), bill('in', 5_00, undefined, { due: '2026-12-20' })] })
    expect(ask(box, { of: 'money', figure: 'late', step: 'week', many: 4 }).dots.map((one) => one.value)).toEqual([0, 10, 0, 5]); expect(ask(box, { of: 'money', figure: 'late', step: 'week', many: 4 }).all).toBe(5)
  })
  it('has no cents where a money has none', () => { expect(ask(open({ bill: [bill('in', 250_000, '2026-12-02', { currency: 'VND' })] }, { currency: 'VND' }), { of: 'money', figure: 'in' }).all).toBe(250_000) })
})

describe('days, weeks and months', () => {
  it('begins a week on Monday and a month on the first, over a year’s end', () => {
    expect(mondayIn('2026-12-27')).toBe('2026-12-21'); expect(inStretch('2027-01-01', 'week')).toBe('2026-12-28'); expect(moveStretch('2026-12', 'month', 2)).toBe('2027-02'); expect(lastDay('2028-02', 'month')).toBe('2028-02-29'); expect(stretchesTo('2026-11', '2027-02', 'month')).toBe(3); expect(gap('2026-03-28', '2026-03-30')).toBe(2)
    expect(fully('2026-12-21', 'week')).toMatch(/21.*27 Dec/)
  })
  it('puts a moment on the day it is in the zone of the house', () => {
    const thread: Thread = { id: 't', who: { name: 'Ann' }, wire: 'web', state: 'open', at: NOON, made: Date.UTC(2026, 11, 22, 20) } as Thread, new_: Question = { of: 'customers', figure: 'new', step: 'day', many: 2 }
    expect(ask(open({ thread: [thread] }), new_).dots.map((one) => one.value)).toEqual([1, 0]); expect(ask(open({ thread: [thread] }, { zone: 'Asia/Ho_Chi_Minh' }), new_).dots.map((one) => one.value)).toEqual([0, 1])
  })
  it('gives a night its two days, and the night the clocks change its true hours', () => {
    const night = (from: number, until: number, rest?: number): Shift => ({ id: 's', who: 'me', start: from, end: until, rest })
    expect(minutesByDay(night(Date.UTC(2026, 11, 22, 22), Date.UTC(2026, 11, 23, 6), 30), 'UTC', NOON)).toEqual([{ day: '2026-12-22', minutes: 90 }, { day: '2026-12-23', minutes: 360 }])
    // London, 22:00 to 06:00: one hour less in March, one more in October.
    expect(minutesByDay(night(Date.UTC(2026, 2, 28, 22), Date.UTC(2026, 2, 29, 5)), 'Europe/London', NOON).map((one) => one.minutes)).toEqual([120, 300])
    expect(minutesByDay(night(Date.UTC(2026, 9, 24, 21), Date.UTC(2026, 9, 25, 6)), 'Europe/London', NOON).map((one) => one.minutes)).toEqual([120, 420])
  })
  it('compares this month with the same days of the last one, not with all of it', () => {
    const box = open({ bill: [bill('in', 80_00, '2026-12-10'), bill('in', 50_00, '2026-11-23'), bill('in', 900_00, '2026-11-24', { who: 'Late' }), bill('in', 40_00, '2025-12-09')] }), question: Question = { of: 'money', figure: 'in', step: 'month' }
    const move = moveOf(box, question, NOON)!; expect([move.now, move.was, move.whole]).toEqual([80, 50, 950]); expect(because(box, question, move, NOON).map((one) => [one.label, one.by])).toEqual([['Aldgate', 30]]); expect(moveOf(box, question, NOON, true)!.was).toBe(40)
  })
  it('by the day, it is seven days against the seven before', () => {
    const box = open({ bill: [bill('in', 1_00, '2026-12-17'), bill('in', 2_00, '2026-12-23'), bill('in', 4_00, '2026-12-16'), bill('in', 8_00, '2026-12-09')] }), move = moveOf(box, { of: 'money', figure: 'in', step: 'day' }, NOON)!; expect([move.now, move.was]).toEqual([3, 4])
  })
})

const table: Table = { id: 'jobs', name: 'Jobs', one: 'Job', icon: '', order: 1, by: 'me', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'state', name: 'State', type: 'choice', options: [{ id: 'a', label: 'Open', tone: 'info' }, { id: 'b', label: 'Done', tone: 'ok' }] }, { id: 'tags', name: 'Tags', type: 'choices', options: [{ id: 'x', label: 'X', tone: 'info' }, { id: 'y', label: 'Y', tone: 'ok' }] }, { id: 'worth', name: 'Worth', type: 'number' }, { id: 'due', name: 'Due', type: 'date' }] }
const row = (values: Row['values']): Row => ({ id: `r${n += 1}`, table: 'jobs', order: n, values, by: 'me', made: NOON, at: NOON } as Row)
describe('a table', () => {
  it('counts a row once in all, though it stands in two parts', () => {
    const answer = ask(open({ table: [table], row: [row({ tags: ['x', 'y'] }), row({ tags: ['x'] })] }), { of: 'table', table: 'jobs', by: 'tags' }); expect(answer.all).toBe(2); expect(answer.dots.map((one) => [one.label, one.value])).toEqual([['X', 2], ['Y', 1]]); expect(fits(answer)).not.toContain('ring')
  })
  it('leaves what was not written out of an average, and keeps a nought', () => {
    const box = open({ table: [table], row: [row({ worth: 0 }), row({ worth: 5 }), row({})] }), average: Question = { of: 'table', table: 'jobs', figure: 'worth', average: true }
    expect(ask(box, average).all).toBe(2.5); expect(ask(open({ table: [table], row: [] }), average).all).toBeNull()
  })
  it('reaches ahead for days still to come', () => {
    const answer = ask(open({ table: [table], row: [row({ due: '2027-02-03' }), row({ due: '2026-12-01' }), row({})] }), { of: 'table', table: 'jobs', date: 'due', step: 'month' }); expect(answer.dots.at(-1)!.key).toBe('2027-02'); expect(answer.all).toBe(2)
  })
  it('says nothing once what it asked about is gone, and hands back what stands behind a part', () => {
    const box = open({ table: [table], row: [row({ state: 'a' }), row({ state: 'b' }), row({ state: 'a' })] }), answer = ask(box, { of: 'table', table: 'jobs', by: 'state' }); expect(behind(answer, 'a').facts).toHaveLength(2)
    expect(gone(box, { of: 'table', table: 'jobs', by: 'nope' })).toBe(true); expect(answerTo(box, { of: 'table', table: 'away' }, NOON)).toBeNull()
  })
  it('is worked out anew when a row changes, and not before', () => {
    const box = open({ table: [table], row: [row({ worth: 1 })] }), question: Question = { of: 'table', table: 'jobs', figure: 'worth' }, first = ask(box, question); expect(ask(box, question)).toBe(first)
    box.patch('row', box.all('row')[0]!.id, { values: { worth: 3 } }); expect(ask(box, question).all).toBe(3)
  })
})
it('measures a wait from the first thing said to the first answer', () => {
  const thread = { id: 't', who: { name: 'Ann' }, wire: 'web', state: 'done', at: NOON, made: NOON - 9e6 } as Thread, turn = (id: string, way: Turn['way'], minutes: number) => ({ id, thread: 't', way, words: id, at: NOON + minutes * 60_000, by: 'me' }) as Turn
  const answer = ask(open({ thread: [thread], turn: [turn('a', 'in', -60), turn('b', 'in', -50), turn('c', 'note', -45), turn('d', 'out', -40), turn('e', 'out', -39), turn('f', 'in', -20), turn('g', 'out', -10)] }), { of: 'customers', figure: 'wait' }); expect([answer.all, answer.facts.length]).toEqual([15, 2])
})

import { shrink } from './shrink.ts'

describe('packing', () => {
  const dice = (seed: number) => { let at = seed; return () => { at = (at * 16807) % 2147483647; return at / 2147483647 } }
  it('leaves no hole and covers nothing twice, whatever the cards and the width', () => {
    const packFails = (cards: readonly Piece[], cols: number): boolean => {
      const { places, rows } = pack([...cards], cols), taken = new Set<string>()
      for (const one of places.values()) for (let x = one.x; x < one.x + one.w; x += 1) for (let y = one.y; y < one.y + one.h; y += 1) { if (taken.has(`${x} ${y}`)) return true; taken.add(`${x} ${y}`) }
      return taken.size !== rows * cols || places.size !== cards.length
    }
    for (let seed = 1; seed < 160; seed += 1) for (const cols of [12, 6, 1]) {
      const roll = dice(seed), cards: Piece[] = Array.from({ length: 1 + Math.floor(roll() * 14) }, (_, id) => ({ id: String(id), wide: 3 + Math.floor(roll() * 10), tall: roll() > .6 }))
      if (packFails(cards, cols)) {
        const minimal = shrink(cards, (sub) => packFails(sub, cols))
        throw new Error(`packing failed for seed ${seed} cols ${cols}; shrunk ${minimal.from} -> ${minimal.ops.length} (${minimal.tries} tries): ${JSON.stringify(minimal.ops)}`)
      }
    }
  })
  it('takes from the card with the most room, and lets the hand decide its own', () => {
    const cards = [{ id: 'a', wide: 6 }, { id: 'b', wide: 4 }, { id: 'c', wide: 4 }], w = (held?: { id: string; w: number }) => ['a', 'b', 'c'].map((id) => pack(cards, 12, held).places.get(id)!.w); expect(w()).toEqual([4, 4, 4]); expect(w({ id: 'b', w: 5 })).toEqual([4, 5, 3])
  })
  it('stands the same again from what it kept', () => { const cards: Piece[] = [{ id: 'a', wide: 7, tall: true }, { id: 'b', wide: 3 }, { id: 'c', wide: 4 }, { id: 'd', wide: 9 }], first = pack(cards, 12), kept = cards.map((one) => ({ ...one, wide: first.places.get(one.id)!.w })); expect(pack(kept, 12).places).toEqual(first.places) })
  it('puts a lifted card where it is nearest, and an order between two', () => {
    const cards = ['a', 'b', 'c', 'd'].map((id) => ({ id, wide: 3 })); expect(nearest(cards, 'a', 12, { x: 10.4, y: .5 }, 0, { x: 100, y: 200 })).toBe(3); expect(nearest(cards, 'a', 12, { x: 1.6, y: .5 }, 0, { x: 100, y: 200 })).toBe(0)
    expect(between([{ order: 1 }, { order: 2 }], 1)).toBe(1.5); expect(between([], 0)).toBe(0)
  })
})

describe('goals', () => {
  it('says where it stands, where it should, and where it ends up', () => {
    const box = open({ bill: [bill('in', 44_00, '2026-12-05')] }), is = standingOf(box, goal({}), NOON)!; expect(is.value).toBe(44); expect(is.should).toBeCloseTo(100 * 22 / 31); expect(is.landing).toBeCloseTo(62); expect(is.will).toBe('no'); expect(standingOf(box, goal({ to: 60 }), NOON)!.will).toBe('yes')
  })
  it('counts its own days only, and tells when they have passed', () => { const box = open({ bill: [bill('in', 500_00, '2026-11-30'), bill('in', 1_00, '2026-12-01')] }); expect(standingOf(box, goal({ until: '2026-12-20' }), NOON)).toMatchObject({ value: 1, will: 'over' }) })
  it('counts weeks in a row, and the one that runs only once it is reached', () => {
    const weekly = goal({ every: 'week', until: undefined, to: 10 }), paid = (...days: string[]) => open({ bill: days.map((day) => bill('in', 10_00, day)) })
    expect(standingOf(paid('2026-12-18', '2026-12-08', '2026-11-24'), weekly, NOON)!.streak).toBe(2); expect(standingOf(paid('2026-12-22', '2026-12-18', '2026-12-08'), weekly, NOON)!.streak).toBe(3); expect(standingOf(paid('2026-12-08'), weekly, NOON)!.streak).toBe(0)
  })
  it('is written down once, with everybody’s name and nobody first', () => {
    const zed = { ...bare().person![0]!, id: 'zed', name: 'Abe', access: 'member' as const }, box = open({ person: [...bare().person!, zed], bill: [bill('in', 90_00, '2026-12-05'), bill('in', 20_00, '2026-12-06', { by: 'zed' })], goal: [goal({ id: 'g' })] }), [won] = toWin(box, NOON)
    win(box, won!.goal, won!.standing, NOON); expect(box.one('goal', 'g')!.won).toEqual({ at: NOON, value: 110, who: ['zed', 'me'] }); expect(toWin(box, NOON)).toEqual([]); expect(whoseWork(box, won!.standing.facts)).toEqual(['zed', 'me'])
  })
  it('never says ninety before it is ninety', () => {
    const list = { id: 'l', name: 'Close', steps: [], who: [], by: 'me', at: 0, icon: '', order: 1, repeat: { every: 'day' }, start: '2026-12-12' } as never, round = (day: number, done: boolean) => ({ id: `l.2026-12-${day}`, list: 'l', day: `2026-12-${day}`, steps: [], answers: {}, ...(done ? { done: NOON } : {}) }) as never
    const { all, unit } = ask(open({ list: [list], round: Array.from({ length: 10 }, (_, n) => round(12 + n, n > 0)) }), { of: 'checks', figure: 'share', table: 'l' }); expect(all).toBeLessThanOrEqual(90); expect(unit.whole(89.6)).toBe('89%'); expect(unit.whole(90)).toBe('90%'); expect(unit.say(89.6)).toBe('89.6%')
  })
  it('begins where the business began, and keeps an empty stretch that lies between', () => {
    const answer = ask(open({ bill: [bill('in', 1_00, '2026-12-20')] }), { of: 'money', figure: 'in', step: 'day', many: 30 }); expect([answer.dots.length, answer.quiet]).toEqual([30, 23]); expect(begun(answer).dots.map((one) => one.value)).toEqual([0, 0, 0, 1, 0, 0, 0])
    expect(ask(open({ bill: [bill('in', 1_00, '2026-10-20'), bill('in', 1_00, '2026-12-22')] }), { of: 'money', figure: 'in', step: 'day', many: 30 }).quiet).toBe(0)
  })
  it('offers a round figure past the last one', () => { expect(roundUp(16_320)).toBe(20_000); expect(roundUp(0)).toBe(10) })
})

describe('who sees what', () => {
  const card = (question: Question, by = 'ines'): Card => ({ id: 'c', panel: 'first', order: 1, ask: question, wide: 3, by, at: 0 }), held = sample({ zone: 'UTC' }), one = (of: string, id?: string | null) => (held as Record<string, { id: string }[]>)[of]?.find((each) => each.id === id) as never
  it('shows a card of money to owners and to whoever made it, and to nobody else', () => {
    for (const [who, sees] of [['ines', true], ['hana', false], ['tom', false]] as const) expect(seenBy(one, who, 'card', card({ of: 'money', figure: 'in' }))).toBe(sees)
    expect(seenBy(one, 'tom', 'card', card({ of: 'money', figure: 'in' }, 'tom'))).toBe(true); expect(seenBy(one, 'hana', 'card', card({ of: 'hours' }))).toBe(true); expect(seenBy(one, 'hana', 'goal', goal({ by: 'ines' }))).toBe(false)
  })
  it('gives an agent without money no word of it', () => {
    const box = new Box(memorySource(), { ...held, deed: [] }); box.patch('person', 'scout', { may: { money: 'never' } }); const look = act(box, 'scout', 'look', {}).text; expect(look).not.toContain('Paid before spring'); expect(look).toContain('Every list, every day'); expect(act(box, 'scout', 'open', { what: 'card/first-0' }).wrong).toBeTruthy()
  })
})

describe('agents', () => {
  const box = () => new Box(memorySource(), { ...sample({ zone: 'UTC' }), deed: [] })
  it('make a card by names and hear its figures at once', () => {
    const here = box(), told = act(here, 'scout', 'chart', { about: 'Companies', figure: 'Worth a year', by: 'Stage', name: 'Where the worth is', board: 'Sales' }); expect(told.text).toContain('Customer: $118,200'); expect(here.all('card').find((one) => one.name === 'Where the worth is')?.ask).toEqual({ of: 'table', table: 'companies', figure: 'worth', by: 'stage' }); expect(here.all('panel').some((one) => one.name === 'Sales')).toBe(true)
  })
  it('hear what would have been right', () => {
    const here = box(); expect(act(here, 'scout', 'chart', { about: 'money', figure: 'profit' }).text).toContain('in, out, left'); expect(act(here, 'scout', 'chart', { about: 'Tasks', by: 'State', as: 'line' }).text).toContain('These do: '); expect(() => questionOf(here, {}, () => [])).toThrow('Say what it is about')
  })
  it('set and change a goal', () => {
    const here = box(), told = act(here, 'scout', 'chart', { about: 'checklists', figure: 'share', goal: { to: 95, every: 'week', who: 'Marcus' } }), many = here.all('goal').length, yes = (one: typeof told) => { expect(one.text).toContain('waits for somebody to say yes'); expect(agree(here, here.one('deed', one.deed)!)).toBe('done') }; yes(told)
    expect(here.all('goal')).toHaveLength(many + 1); const { id } = here.all('goal').find((one) => one.to === 95)!; expect(here.one('goal', id)).toMatchObject({ to: 95, every: 'week', who: 'marcus' }); yes(act(here, 'scout', 'chart', { card: `goal/${id}`, goal: { to: 80 } })); expect(here.one('goal', id)!.to).toBe(80)
  })
})
it('has something to show for every kind of thing in the sample, and each drawing fits its answer', () => {
  const box = new Box(memorySource(), sample({ zone: 'UTC' })); for (const of of ['money', 'hours', 'customers', 'checks', 'agents'] as const) expect(readyFor(box, of).length, of).toBeGreaterThan(2)
  for (const one of box.all('table')) for (const idea of readyFor(box, 'table', one.id)) expect(fits(answerTo(box, idea.ask)!)).toContain(idea.as)
  for (const one of box.all('card')) { expect(answerTo(box, one.ask), one.id).not.toBeNull(); expect(cardSays(box, one)).toMatch(/^# \S/); expect(titleOf(box, one, 'vi')).toBeTruthy() }
})
it('makes the first board once, the same for two who open it together', () => { const held = { ...sample({ zone: 'UTC' }), panel: [], card: [], goal: [] }, make = () => { const box = new Box(memorySource(), held); firstBoard(box, 'Overview'); firstBoard(box, 'Overview'); return box.all('card').map((one) => one.id) }; expect(make()).toEqual(make()); expect(make().length).toBeGreaterThan(7) })
it('knows the link of a card in a message', () => { expect(carriedIn('see https://x.test/#/numbers/card/first-0.')).toEqual({ of: 'card', id: 'first-0' }); expect(carriedIn('#/numbers/goals')).toBeUndefined() })
it('fills an empty board in one step, and one step back empties it', () => {
  const box = new Box(memorySource(), { ...sample({ zone: 'UTC' }), panel: [{ id: 'mine', name: 'Mine', order: 9, by: 'ines', at: 0 }], card: [], goal: [] }); fillBoard(box, 'mine'); expect(box.all('card').length).toBeGreaterThan(7); expect(box.all('card').every((one) => one.panel === 'mine')).toBe(true); box.undo(); expect(box.all('card')).toHaveLength(0)
})
