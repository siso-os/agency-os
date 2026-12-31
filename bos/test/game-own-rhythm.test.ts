// A rhythm of one's own: learned from one's own weeks, never above three, no day off held against anyone, a short week let pass once a
// month, and nothing that was kept taken back when the target moves.
import { describe, expect, it } from 'vitest'
import { learnedGoal, ownRhythm } from '../src/game/own-rhythm.ts'
import { addDays } from '../src/game/days.ts'

// 2026-11-02 is a Monday.
const MON = '2026-11-02', week = (n: number, ...days: number[]) => days.map((day) => addDays(MON, n * 7 + day - 1))
describe('what a week asks', () => {
  it('begins at two for whoever is new', () => { expect(ownRhythm([], '2026-11-04')).toMatchObject({ run: 0, best: 0, from: 'start', now: { goal: 2, state: 'open' }, fresh: false }) })
  it('takes the middle of the last eight finished weeks, one at least and three at most', () => {
    expect(learnedGoal([5, 5, 5])).toEqual({ goal: 3, learned: true }); expect(learnedGoal([1, 1, 4])).toEqual({ goal: 1, learned: true }); expect(learnedGoal([2, 3])).toEqual({ goal: 2, learned: true })
    expect(learnedGoal([5, 5, 5, 5, 1, 1, 1, 1, 1, 1, 1, 1]).goal).toBe(1); expect(learnedGoal([0, 0, 3]).goal).toBe(3); expect(learnedGoal([4])).toEqual({ goal: 2, learned: false }); expect(learnedGoal([0, 0])).toEqual({ goal: 2, learned: false })
  })
  it('is what the house says where it said so', () => { expect(ownRhythm([...week(0, 1, 2, 3), ...week(1, 1, 2, 3)], addDays(MON, 15), { set: 4 })).toMatchObject({ from: 'set', now: { goal: 4 }, run: 0 }) })
})
describe('keeping it', () => {
  it('counts weeks in a row, and a week that is still running ends nothing', () => { const is = ownRhythm([...week(0, 1, 2), ...week(1, 2, 4), ...week(2, 1)], addDays(MON, 15)); expect(is).toMatchObject({ run: 2, best: 2, from: 'learned', now: { state: 'open', days: [addDays(MON, 14)], goal: 2 } }) })
  it('does not hold a day off against anyone: fewer days ask for less, and a week away asks for nothing', () => {
    const some = [...week(0, 1, 2, 3), ...week(1, 1, 2, 3), ...week(3, 1, 2, 3)], holiday = week(2, 1, 2, 3, 4, 5)
    expect(ownRhythm(some, addDays(MON, 25), { away: holiday })).toMatchObject({ run: 3, grace: true, weeks: [{}, {}, { state: 'away', goal: 0 }, { state: 'kept' }] })
    expect(ownRhythm([...week(0, 1, 2, 3), ...week(1, 1, 2, 3), ...week(2, 5)], addDays(MON, 20), { away: week(2, 1, 2, 3, 4) }).now).toMatchObject({ goal: 1, state: 'kept' })
  })
  it('lets one short week in a month pass, and begins anew at the second', () => {
    const is = ownRhythm([...week(0, 1, 2), ...week(1, 1), ...week(2, 1, 2)], addDays(MON, 18)); expect(is).toMatchObject({ run: 2, grace: false }); expect(is.weeks[1]!.state).toBe('grace')
    const two = ownRhythm([...week(0, 1, 2), ...week(1, 1), ...week(2)], addDays(MON, 22)); expect(two).toMatchObject({ run: 0, best: 1, fresh: true })
    // The next month has its own.
    expect(ownRhythm([...week(0, 1, 2), ...week(1, 1), ...week(2, 1, 2), ...week(3, 1, 2), ...week(4)], addDays(MON, 36)).weeks[4]!.state).toBe('grace')
  })
  it('keeps what was kept when the target moves up later', () => {
    const is = ownRhythm([...week(0, 1, 2), ...week(1, 1, 2), ...week(2, 1, 2, 3, 4, 5), ...week(3, 1, 2, 3, 4, 5), ...week(4, 1, 2, 3, 4, 5)], addDays(MON, 36))
    expect(is.now.goal).toBe(3); expect(is.weeks.slice(0, 5).map((one) => one.state)).toEqual(['kept', 'kept', 'kept', 'kept', 'kept']); expect(is.run).toBe(5)
  })
  it('reads nothing from days that have not come, and counts a day once', () => { expect(ownRhythm([MON, MON, addDays(MON, 3)], MON).now.days).toEqual([MON]) })
})
