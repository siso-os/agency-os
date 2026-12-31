// origin: siso build. Who works when at the made-up company: a shop with a workshop behind it and a van. Four weeks that were, this one
// with holes in it and somebody who is late right now, and the next one half done. Nobody and nothing in it exists.
import type { Duty, Held, Need, Post, Wage } from './base/model.ts'
import { dayStart } from './base/words.ts'
import { HOUR, MINUTE, daysOn, mondayOf } from './time/hours.ts'

const need = (id: string, days: number[], from: string, until: string, many: number): Need => ({ id, days, from, until, many }), WEEK = [1, 2, 3, 4, 5]
const post = (id: string, name: string, tone: Post['tone'], order: number, who: string[], needs: Need[]): Post => ({ id, name, tone, order, who, needs, by: 'priya', at: daysOn(Date.now(), -40) })
const posts = (): Post[] => [
  post('p-desk', 'Front desk', 'action', 1, ['hana', 'amara', 'leo', 'ines'], [need('n1', WEEK, '08:30', '14:30', 1), need('n2', WEEK, '10:00', '18:00', 1), need('n3', [4], '14:30', '21:00', 1), need('n4', [6], '09:00', '17:00', 1)]),
  post('p-shop', 'Workshop', 'info', 2, ['marcus', 'priya', 'noor', 'linh', 'leo'], [need('n5', WEEK, '08:00', '16:00', 2), need('n6', [1, 2, 3], '12:00', '18:00', 1), need('n7', [4, 5], '14:00', '22:00', 1), need('n8', [6], '10:00', '18:00', 2)]),
  post('p-van', 'Van', 'ok', 3, ['linh', 'noor', 'marcus', 'priya'], [need('n9', WEEK, '09:00', '17:00', 1)]),
]
/** A usual week: 0 is Monday. */
const USUAL: [who: string, days: number[], from: number, until: number, post: string][] = [
  ['amara', [0, 1, 2, 3], 8.5, 14.5, 'p-desk'], ['hana', [0, 1, 2, 3, 4], 10, 18, 'p-desk'], ['marcus', [0, 1, 2, 3, 4], 8, 16, 'p-shop'], ['priya', [0, 1, 2, 3], 8, 16, 'p-shop'], ['leo', [0, 1, 2], 10, 18, 'p-shop'], ['noor', [0, 1], 9, 17, 'p-van'], ['noor', [3, 4], 14, 22, 'p-shop'], ['linh', [2, 3, 4], 9, 17, 'p-van'], ['leo', [3], 14.5, 21, 'p-desk'], ['ines', [5], 9, 17, 'p-desk'], ['linh', [5], 10, 18, 'p-shop'],
]
/** Who had the Saturday and the late ones, so it can be told who has not. */
const BEFORE: [who: string, day: number, from: number, until: number, post: string][][] = [
  [['marcus', 5, 10, 18, 'p-shop'], ['amara', 4, 8.5, 14.5, 'p-desk']], [['marcus', 5, 10, 18, 'p-shop'], ['ines', 4, 8.5, 14.5, 'p-desk']], [['priya', 5, 10, 18, 'p-shop'], ['amara', 4, 8.5, 14.5, 'p-desk']],
]
export function rota(): Required<Pick<Held, 'post' | 'duty' | 'wage' | 'notice'>> {
  const now = Date.now(), today = dayStart(now), this_ = mondayOf(now), duty: Duty[] = [], ago = (days: number) => daysOn(now, -days)
  const put = (id: string, who: string | undefined, day: number, from: number, until: number, post: string, told = true, more: Partial<Duty> = {}): Duty => { const one = { ...(who ? { who } : {}), start: day + from * HOUR, end: day + until * HOUR, post }, made: Duty = { id, ...one, by: 'priya', at: ago(9), ...(told ? { told: { ...one, at: ago(8) } } : {}), ...more }; duty.push(made); return made }
  for (let week = -3; week <= 0; week++) {
    const monday = daysOn(this_, week * 7)
    USUAL.forEach(([who, days, from, until, of], n) => { for (const day of days) put(`du${week}-${n}-${day}`, who, daysOn(monday, day), from, until, of) })
    BEFORE[week + 3]?.forEach(([who, day, from, until, of], n) => put(`dx${week}-${n}`, who, daysOn(monday, day), from, until, of))
  }
  // The next week is begun, and nobody has heard of it.
  const next = daysOn(this_, 7)
  USUAL.slice(0, 8).forEach(([who, days, from, until, of], n) => { for (const day of days.slice(0, 3)) put(`du1-${n}-${day}`, who, daysOn(next, day), from, until, of, false) })
  // Linh is ill. Somebody stepped in for her until today; for tomorrow there is nobody yet.
  const on = (who: string, one: Duty) => duty.some((other) => other.who === who && other.start < one.end && other.end > one.start)
  for (const one of duty.filter((each) => each.who === 'linh' && each.start >= daysOn(today, -1) && each.start < daysOn(today, 2))) { const who = one.start < daysOn(today, 1) ? ['noor', 'priya', 'marcus'].find((id) => !on(id, one)) : undefined; if (who) Object.assign(one, { who, for: 'linh', told: { ...one.told!, who } }); else duty.splice(duty.indexOf(one), 1) }
  // Late right now: it began a while ago, and no clock is running. Ines was at the desk until then.
  const began = Math.floor((now - 25 * MINUTE) / (15 * MINUTE)) * 15 * MINUTE, at = { start: began, end: began + 6 * HOUR }, had = duty.findIndex((one) => one.who === 'amara' && one.start >= today && one.start < daysOn(today, 1))
  if (had >= 0) duty.splice(had, 1)
  duty.push({ id: 'du-late', who: 'amara', ...at, post: 'p-desk', by: 'priya', at: ago(9), told: { who: 'amara', ...at, post: 'p-desk', at: ago(8) } })
  if (began > today + 11 * HOUR && began < today + 19 * HOUR) put('du-morning', 'ines', today, 8.5, (began - today) / HOUR, 'p-desk')
  // Changed since everybody was told, and waiting to be.
  const ahead = (who: string) => duty.filter((one) => one.who === who && one.start > daysOn(today, 1) && one.told).sort((a, z) => a.start - z.start)[0], longer = ahead('ines'), other = ahead('noor')
  if (longer) longer.end += HOUR
  if (other && !on('priya', other)) other.who = 'priya'
  // Given away and taken: one yes is missing. And one that Ines is asked for herself.
  const gives = put('du-swap', 'hana', daysOn(next, 3), 10, 18, 'p-desk'); gives.give = { by: 'hana', at: ago(4), taker: 'amara' }
  const asks = put('du-ask', 'amara', daysOn(next, 4), 8.5, 14.5, 'p-desk'); asks.give = { by: 'amara', at: now - 3 * HOUR, to: 'ines' }
  put('du-open', undefined, daysOn(next, 5), 9, 17, 'p-desk')
  const cents: [string, number][] = [['ines', 4200], ['priya', 3600], ['marcus', 3100], ['hana', 2900], ['leo', 3300], ['amara', 2800], ['linh', 2600], ['noor', 1900], ['week', 750000]]
  return {
    post: posts(), duty, wage: cents.map(([id, cents]): Wage => ({ id, cents, by: 'ines', at: ago(30) })),
    notice: [{ id: 'n-rota', to: 'ines', by: 'amara', at: now - 3 * HOUR, words: 'asks if you can take a shift at the front desk', on: { of: 'duty', id: 'du-ask' } }],
  }
}
