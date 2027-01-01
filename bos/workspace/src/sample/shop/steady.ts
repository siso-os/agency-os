// origin: siso build. What the trade takes in the last weeks: one order handed over every day, about as large each time. The first page sets today against
// the same day last week and this month against the last one: with a few very large orders at random those figures jumped with the calendar, and a page opened
// on the first of a month looked like a business in trouble. Only the plan: ./year.ts buys the goods for it and hands them over.
import { midnight } from './availability.ts'

export interface Daily { /** When it is handed over. That is when it counts as sold. */ over: number; /** What it comes to, after what they get off. */ dollars: number }
/** How many days back it goes: this month and the whole one before, and some. So many days ahead are ordered already. */
export const STEADY = 72, AHEAD = 24
const MINUTE = 60_000, DAILY = 6800
/** When it goes out, in minutes after eight: another time each weekday and the same one every week, so “by now last Friday” had it too. At the weekend the shop
 *  hands it over, which opens later. */
const CLOCK = [112, 12, 31, 18, 40, 24, 104]
/** On the first of a month the bills go out that come back every month (./repeats.ts): that much less is handed over beside them. */
const FIRST = 2300
/** The shop grows a little: today is near a tenth above the same day last week, and so is each month above the one before. */
const grown = (days: number) => .94 + .06 * Math.max(0, 1 - days / 7) - days * .002

/** One a day, what is still to come first. */
export function dailyOf(now: number, random: () => number): Daily[] {
  return Array.from({ length: AHEAD + 1 + STEADY }, (_, n): Daily => {
    const days = n - AHEAD, day = new Date(midnight(now, -days))
    return { over: day.getTime() + (8 * 60 + CLOCK[day.getDay()]! + Math.floor(random() * 5)) * MINUTE, dollars: DAILY * grown(Math.max(0, days)) * (.97 + random() * .06) - (day.getDate() === 1 ? FIRST : 0) }
  })
}
