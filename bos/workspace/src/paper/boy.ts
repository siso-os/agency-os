// origin: siso build. Brings the paper: at the hour somebody asked for it, on days the house works, once. Somebody who is away gets it when
// they are back. The page does it for whoever looks at it, your server for everybody.
import type { Box } from '../base/box.ts'
import type { Person } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { dayStart } from '../base/words.ts'
import { awayOn } from '../time/hours.ts'
import { editionOf, inShort } from './edition.ts'

/** Later than this it is no morning any more, and nobody wants yesterday's news. */
const FRESH = 4 * 3_600_000
const hourOf = (time: string, now: number) => { const [hour = 0, minute = 0] = time.split(':').map(Number), day = new Date(dayStart(now)); return day.setHours(hour, minute) }
export function comesNow(box: Box, one: Person, now = Date.now()): boolean {
  if (!one.paper || one.left || one.off || one.agent) return false
  const at = hourOf(one.paper, now), today = dayKey(now), days = box.one('house', 'house')?.work?.days ?? [1, 2, 3, 4, 5]
  return now >= at && now < at + FRESH && days.includes((new Date(now).getDay() + 6) % 7 + 1) && !(one.away && one.away.until >= today) && !awayOn(box.all('leave'), one.id, today) && !box.one('notice', `paper ${one.id} ${today}`)
}
/** `theirs` is the box as they see it, so that a headline never tells more than its reader may know. */
export function bring(box: Box, one: Person, theirs: Box = box, now = Date.now()): void {
  const day = dayKey(now)
  box.quietly(() => box.put('notice', { id: `paper ${one.id} ${day}`, to: one.id, by: one.id, at: now, words: inShort(theirs, editionOf(theirs, now)), via: 'paper', on: { of: 'paper', id: day } }))
}
