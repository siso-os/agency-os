// The game's engine (bos/src/game/engine.ts): what may never go wrong. Nothing dropped in silence, the same book however
// the events arrive, caps that hold, a rhythm that forgives, badges that stay, a board that is fair.
import { describe, expect, it } from 'vitest'
import { addDays, addMonths, badgesOf, board, dayIn, dayGap, ladderOf, ledger, levelAt, levelStart, linesOf, questsOf, race, rhythm, standing, pointsOf, weekStart, type WorkEvent } from '../src/game/engine.ts'
import { starterPlan } from '../src/game/presets.ts'
import { worked } from './fair.ts'

const plan = starterPlan({ zone: 'Asia/Ho_Chi_Minh', quests: [] })
const ev = (id: string, who: string, day: string, rule = 'finish', more: Partial<WorkEvent> = {}): WorkEvent => ({ id, who, at: `${day}T05:00:00Z`, rule, ...more })
let seed = 42
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const shuffled = <T,>(list: T[]) => list.map((x) => [rnd(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])
const many = (count: number) => Array.from({ length: count }, (_, i) => ev(`e${i}`, ['ann', 'bo', 'cy', 'di'][Math.floor(rnd() * 4)]!, addDays('2026-09-01', Math.floor(rnd() * 110)), ['finish', 'forward', 'decide', 'add', 'thanks', 'nobody-knows'][Math.floor(rnd() * 6)]!))

describe('the book', () => {
  it('every event is a line, and a line that gave less than asked says why', () => {
    const events = [...many(2000), ev('e1', 'ann', '2026-09-02'), ev('back', 'ann', '2026-12-01', 'finish', { undoes: 'e2' })]
    const lines = ledger(events, plan)
    expect(lines).toHaveLength(events.length)
    for (const l of lines) if (l.given < l.asked || l.rule === 'nobody-knows') expect(l.why, l.id).toBeTruthy()
    expect(lines.filter((l) => l.why === 'unknown').length).toBeGreaterThan(200)
  })
  it('is the same however the events arrive, and twice as many copies give no more points', () => {
    const events = many(800), a = ledger(events, plan), b = ledger(shuffled([...events, ...events]), plan)
    expect(pointsOf(b)).toBe(pointsOf(a))
    expect(b.filter((l) => l.why !== 'same').map((l) => [l.id, l.given])).toEqual(a.map((l) => [l.id, l.given]))
  })
  it('a day gives a rule no more than its cap, and work beyond it is still written down', () => {
    const lines = ledger(Array.from({ length: 9 }, (_, i) => ev(`a${i}`, 'ann', '2026-12-01', 'add')), plan)
    expect(pointsOf(lines)).toBe(10)
    expect(lines.map((l) => l.given)).toEqual([2, 2, 2, 2, 2, 0, 0, 0, 0])
    expect(lines.slice(5).every((l) => l.why === 'cap')).toBe(true)
  })
  it('taking something back takes its points, once', () => {
    const lines = ledger([ev('a', 'ann', '2026-12-01'), ev('b', 'ann', '2026-12-02', 'finish', { undoes: 'a' })], plan)
    expect(pointsOf(lines)).toBe(0)
    expect(lines.map((l) => l.why)).toEqual(['undone', 'undo'])
  })
  it('a day is a day where the business is', () => {
    expect(dayIn('Asia/Ho_Chi_Minh', '2026-12-22T18:30:00Z')).toBe('2026-12-23')
    expect(dayIn('America/New_York', '2026-12-23T03:00:00Z')).toBe('2026-12-22')
    expect(ledger([{ id: 'x', who: 'ann', at: '2026-12-22T18:30:00Z', rule: 'finish' }], plan)[0]!.day).toBe('2026-12-23')
  })
  it('a finished quest gives its points once, on the event that finished it', () => {
    const withQuest = starterPlan({ zone: 'UTC', quests: [{ id: 'q', name: 'q', rules: ['finish'], need: 3, per: 'week', points: 30 }] })
    const lines = ledger(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'].map((d, i) => ev(`f${i}`, 'ann', d)), withQuest)
    expect(lines.filter((l) => l.quest).map((l) => [l.day, l.given])).toEqual([['2026-12-23', 30]])
    expect(questsOf(lines, withQuest, 'ann', '2026-12-24')[0]).toMatchObject({ have: 3, done: true, ends: '2026-12-27', daysLeft: 3 })
    expect(questsOf(lines, withQuest, 'ann', '2026-12-28')[0]).toMatchObject({ have: 0, done: false })
  })
})

describe('levels', () => {
  it('each one starts where the last ends, and is longer', () => {
    for (let n = 1; n < 30; n++) {
      const at = levelStart(n, plan), next = levelStart(n + 1, plan)
      expect(levelAt(at, plan)).toMatchObject({ level: n, into: 0 })
      expect(levelAt(next - 1, plan).level).toBe(n)
      expect(next - at).toBeGreaterThanOrEqual(at - (n > 1 ? levelStart(n - 1, plan) : 0))
    }
  })
  it('points below zero are level 1 with nothing', () => expect(levelAt(-5, plan)).toMatchObject({ level: 1, points: 0, share: 0 }))
})

describe('the rhythm', () => {
  const week = (monday: string, days: number, who = 'ann') => Array.from({ length: days }, (_, i) => ev(`${monday}${i}${who}`, who, addDays(monday, i)))
  it('a week still running never ends a run', () => {
    const r = rhythm(ledger([...week('2026-12-07', 3), ...week('2026-12-14', 4)], plan), 'ann', plan, '2026-12-21')
    expect(r).toMatchObject({ run: 2, best: 2 }); expect(r.now.state).toBe('open')
  })
  it('four kept weeks earn a pass, and a quiet week spends it before it ends the run', () => {
    const weeks = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23']
    const r = rhythm(ledger([...weeks.flatMap((w) => week(w, 3)), ...week('2026-12-07', 3)], plan), 'ann', plan, '2026-12-14')
    expect(r.weeks.find((w) => w.start === '2026-11-30')!.state).toBe('passed'); expect(r).toMatchObject({ run: 5, passes: 0 })
    const again = rhythm(ledger([...weeks.flatMap((w) => week(w, 3))], plan), 'ann', plan, '2026-12-21')
    expect(again.weeks.slice(-4, -1).map((w) => w.state)).toEqual(['passed', 'quiet', 'quiet']); expect(again).toMatchObject({ run: 0, best: 4 })
  })
  it('days off lower the goal, and a week away counts for nothing either way', () => {
    const away = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']
    const r = rhythm(ledger([...week('2026-12-07', 3), ...week('2026-12-21', 3)], plan), 'ann', plan, '2026-12-23', { away })
    expect(r.weeks.find((w) => w.start === '2026-12-14')).toMatchObject({ goal: 0, state: 'off' }); expect(r.run).toBe(2)
  })
  it('someone who has only just started has no quiet weeks behind them', () => {
    expect(rhythm(ledger(week('2026-12-21', 1), plan), 'ann', plan, '2026-12-22').weeks.map((w) => w.state)).toEqual([...Array(7).fill('off'), 'open'])
  })
})

describe('badges, the board, the ladder, the race', () => {
  it('a badge that was kept is never taken away, and says the day it was earned', () => {
    const lines = ledger(Array.from({ length: 12 }, (_, i) => ev(`t${i}`, 'ann', addDays('2026-11-02', i))), plan)
    expect(badgesOf(lines, plan, 'ann', '2026-12-01').find((b) => b.id === 'ten')!.at).toBe('2026-11-11')
    expect(badgesOf([], plan, 'ann', '2026-12-01', { ten: '2026-11-11' }).find((b) => b.id === 'ten')).toMatchObject({ at: '2026-11-11', have: 0 })
  })
  it('the board adds up to the book, ties share a rank, and nobody is ranked for no points', () => {
    const lines = ledger(many(1500), plan), people = ['ann', 'bo', 'cy', 'di', 'new'], rows = board(lines, people, '2026-11-01', '2026-11-30')
    expect(rows.reduce((n, r) => n + r.points, 0)).toBe(pointsOf(lines.filter((l) => l.day >= '2026-11-01' && l.day <= '2026-11-30')))
    expect(rows.find((r) => r.who === 'new')).toMatchObject({ points: 0, rank: null, move: null })
    const tie = board(ledger([ev('1', 'a', '2026-12-01'), ev('2', 'b', '2026-12-01'), ev('3', 'c', '2026-12-01', 'add')], plan), ['c', 'b', 'a'], '2026-12-01', '2026-12-01')
    expect(tie.map((r) => [r.who, r.rank, r.gap])).toEqual([['b', 1, null], ['a', 1, null], ['c', 3, 8]])
  })
  it('a climb is counted against the window before', () => {
    const lines = ledger([ev('1', 'a', '2026-12-01'), ev('2', 'a', '2026-12-02'), ev('3', 'b', '2026-12-01'), ev('4', 'b', '2026-12-08'), ev('5', 'b', '2026-12-09'), ev('6', 'a', '2026-12-08')], plan)
    expect(board(lines, ['a', 'b'], '2026-12-08', '2026-12-14').map((r) => [r.who, r.move])).toEqual([['b', 1], ['a', -1]])
  })
  it('the ladder knows short months, and what is next', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28'); expect(addMonths('2027-12-31', 2)).toBe('2028-02-29')
    const l = ladderOf(plan.ladder, '2026-09-30', '2026-12-23')
    expect(l.steps.map((s) => s.state)).toEqual(['reached', 'reached', 'reached', 'next', 'ahead', 'ahead', 'ahead', 'ahead'])
    expect(l.next).toMatchObject({ id: 'm3', on: '2026-12-30', daysLeft: 7 }); expect(l.share).toBeCloseTo(23 / 30, 1)
    expect(ladderOf(plan.ladder, '2020-01-01', '2026-12-23')).toMatchObject({ next: null, share: 1 })
  })
  it('the race goes by working days', () => {
    const r = race(40, 100, '2026-12-01', '2026-12-31', '2026-12-16', [1, 2, 3, 4, 5])
    expect(r).toMatchObject({ daysLeft: 12, perDay: 5 }); expect(r.pace).toBeCloseTo(11 / 23); expect(r.landing).toBeCloseTo((40 / 11) * 23)
    expect(race(120, 100, '2026-12-01', '2026-12-31', '2026-12-16', [1, 2, 3, 4, 5]).perDay).toBe(0)
    expect(race(40, 100, '2026-12-01', '2026-12-31', '2027-01-04', [1, 2, 3, 4, 5]).perDay).toBeNull()
  })
  it('one call says everything about one person, quickly', () => {
    const events = many(20000), start = worked(), lines = ledger(events, starterPlan({ zone: 'UTC' })), s = standing(lines, starterPlan({ zone: 'UTC' }), 'ann', '2026-12-23T09:00:00Z')
    expect(s.level.points).toBe(pointsOf(linesOf(lines, 'ann'))); expect(s.badges.some((b) => b.at)).toBe(true)
    expect(worked() - start).toBeLessThan(1500)
    expect(dayGap(weekStart('2026-12-23'), '2026-12-23')).toBe(2)
  })
})
