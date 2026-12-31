// origin: siso build. The shape of somebody's week out of what everybody was told: the duties as they were given out, the days off that
// were agreed, and with neither the hours of the house. What was worked is nobody's business here: it stands with whoever leads them.
import type { World } from '../../base/line.ts'
import type { Person } from '../../base/model.ts'
import { DAY, HOUR, dayAfter, dayIn, wall, wallOf, zoneOf } from '../../base/clock.ts'
import { mondayOn } from '../../rota/plan.ts'

export interface Stretch { id: string; from: number; until: number; kind: 'plan' | 'usual' | 'cover'; note?: string }
export interface DayOf { day: string; today: boolean; off?: 'holiday' | 'sick' | 'other' | 'away'; stretches: Stretch[] }
export interface WeekOf { days: DayOf[]; /** Planned minutes: nothing when only the usual hours are known. */ minutes: number; from: 'plan' | 'usual' | 'none' }

const hoursOf = (said: string) => { const [h = 0, m = 0] = said.split(':').map(Number); return h + m / 60 }
export function weekOf(here: World, person: Person, now = Date.now()): WeekOf {
  const zone = zoneOf(here) || 'UTC', today = dayIn(now, zone), monday = mondayOn(today), all = Array.from({ length: 7 }, (_, n) => dayAfter(monday, n)), house = here.one('house', 'house')
  const away = here.all('leave').filter((one) => one.who === person.id && one.state === 'yes' && !one.half), hour = (at: number, day: string) => (wall(at, zone) - wallOf(day)) / HOUR
  const told = here.all('duty').flatMap((one) => (one.told?.who === person.id && !one.off ? [{ id: one.id, for: one.for, ...one.told }] : []))
  let minutes = 0
  const plan = all.map((day): DayOf => {
    const off = away.find((one) => one.from <= day && one.until >= day), gone = !off && person.away && day >= today && person.away.until >= day
    if (off || gone) return { day, today: day === today, off: off ? off.kind : 'away', stretches: [] }
    // A night that runs past twelve is drawn to the foot of the day it began on.
    const stretches = told.filter((one) => dayIn(one.start, zone) === day).sort((a, z) => a.start - z.start).map((one): Stretch => ({ id: one.id, from: hour(one.start, day), until: Math.min(24, hour(one.end, day)), kind: one.for && one.for !== person.id ? 'cover' : 'plan', ...(one.note ? { note: one.note } : {}) }))
    for (const one of told) if (dayIn(one.start, zone) === day) minutes += (one.end - one.start) / 60_000
    return { day, today: day === today, stretches }
  })
  if (minutes) return { days: plan, minutes: Math.round(minutes), from: 'plan' }
  const own = person.work ? { days: person.work.days, from: hoursOf(person.work.from), until: hoursOf(person.work.until) } : house?.work
  if (!own || own.until <= own.from) return { days: plan, minutes: 0, from: plan.some((one) => one.off) ? 'usual' : 'none' }
  return { days: plan.map((one) => (one.off || !own.days.includes(new Date(wallOf(one.day)).getUTCDay() || 7) ? one : { ...one, stretches: [{ id: one.day, from: own.from, until: own.until, kind: 'usual' }] })), minutes: 0, from: 'usual' }
}
/** The usual hours in as few words as they take: days that follow each other on the same hours are one line. */
export function usualOf(week: WeekOf): { from: string; until: string; start: number; end: number }[] {
  const out: { from: string; until: string; start: number; end: number }[] = []
  for (const one of week.days) for (const it of one.stretches) { const last = out.at(-1); if (last && last.start === it.from && last.end === it.until && dayAfter(last.until, 1) === one.day) last.until = one.day; else out.push({ from: one.day, until: one.day, start: it.from, end: it.until }) }
  return out
}
/** How far their clock is from the one you read this by, in hours; nothing when it is the same. */
export const aheadOf = (theirs: string | undefined, yours: string, now = Date.now()): number => (theirs ? Math.round((wall(now, theirs) - wall(now, yours)) / (DAY / 96)) / 4 : 0)
