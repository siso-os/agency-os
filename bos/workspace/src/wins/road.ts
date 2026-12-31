// origin: siso build. The road everybody walks here: a step after two weeks, after a month, after years, what somebody gets at each,
// who is where on it and who comes to one soon. Only an owner says what is given, and until they do nothing is promised.
import { dayGap, ladderOf, type Ladder, type LadderStep } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { Lang, Person, Rung } from '../base/model.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'

export const USUAL: Rung[] = [{ id: 'w2', days: 14 }, { id: 'm1', months: 1 }, { id: 'm2', months: 2 }, { id: 'm3', months: 3 }, { id: 'm6', months: 6 }, { id: 'y1', months: 12 }, { id: 'y2', months: 24 }, { id: 'y3', months: 36 }, { id: 'y5', months: 60 }]
export const longOf = (one: Pick<Rung, 'days' | 'months'>) => (one.months ?? 0) * 30.44 + (one.days ?? 0)
export const roadOf = (box: Pick<Box, 'one'>): Rung[] => (box.one('house', 'house')?.road ?? USUAL).filter((one) => longOf(one) > 0).sort((a, z) => longOf(a) - longOf(z))
/** "Two weeks", "One year": how long it is, as somebody would say it. */
export function stepName(one: Pick<Rung, 'days' | 'months'>, lang: Lang): string {
  const say = (n: number, en: string, vi: string) => (lang === 'vi' ? `${n} ${vi}` : `${n} ${en}${n === 1 ? '' : 's'}`), months = one.months ?? 0, days = one.days ?? 0
  return months ? (months % 12 ? say(months, 'month', 'tháng') : say(months / 12, 'year', 'năm')) : days % 7 ? say(days, 'day', 'ngày') : say(days / 7, 'week', 'tuần')
}
const asSteps = (road: Rung[], lang: Lang): LadderStep[] => road.map((one) => ({ id: one.id, name: stepName(one, lang), gives: one.gives ?? '', after: { days: one.days, months: one.months } }))
export const todayOf = (box: Pick<Box, 'one'>, now = Date.now()) => dayIn(now, zoneOf(box))
export interface Walker { person: Person; ladder: Ladder; /** How far along the whole road, 0 to 1, every step as far from the next. */ at: number }
/** Whoever walks it: people who work here, whose first day is known. A guest and an agent do not. */
export const walks = (one: Person) => !one.agent && !one.left && one.access !== 'guest' && !!one.since
export function walkerOf(box: Pick<Box, 'one'>, person: Person, now = Date.now()): Walker {
  const road = roadOf(box), ladder = ladderOf(asSteps(road, box.one('house', 'house')?.lang ?? 'en'), person.since!, todayOf(box, now)), done = ladder.steps.filter((one) => one.state === 'reached').length
  return { person, ladder, at: road.length ? Math.min(1, (done + (ladder.next ? ladder.share : 0)) / road.length) : 0 }
}
export const walkersOf = (box: Pick<Box, 'one' | 'all'>, now = Date.now()): Walker[] => box.all('person').filter(walks).map((one) => walkerOf(box, one, now)).sort((a, z) => z.at - a.at)

export interface Coming { person: Person; step: Ladder['steps'][number]; /** Days from today; below nought it has been. */ in: number; /** What they get has been arranged. */ done?: number }
/** Who reaches a step in these days, the nearest first. */
export function comingOn(box: Pick<Box, 'one' | 'all'>, back: number, ahead: number, now = Date.now()): Coming[] {
  const today = todayOf(box, now)
  return walkersOf(box, now).flatMap(({ person, ladder }) => ladder.steps.flatMap((step): Coming[] => { const far = dayGap(today, step.on); return far >= -back && far <= ahead ? [{ person, step, in: far, done: person.gifts?.[step.id] }] : [] })).sort((a, z) => a.in - z.in)
}
