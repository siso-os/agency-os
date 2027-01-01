// origin: siso build. The hours every team of the made-up agency keeps, and who was in: they stand here once, and every part of the sample that says somebody did a
// thing asks here. Apart from the rota (rota.ts), because the first page asks this and needs none of the three weeks that are drawn from it.
import { addDays, weekStart } from '@siso-blocks/bos'
import type { Leave } from '../../base/model.ts'
import { dayKey } from '../../fields/api.ts'
import type { Agency } from './open.ts'

const MINUTE = 60_000, WEEK = [1, 2, 3, 4, 5]
type Usual = [who: string, from: number, until: number, days: number[]]
export type Team = 'desk' | 'shows' | 'outreach' | 'content' | 'house'
/** The hours every team keeps, week after week. 1 is Monday; past 24 is the next morning. The desk stands round the clock: ten hours between two shifts, five days a week. */
export const USUAL: Record<Team, Usual[]> = {
  desk: [['mina', 6, 14, WEEK], ['rosa', 8, 16, WEEK], ['grace', 10, 18, WEEK], ['petra', 16, 24, [1, 2, 4]], ['petra', 6, 14, [6, 7]], ['lucas', 16, 24, [3, 4, 5, 6, 7]], ['tariq', 22, 30, [1, 4, 5, 6, 7]], ['sami', 22, 30, [1, 2, 3, 6, 7]]],
  shows: [['kofi', 9, 17, WEEK], ['elsa', 10, 18, [2, 3, 4, 5, 6]], ['mateo', 13, 21, WEEK], ['june', 16, 24, [1, 3, 5, 6, 7]]],
  outreach: [['dara', 8.5, 16.5, WEEK], ['viktor', 9, 17, [1, 2, 3, 4]], ['amina', 10, 18, [1, 2, 4, 5, 6]], ['nils', 12, 20, [2, 3, 4, 5, 6]]],
  content: [['hugo', 9, 17, WEEK], ['clara', 9.5, 17.5, WEEK], ['leila', 13, 21, [2, 3, 4, 5, 6]]],
  house: [['yara', 9, 17, WEEK], ['oscar', 9, 17.5, WEEK], ['bruno', 10, 18, WEEK]],
}
const LINES = Object.values(USUAL).flat()

export interface Hours { from: number; until: number }
export interface Staff {
  /** When somebody works on the day that begins there or holds that moment: nothing on a day off, before they came or while they are away. A night runs into the next morning. */ on(who: string, day: number): Hours | undefined
  /** Whether they are at work then. The owner keeps no hours: she is in unless she is away. */ isIn(who: string, at: number): boolean
  /** Who is at the desk then. */ desk(at: number): string[]
  /** That moment when they were in, else the last one before it. */ lately(who: string, at: number): number
  /** The last day, so many days from today or longer ago, on which all of them worked: a number to count with. */ together(who: string[], days: number): number
  /** Who is away with a yes. */ leave: Leave[]
}
/** Who is there when, the same for the rota, the shift desk, the quests, the coach and the calendar. Nothing in it turns on what else was laid. */
export function staffOf({ people, now }: Pick<Agency, 'people' | 'now'>): Staff {
  const midnight = (at: number, days = 0) => { const day = new Date(at); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() + days); return day.getTime() }, hour = (day: number, hours: number) => { const at = new Date(day); at.setHours(0, Math.round(hours * 60)); return at.getTime() }
  const off = addDays(weekStart(dayKey(now)), -35), leave: Leave[] = [{ id: 'ag-quest-leave', who: 'iris', from: off, until: addDays(off, 6), kind: 'holiday', state: 'yes', at: hour(midnight(now, -60), 9), by: 'iris' }]
  const there = (who: string, day: string) => (people.find((one) => one.id === who)?.since?.slice(0, 10) ?? '') <= day && !leave.some((one) => one.who === who && one.from <= day && one.until >= day)
  const on = (who: string, day: number): Hours | undefined => {
    const first = midnight(day), week = new Date(first).getDay() || 7, usual = who === 'iris' ? [who, 9, 18, WEEK] as Usual : LINES.find((one) => one[0] === who && one[3].includes(week))
    return usual?.[3].includes(week) && there(who, dayKey(first)) ? { from: hour(first, usual[1]), until: hour(first, usual[2]) } : undefined
  }
  const isIn = (who: string, at: number) => (who === 'iris' ? there(who, dayKey(at)) : [0, -1].some((days) => { const one = on(who, midnight(at, days)); return !!one && one.from <= at && at < one.until }))
  const lately = (who: string, at: number) => { if (isIn(who, at)) return at; for (let back = 0; back < 60; back++) { const one = on(who, midnight(at, -back)); if (one && one.from < at) return Math.min(at, one.until - 20 * MINUTE) } return at }
  return { on, isIn, lately, leave, desk: (at) => [...new Set(USUAL.desk.map(([who]) => who))].filter((who) => isIn(who, at)), together: (who, days) => { let day = days; while (day > days - 30 && !who.every((one) => on(one, midnight(now, day)))) day--; return day } }
}
