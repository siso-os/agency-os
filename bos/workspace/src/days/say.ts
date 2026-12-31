// origin: siso build. One day of the week in words, for a pointer that rests on its bar and for whoever listens to the page.
import { fill } from '../base/money-say.ts'

export interface DayWords { day: string; dayUsual: string; coming: string }
/** A day still to come has no time of its own, so nothing is said of it: only what they usually have, once that is known. */
export const dayInWords = (t: DayWords, day: string, time: string | null, usual: string | null) =>
  time === null ? (usual === null ? day : fill(t.coming, { day, usual })) : usual === null ? fill(t.day, { day, time }) : fill(t.dayUsual, { day, time, usual })
