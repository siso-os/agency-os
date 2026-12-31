// origin: siso build. When something is late, and how often that is said: once, again after a while that grows, and once when it is back. Pure.
export const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR
/** It may come so much after its time: an eighth of it, ten minutes at least and a day at most. */
export const graceOf = (every: number) => Math.min(DAY, Math.max(10 * MINUTE, every / 8))
/** From when on it is late. What never came is never late: it may not be set up yet. `up`: the server runs since then, and before that nothing could come in. */
export function lateFrom({ last, every }: { last?: number; every: number }, up = 0): number {
  if (last === undefined) return Infinity
  const grace = graceOf(every), due = last + every + grace
  return due < up + grace ? up + grace : due
}
/** So long is waited before the same thing is said again; from the last of them on, once a day. */
const GAPS = [HOUR, 4 * HOUR, 12 * HOUR, DAY]
/** When it is said again, after it was said `times` times, the last one at `told`. What rings a phone (`loud`) rings every hour until somebody
 *  has seen it; what was seen is left alone for a day, and is said again if it is still so then: seen is not mended. */
export const againAt = (told: number, times: number, { loud, seen }: { loud?: boolean; seen?: number } = {}) => (seen !== undefined ? Math.max(seen, told) + DAY : told + (loud ? HOUR : GAPS[Math.min(Math.max(times, 1), GAPS.length) - 1]!))
/** What went wrong once is looked at again after so long, before it counts. */
export const SECOND_LOOK = 30_000
/** A time that is written down and has not come yet: the clock went back. It is as new as now, or nothing would be late until then. */
export const notAhead = (at: number, now: number) => Math.min(at, now)
/** What comes and goes is not back yet: it has to be well for so long. */
export const STEADY = 5 * MINUTE
/** Nobody has looked for so long: what is shown is of then, and not of now. */
export const STILL = 3 * MINUTE
export const standsStill = (looked: number, now: number) => Math.abs(now - looked) > STILL
