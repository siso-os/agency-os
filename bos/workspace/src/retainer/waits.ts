// origin: siso build. What of the work agreed by the month waits for somebody: something new they asked for, hours nobody agreed to for a week, a month that was not sent, an end
// that comes near, a customer who hardly uses it. Each says who has to look. Pure.
import type { Monthly } from './kinds.ts'
import type { World } from '../base/line.ts'
import { daysBetween, dueMonth, holdsIn, isOn, monthAfter, monthOf, tallies, termOn, todayOf, type Here } from './deal.ts'
import { waiting } from './acts.ts'
import { workFor } from './work.ts'

export type DealWait = { is: 'ask'; ask: string; at: number } | { is: 'hours'; minutes: number; at: number } | { is: 'month'; month: string } | { is: 'ends'; day: string; days: number } | { is: 'quiet'; months: [string, string] }
export const SOON = 60
const WEEK = 7
export function waitsOf(here: Here, one: Monthly, now: number): DealWait[] {
  const today = todayOf(here, now), out: DealWait[] = waiting(one).map((each) => ({ is: 'ask', ask: each.id, at: each.at }))
  const { unit } = termOn(one, today), work = workFor(here, one, unit, now), old = work.filter((each) => each.of === 'shift' && each.is === 'waits' && !each.aside && daysBetween(each.day, today) >= WEEK)
  if (old.length && unit === 'hours') out.push({ is: 'hours', minutes: old.reduce((n, each) => n + each.many, 0), at: old[0]!.at })
  const due = dueMonth(one, today); if (due) out.push({ is: 'month', month: due })
  if (one.ends && !one.ends.why) { const days = daysBetween(today, one.ends.day); if (days >= 0 && days <= SOON) out.push({ is: 'ends', day: one.ends.day, days }) }
  const last = monthAfter(monthOf(today), -1), before = monthAfter(last, -1)
  if (isOn(one, today) && holdsIn(one, before)) { const two = tallies(one, work, last).filter((each) => each.month >= before); if (two.length === 2 && two.every((each) => each.term.unit !== 'care' && each.base > 0 && each.used * 2 < each.base)) out.push({ is: 'quiet', months: [before, last] }) }
  return out
}
/** Whoever leads it; once they have left, the owners. */
export function askedOf(world: World, one: Pick<Monthly, 'whose'>): string[] { const lead = world.one('person', one.whose); return lead && !lead.left && !lead.agent ? [lead.id] : world.all('person').filter((who) => who.access === 'owner' && !who.left && !who.agent).map((who) => who.id) }
