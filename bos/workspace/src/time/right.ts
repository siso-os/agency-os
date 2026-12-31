// origin: siso build. A day put right: whoever leads somebody writes the hours as they really were, with a reason. What stood before stays beside it, for whoever
// worked them as well, and nobody does it for themselves.
import type { Box } from '../base/box.ts'
import type { Fix, Person, Shift } from '../base/model.ts'
import { isAbove, isOwner } from '../base/line.ts'
import { inTheWay } from './hours.ts'

type Here = Pick<Box, 'all' | 'one'>
export type Hours = Pick<Shift, 'start' | 'end' | 'rest'>
const same = (a: unknown, z: unknown) => JSON.stringify(a ?? null) === JSON.stringify(z ?? null)
/** The hours alone, always written in the same order: two of them can then be laid side by side. */
export const hoursOf = (one: Hours): Hours => ({ start: one.start, ...(one.end === undefined ? {} : { end: one.end }), ...(one.rest === undefined ? {} : { rest: one.rest }) })
/** Nobody was there: the shift is kept with no time in it, so what was written down can still be read. */
export const nobody = (one: Hours) => one.end !== undefined && one.end <= one.start
export const mayRight = (here: Here, me: string, who: string) => me !== who && (isOwner(here.one('person', me)) || isAbove(here, me, who))

/** What is wrong with a change of somebody's hours, for whoever is allowed near them at all. */
export type WrongFix = 'own' | 'why' | 'stands'
export function wrongFix(here: Here, me: Person, was: Shift | null, now: Shift | null): WrongFix | undefined {
  const who = (was ?? now)!.who, had = was?.fixes ?? [], has = now?.fixes ?? [], moved = !was || !now || !same(hoursOf(was), hoursOf(now))
  if (who === me.id) return !had.length ? (has.length ? 'own' : undefined) : !same(had, has) ? 'own' : moved && !(was!.end === undefined && now!.start === was!.start && same(now!.rest, was!.rest)) ? 'own' : undefined
  // The clock of somebody who has left is stopped by their leaving, and started again when that is taken back.
  if (was && now && same(had, has) && (!moved || (here.one('person', who)?.left && was.start === now.start && same(was.rest, now.rest)))) return undefined
  if (!now || !same(had, has.slice(0, had.length)) || has.length > had.length + 1) return 'stands'
  const fix = has[had.length]
  if (!fix?.why.trim()) return 'why'
  return fix.by === me.id && same(fix.was && hoursOf(fix.was), was && hoursOf(was)) && moved ? undefined : 'stands'
}

/** "22:00 to 06:00" is a night shift; "09:00 to 08:45" is a slip. */
export function hoursFrom(day: string, from: string, until: string): Hours | undefined {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number), at = (time: string, more = 0) => { const [h, min] = time.split(':').map(Number); return new Date(y, m - 1, d + more, h, min).getTime() }
  if (!/^\d{1,2}:\d{2}$/.test(from) || !/^\d{1,2}:\d{2}$/.test(until)) return undefined
  const start = at(from), end = at(until)
  return end > start ? { start, end } : start - end < 4 * 3_600_000 ? undefined : { start, end: at(until, 1) }
}
export type WrongDay = 'may' | 'why' | 'same' | 'soon' | { clash: Shift }
/** Puts one shift right, or writes down one that was forgotten. `hours` left out: they were not there. */
export function putRight(box: Box, { id, who, shift, hours, why, words, on }: { id: string; who: string; shift?: Shift; hours?: Hours; why: string; /** What they are told, and the week it is told of. */ words: string; on: string }, now = Date.now()): WrongDay | undefined {
  if (!mayRight(box, box.me, who)) return 'may'
  if (!why.trim()) return 'why'
  const next = hoursOf(hours ?? { start: shift!.start, end: shift!.start })
  if (shift && same(next, hoursOf(shift))) return 'same'
  if ((next.end ?? now) > now) return 'soon'
  const clash = hours && inTheWay(box.all('shift').filter((one) => !nobody(one)), { id: shift?.id ?? id, who, ...next }, now)
  if (clash) return { clash }
  const fix: Fix = { id: `${id} fix`, by: box.me, at: now, why: why.trim(), was: shift ? hoursOf(shift) : null }
  box.together(() => {
    if (shift) box.patch('shift', shift.id, { start: next.start, end: next.end, rest: next.rest, fixes: [...(shift.fixes ?? []), fix] })
    else box.put('shift', { id, who, ...next, fixes: [fix] })
    box.put('notice', { id: `${id} told`, to: who, by: box.me, at: now, words, on: { of: 'week', id: on } })
  })
  return undefined
}
