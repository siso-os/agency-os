// origin: siso build. A goal: where it stands, where it should stand by today, and where it ends up if it goes on like this.
import { race } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { newId, type Goal, type Question } from '../base/model.ts'
import { zoneOf } from '../calendar/times.ts'
import { isOwner } from '../base/line.ts'
import { answerTo, averages, standsNow, valueOf, type Fact, type Unit } from './facts.ts'
import { dayOf, firstDay, gap, inStretch, lastDay, moveStretch } from './days.ts'

/** `won` reached, `yes` on the way there, `no` not at this speed, `over` its day has passed, `soon` it has not begun. */
export type Will = 'won' | 'yes' | 'no' | 'over' | 'soon'
export interface Turn { key: string; value: number | null; /** Nothing is said of the one that still runs. */ held?: boolean }
export interface Standing { value: number; unit: Unit; from: string; until: string; share: number; /** Where it should stand by today. */ should: number; pace: number; left: number; perDay: number | null; landing: number | null; will: Will; /** It adds up over the days, so a pace can be said of it. */ adds: boolean; turns: Turn[]; streak: number; facts: Fact[] }

/** Every day counts, Sundays too: customers write and pay on them. */
const EVERY = [1, 2, 3, 4, 5, 6, 7], BACK = { week: 8, month: 6 }
const dated = (ask: Question) => !standsNow(ask) && (ask.of !== 'table' || !!ask.date)
export const down = (goal: Pick<Goal, 'start' | 'to'>) => goal.to < goal.start
const reached = (goal: Goal, value: number | null) => value !== null && (down(goal) ? value <= goal.to : value >= goal.to)

const memo = new WeakMap<Goal, { of: unknown; is: Standing | null }>()
export function standingOf(box: Box, goal: Goal, now = Date.now()): Standing | null {
  const today = dayOf(now, zoneOf(box)), key = goal.every ? inStretch(today, goal.every) : '', from = goal.every ? firstDay(key) : goal.from, until = goal.every ? lastDay(key, goal.every) : (goal.until ?? today)
  const first = goal.every ? firstDay(moveStretch(key, goal.every, -BACK[goal.every])) : from, ask: Question = { ...goal.ask, by: undefined, step: undefined, many: Math.max(1, gap(first, today) + 1) }, answer = answerTo(box, ask, now)
  if (!answer) return null
  const had = memo.get(goal); if (had?.of === answer) return had.is
  const average = averages(ask), has = dated(ask), adds = has && !average, inside = (a: string, z: string) => (has ? answer.facts.filter((one) => one.day && one.day >= a && one.day <= z && one.day <= today) : answer.facts), facts = inside(from, until), value = valueOf(facts, answer.unit, average) ?? (down(goal) ? goal.start : 0)
  const begin = goal.every || adds ? 0 : goal.start, way = down(goal) ? -1 : 1, run = race((value - begin) * way, (goal.to - begin) * way, from, until < from ? from : until, today, EVERY)
  // A share or a wait has no pace: it is right or it is not. And what stands at the end is said only once a tenth of the time is over.
  const paced = !average, landing = paced && run.landing !== null && run.pace >= .1 ? begin + run.landing * way : null, met = reached(goal, value) && (paced || facts.length > 0) && (!down(goal) || !goal.every || today === until)
  const turns: Turn[] = goal.every ? Array.from({ length: BACK[goal.every] + 1 }, (_, n) => { const at = moveStretch(key, goal.every!, n - BACK[goal.every!]), some = inside(firstDay(at), lastDay(at, goal.every!)), was = valueOf(some, answer.unit, average); return { key: at, value: was, ...(at === key ? (met ? { held: true } : {}) : { held: reached(goal, was) }) } }) : []
  let streak = 0; for (const one of turns.slice().reverse()) { if (one.held) streak += 1; else if (one.held === false) break }
  const will: Will = goal.won || met ? 'won' : today < from ? 'soon' : today > until ? 'over' : average ? (reached(goal, value) ? 'yes' : 'no') : landing === null || reached(goal, landing) ? 'yes' : 'no'
  const share = down(goal) && average ? (value <= goal.to ? 1 : goal.to / value) : Math.max(0, Math.min(1, run.share))
  const is: Standing = { value, unit: answer.unit, from, until, share, should: paced ? begin + (goal.to - begin) * Math.min(1, run.pace) : goal.to, pace: Math.min(1, run.pace), left: run.daysLeft, perDay: paced ? run.perDay : null, landing, will, adds, turns, streak, facts }
  memo.set(goal, { of: answer, is })
  return is
}
/** Whose work it was: everybody who has a part in it, in the order of their names. Nobody is first. */
export const whoseWork = (box: Box, facts: Fact[]) => [...new Set(facts.flatMap((one) => one.who))].flatMap((id) => { const one = box.one('person', id); return one ? [one] : [] }).sort((a, z) => a.name.localeCompare(z.name)).map((one) => one.id)
/** Reached, and nobody has written it down yet. Who sees only their own hours or bills cannot say so for the house. */
export function toWin(box: Box, now = Date.now()): { goal: Goal; standing: Standing }[] {
  const owner = isOwner(box.one('person', box.me))
  return box.all('goal').flatMap((goal) => { if (goal.won || goal.every || (!owner && ['money', 'hours', 'table'].includes(goal.ask.of))) return []; const standing = standingOf(box, goal, now); return standing?.will === 'won' ? [{ goal, standing }] : [] })
}
export const win = (box: Box, goal: Goal, standing: Standing, now = Date.now()) => box.quietly(() => { box.patch('goal', goal.id, { won: { at: now, value: standing.value, who: whoseWork(box, standing.facts) } }) })
/** A round figure a good step past where it would end up by itself. */
export function roundUp(value: number, down = false): number { if (!value) return down ? 0 : 10; const base = 10 ** Math.floor(Math.log10(Math.abs(value))), step = base / 2; return down ? Math.max(0, Math.floor((value * .8) / step) * step) || step / 5 : Math.ceil((value * 1.1) / step) * step }
export const newGoal = (box: Box, part: Omit<Goal, 'id' | 'by' | 'at'>): Goal => box.put('goal', { id: newId(), by: box.me, at: Date.now(), ...part })
/** Those still on their way, the one that ends first before the rest. */
export function runningIn(box: Box, goals: readonly Goal[]): { goal: Goal; is: Standing }[] {
  return goals.filter((one) => !one.won).flatMap((goal) => { const is = standingOf(box, goal); return is ? [{ goal, is }] : [] }).sort((a, z) => Number(a.is.will === 'over') - Number(z.is.will === 'over') || Number(!!a.goal.every) - Number(!!z.goal.every) || a.is.until.localeCompare(z.is.until))
}
