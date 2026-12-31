// origin: siso build. Ninety days of adverts that never ran, made so that there is something to find in them: one that is full beside one with room, one whose
// results grew dear, one nobody presses any more, and the rest as usual. Drawn from fixed seeds, so they are the same every time.
import type { Advert, AdvertDay, Net } from './base/model.ts'
import { addDays, die, weekdayOf } from './marketing/adverts/stats.ts'

export type Does = 'full' | 'room' | 'dear' | 'dull' | 'poor' | 'usual' | 'stopped'
export interface Run { id: string; net: Net; name: string; does: Does; /** So much on a usual day, in cents. */ daily: number; good?: string }
const WEEK = [.97, 1, 1.03, 1.05, 1.1, 1.08, .94], LEVELS = [.5, .8, 1.25, 1.8, .65, 1.4, 1], DAYS = 90
/** What one coin brings at first, and how soon it is full: `half` in usual days. */
const SHAPE: Record<Does, [back: number, half: number]> = { full: [5.2, .55], room: [6.4, 2.6], dear: [4.4, 1.3], dull: [4.6, 1.4], poor: [1.15, 1.2], usual: [4.2, 1.5], stopped: [3.4, 1.2] }
export function ran(runs: Run[], { currency, today, by, basket }: { currency: string; today: string; by: string; /** What one order comes to, in cents. */ basket: number }): Advert[] {
  return runs.map((run, seed): Advert => {
    const roll = die(seed * 97 + 11), bell = () => Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(2 * Math.PI * roll()), count = (n: number) => Math.max(0, Math.round(n + Math.sqrt(Math.max(n, 0)) * bell() * .5)), [back, half] = SHAPE[run.does], thousand = run.daily / (9 + roll() * 5), rate = .016 + roll() * .012
    const days = Array.from({ length: DAYS }, (_, n): AdvertDay => {
      const ago = DAYS - n, day = addDays(today, -ago), late = ago <= 3, week = WEEK[weekdayOf(day)]!
      const spent = Math.round(run.daily * (late ? 1 : LEVELS[Math.floor(n / 6) % 7]!) * Math.exp(.07 * bell())), full = 1 - Math.exp(-spent / (run.daily * half)), money = back * run.daily * half * full * .62 * week * Math.exp(.12 * bell() - .007)
      const shown = Math.round(spent / thousand * 1000 * Math.exp(.05 * bell())), pressed = count(shown * rate * week * (run.does === 'dull' && late ? .34 : 1)), got = count(money / basket * (run.does === 'dear' && late ? .38 : 1) * 1.6)
      return { day, spent, shown, pressed, got, earned: Math.round(money * (run.does === 'dear' && late ? .45 : 1)) }
    })
    return { id: run.id, net: run.net, name: run.name, currency, budget: Math.round(run.daily * 1.1), ...(run.good ? { good: run.good } : {}), days: run.does === 'stopped' ? days.slice(0, -21) : days, ...(run.does === 'stopped' ? { off: true } : {}), by, at: Date.parse(`${addDays(today, -DAYS)}T09:00:00`) }
  })
}
