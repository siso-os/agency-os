// origin: siso build. A day as a film: a quick step over the hours in which nothing happened, and a stop at everything that did.
export interface Film { /** How many seconds it runs. */ length: number; from: number; until: number; /** The hour at a second of the film. */ clockAt: (second: number) => number; secondOf: (clock: number) => number }

const HOUR = 3_600_000, clamp = (n: number, least: number, most: number) => Math.min(most, Math.max(least, n))
/** Two neighbours on one line, looked up on the other. */
function along(from: number[], to: number[], at: number): number {
  let low = 0, high = from.length - 1
  if (at <= from[0]!) return to[0]!
  if (at >= from[high]!) return to[high]!
  while (high - low > 1) { const mid = (low + high) >> 1; if (from[mid]! <= at) low = mid; else high = mid }
  const span = from[high]! - from[low]!
  return span ? to[low]! + (to[high]! - to[low]!) * ((at - from[low]!) / span) : to[high]!
}
/** `longest` holds for any day: a full one runs faster. `stop` is how long it stands at a thing, `least` how long it takes to the next. */
export function filmOf(happenings: { at: number; quiet?: boolean }[], from: number, until: number, longest = 60, stop = 1.1, least = .12): Film {
  const seconds = [0], clocks = [from], step = (length: number, clock: number) => { seconds.push(seconds.at(-1)! + length); clocks.push(Math.max(clock, clocks.at(-1)!)) }
  for (const one of happenings) { step(clamp((one.at - clocks.at(-1)!) / HOUR * .7, one.quiet ? .12 : least, .9), one.at); step(one.quiet ? .12 : stop, one.at) }
  step(.5, until)
  const fast = Math.max(1, seconds.at(-1)! / longest), film = seconds.map((one) => one / fast)
  return { length: film.at(-1)!, from, until, clockAt: (second) => along(film, clocks, second), secondOf: (clock) => along(clocks, film, clock) }
}
/** The hours the day is drawn in: from the first full hour something happened to the last. */
export function hoursOf(happenings: { at: number }[], start: number, now: number): { from: number; until: number } {
  const end = Math.min(start + 24 * HOUR, Math.max(now, start + HOUR)), first = happenings[0]?.at ?? start + 8 * HOUR, last = happenings.at(-1)?.at ?? end
  const from = Math.max(start, Math.floor((first - start - HOUR / 3) / HOUR) * HOUR + start), until = Math.min(start + 24 * HOUR, Math.ceil((last - start + HOUR / 4) / HOUR) * HOUR + start)
  return { from, until: Math.max(until, from + 4 * HOUR) }
}
/** How dark it is at an hour (0 to 1), and how much it glows in the morning and the evening. */
export function skyAt(clock: number): { night: number; glow: number } {
  const at = new Date(clock), hour = at.getHours() + at.getMinutes() / 60, light = clamp((hour - 5.5) / 2.5, 0, 1) * clamp((20.5 - hour) / 3, 0, 1)
  return { night: 1 - light, glow: Math.max(0, 1 - Math.abs(hour - 6.8) / 1.6, 1 - Math.abs(hour - 18.6) / 2) }
}
/** The big clock's six places: two for the hour, the dots, two for the minutes, and AM or PM where the country writes it. "7:30 AM" leaves the first one empty. */
export const figuresOf = (says: string): string[] => { const [time = '', half = ''] = says.split(/\s/); return [...[...time.padStart(5)].map((one) => one.trim()), half] }
