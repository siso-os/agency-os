// origin: siso build. Use elapsed minutes for a single date so both autumn hours are reachable.
import { daysOn } from '../time/hours.ts'
import { endOf, type Laid } from './lay.ts'

export const minutesIn = (day:number) => (daysOn(day, 1) - day) / 60_000
export const elapsed = (day:number, at:number) => (at - day) / 60_000
export const instant = (day:number, minute:number) => day + minute * 60_000
export function opening(day:number, now:number, timed:Laid[], work:number) {
  const today = now >= day && now < daysOn(day, 1)
  const next = timed.find(item => !today || endOf(item) > now)
  const at = today && (!next || next.start - now < 3 * 3_600_000) ? now : next?.start
  return Math.max(0, at === undefined ? work - 1 : Math.floor(elapsed(day, at) / 60) - 0.125)
}
export function swipe(dx:number, dy:number) {
  return Math.abs(dx) >= 55 && Math.abs(dx) > 2 * Math.abs(dy) ? -Math.sign(dx) : 0
}
