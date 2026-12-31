// origin: siso build. When a report that goes out by itself is due, on the clock of the business.
import { weekdayOf } from '@siso-blocks/bos'
import type { Digest } from '../base/model.ts'
import { dayAfter, dayIn, fromWall, HOUR, wallOf } from '../calendar/times.ts'

export const SENT_AT = 8
const lastDate = (day: string) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).getUTCDate()
const isDay = ({ every, onDay = 1 }: Pick<Digest, 'every' | 'onDay'>, day: string) => every === 'day' || (every === 'week' ? weekdayOf(day) === onDay : Number(day.slice(8)) === Math.min(onDay, lastDate(day)))
const momentOf = ({ hour = SENT_AT }: Pick<Digest, 'hour'>, day: string, zone: string) => fromWall(wallOf(day) + Math.max(0, Math.min(23, hour)) * HOUR, zone)

/** The day it was last due, when that one has not gone yet. A server that slept through Monday sends Monday's report when it wakes; what was due before it was made is not sent. */
export function dueFor(digest: Digest, now: number, zone: string): string | null {
  if (!digest.on) return null
  const today = dayIn(now, zone)
  for (let n = 0; n <= 31; n += 1) {
    const day = dayAfter(today, -n)
    if (!isDay(digest, day)) continue
    const at = momentOf(digest, day, zone)
    if (at > now) continue
    return at <= digest.at || (digest.last ?? '') >= day ? null : day
  }
  return null
}
/** The next moment it goes. */
export function nextOf(digest: Pick<Digest, 'every' | 'onDay' | 'hour'>, now: number, zone: string): number {
  const today = dayIn(now, zone)
  for (let n = 0; n <= 32; n += 1) { const day = dayAfter(today, n), at = momentOf(digest, day, zone); if (isDay(digest, day) && at > now) return at }
  return now
}
