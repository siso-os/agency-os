// origin: a partner's rules, taken over and told again. Of whom a day report is asked, and until when: until the hour it closes it may be sent as often as they
// like; after that a sent one stands, and one that was never sent may go once, marked late. Apart from what the day shows (`day.ts`), which reads the pay too:
// the tour and the bell ask only this. Pure.
import type { Daily, House } from '../base/model.ts'
import { dayAfter, dayIn, fromWall, wallOf, zoneOf } from '../calendar/times.ts'
import { works, type World } from '../base/line.ts'

type Here = Pick<World, 'all' | 'one'>
export type DailyRule = NonNullable<House['daily']>
/** Nine the next morning: time to write it after the shift, and it is there when the day begins. */
export const USUAL_UNTIL = 33 * 60
/** It closes from noon of the day itself to the end of the day after. */
export const LEAST = 12 * 60, MOST = 48 * 60
export const dailyId = (who: string, day: string) => `${who}.${day}`
/** The moment so many minutes after a day began, by the clock on the wall of the house. */
export const after = (here: Here, day: string, minutes: number) => fromWall(wallOf(day) + minutes * 60_000, zoneOf(here))
export const beganAt = (here: Here, day: string) => after(here, day, 0)
export const shutsAt = (here: Here, day: string) => { const until = here.one('house', 'house')?.daily?.until ?? USUAL_UNTIL; return after(here, day, Math.min(MOST, Math.max(LEAST, until))) }

export type Stand = 'todo' | 'missing' | 'sent' | 'late'
export const standOf = (one: Daily | undefined, shuts: number, now: number): Stand => (one ? (one.late ? 'late' : 'sent') : now >= shuts ? 'missing' : 'todo')
export type Cannot = 'early' | 'shut'
/** May it be sent now, and is it late if it is? */
export function maySend(here: Here, had: Daily | undefined, day: string, now: number): { late: boolean } | { cannot: Cannot } {
  if (beganAt(here, day) > now) return { cannot: 'early' }
  const over = now >= shutsAt(here, day)
  return over && had ? { cannot: 'shut' } : { late: over }
}
/** Is a report asked of them for that day? On a day of work they are not away on, or one they were on the clock. */
export function isAsked(here: Here, who: string, day: string): boolean {
  const house = here.one('house', 'house'), rule = house?.daily, person = here.one('person', who); if (!rule || !person || !works(person) || day < rule.from || (person.since && day < person.since.slice(0, 10))) return false
  if (rule.who.length ? !rule.who.includes(who) : person.access === 'owner') return false
  const from = beganAt(here, day), until = after(here, day, 24 * 60); if (here.all('shift').some((one) => one.who === who && one.start >= from && one.start < until)) return true
  return (house!.work?.days ?? [1, 2, 3, 4, 5]).includes(new Date(wallOf(day)).getUTCDay() || 7) && !here.all('leave').some((one) => one.who === who && one.state === 'yes' && !one.half && one.from <= day && one.until >= day)
}
/** Everybody a report is asked of that day, or who sent one, and where it stands. */
export function teamOn(here: Here, day: string, now: number, among: (who: string) => boolean): { who: string; one?: Daily; is: Stand }[] {
  const shuts = shutsAt(here, day)
  return here.all('person').filter((person) => !person.agent && among(person.id)).flatMap((person) => { const one = here.one('daily', dailyId(person.id, day)); return one || isAsked(here, person.id, day) ? [{ who: person.id, ...(one ? { one } : {}), is: standOf(one, shuts, now) }] : [] })
}
/** The days whose report somebody still owes: today once `soon` minutes are left, and the ones before it that were never sent, a week back. */
export function owedBy(here: Here, who: string, now: number, soon = 180): { day: string; shuts: number; late: boolean }[] {
  const today = dayIn(now, zoneOf(here)); if (!here.one('house', 'house')?.daily) return []
  return Array.from({ length: 8 }, (_, n) => dayAfter(today, -n)).flatMap((day) => { if (here.one('daily', dailyId(who, day)) || !isAsked(here, who, day)) return []; const shuts = shutsAt(here, day); return day < today || now >= Math.min(shuts, after(here, day, 24 * 60)) - soon * 60_000 ? [{ day, shuts, late: now >= shuts }] : [] })
}
