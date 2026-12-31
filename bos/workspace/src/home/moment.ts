// origin: siso build. Which moment of the day it is for one person, and one short sentence for it out of what is really there: a first day, somebody
// back after a week, a day off, the morning, the working day, the evening. Nothing is cheered that did not happen, and a quiet day is never told as a loss.
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import { clock, dayStart } from '../base/words.ts'
import { offOn, workOf as hoursOf } from '../calendar/free.ts'
import { say, upFirst } from '../calendar/say.ts'
import { timesIn } from '../calendar/times.ts'
import { shiftsOf } from '../rota/own.ts'
import { dayKey, doneOf, isDone, list } from '../fields/api.ts'
import { pageOn } from '../roles/api.ts'
import { daysOn } from '../time/hours.ts'

type Lang = 'en' | 'vi'
export type Moment = 'first' | 'back' | 'off' | 'morning' | 'day' | 'evening'
const HOUR = 3_600_000, WEEK = 7 * 24 * HOUR, NOON = 11
/** `nothing`: it tells that something is not there, which only somebody who could read everything may say. */
export interface Said { moment: Moment; words: string; nothing?: true }

const dayOfWeek = (at: number) => ((new Date(at).getDay() + 6) % 7) + 1
/** `last`: when this person last had the workspace open before now, if this device knows. */
export function momentOf(box: Box, now = Date.now(), last?: number): Moment {
  const me = box.one('person', box.me), today = dayKey(now), stay = box.one('stay', box.me), hour = new Date(now).getHours(), work = hoursOf(box.one('house', 'house')), shift = shiftsOf(box, box.me).some((one) => dayKey(one.start) === today)
  if (stay?.first ? stay.first === today : me?.since?.slice(0, 10) === today) return 'first'
  if (last !== undefined && now - last >= WEEK) return 'back'
  if (me && (offOn(box, me, today, today) || (!work.days.includes(dayOfWeek(now)) && !shift))) return 'off'
  return hour < NOON ? 'morning' : hour >= Math.min(work.until, 22) ? 'evening' : 'day'
}
/** Rows with an end that were finished in a stretch of time: theirs, or anybody's. */
export const doneBetween = (box: Box, from: number, until: number, who?: string) => box.all('row').filter((row) => {
  if (row.bin || !row.done || row.done < from || row.done >= until) return false
  const table = box.one('table', row.table); if (!table || !doneOf(table) || !isDone(table, row)) return false
  return !who || table.fields.some((field) => field.type === 'person' && list(row.values[field.id]).includes(who))
})
const nextWorkday = (box: Box, now: number): number | undefined => {
  const me = box.one('person', box.me), { days } = hoursOf(box.one('house', 'house')); if (!me) return undefined
  for (let n = 1; n <= 60; n++) { const at = daysOn(dayStart(now), n), key = dayKey(at); if ((days.includes(dayOfWeek(at)) || shiftsOf(box, box.me).some((one) => dayKey(one.start) === key)) && !offOn(box, me, key, dayKey(now))) return at }
  return undefined
}
export function momentSays(box: Box, lang: Lang, now = Date.now(), last?: number): Said {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), moment = momentOf(box, now, last), from = dayStart(now), tomorrow = daysOn(from, 1), many = (n: number, one: string, more: string) => (n === 1 ? one : more.replace('{n}', String(n)))
  const mine = (a: number, z: number) => timesIn(box, a, z).filter((one) => one.people.includes(box.me) && one.says?.[box.me] !== 'no' && !one.all).sort((x, y) => x.start - y.start)
  const day = (at: number) => say(at, { weekday: 'long', day: 'numeric', month: 'long' }), done = doneBetween(box, from, now + 1, box.me).length
  const is = (words: string, nothing?: true): Said => ({ moment, words, ...(nothing ? { nothing } : {}) })
  if (moment === 'first') { const boss = called(box.one('person', box.one('person', box.me)?.boss)), steps = box.one('stay', box.me)?.steps.length ?? 0
    return is([t('This is your first day here.', 'Hôm nay là ngày đầu tiên của bạn.'), boss ? t(`${boss} is the one to ask.`, `Cần gì cứ hỏi ${boss}.`) : steps ? many(steps, t('One step is laid out for you.', 'Có một bước đã sẵn cho bạn.'), t('{n} steps are laid out for you.', 'Có {n} bước đã sẵn cho bạn.')) : ''].filter(Boolean).join(' ')) }
  if (moment === 'back') { const n = doneBetween(box, last!, now + 1).length, news = box.all('notice').filter((one) => one.to === box.me && !one.read && one.at >= last!).length
    const since = [n ? many(n, t('one task was finished', 'một việc đã xong'), t('{n} tasks were finished', '{n} việc đã xong')) : '', news ? many(news, t('one message came for you', 'một tin mới cho bạn'), t('{n} messages came for you', '{n} tin mới cho bạn')) : ''].filter(Boolean).join(t(' and ', ' và '))
    return is(since ? t(`You were last here on ${day(last!)}. Since then ${since}.`, `Lần trước bạn vào là ${day(last!)}. Từ đó ${since}.`) : t(`Welcome back. You were last here on ${day(last!)}.`, `Chào bạn trở lại. Lần trước bạn vào là ${day(last!)}.`)) }
  if (moment === 'off') { const next = nextWorkday(box, now); return is(next ? t(`You are off today. Your next working day is ${day(next)}.`, `Hôm nay bạn nghỉ. Ngày làm tiếp theo là ${day(next)}.`) : t('You are off today.', 'Hôm nay bạn nghỉ.')) }
  const shift = shiftsOf(box, box.me).filter((one) => dayKey(one.start) === dayKey(now)).sort((a, z) => a.start - z.start)[0]
  if (moment === 'evening') { const [first] = mine(tomorrow, daysOn(tomorrow, 1)), parts = [done ? many(done, t('You finished one task today.', 'Hôm nay bạn đã xong một việc.'), t('You finished {n} tasks today.', 'Hôm nay bạn đã xong {n} việc.')) : '', first ? t(`Tomorrow begins with ${first.title} at ${clock(first.start)}.`, `Ngày mai bắt đầu với ${first.title} lúc ${clock(first.start)}.`) : ''].filter(Boolean)
    return parts.length ? is(parts.join(' ')) : is(t('Nothing stands in your calendar for tomorrow.', 'Ngày mai lịch của bạn trống.'), true) }
  const all = mine(from, tomorrow), next = all.filter((one) => one.start > now), on = all.find((one) => one.start <= now && one.end > now)
  if (moment === 'morning') return next[0] ? is(next.length === 1 ? t(`One thing in your calendar today: ${next[0].title} at ${clock(next[0].start)}.`, `Hôm nay lịch có một mục: ${next[0].title} lúc ${clock(next[0].start)}.`) : t(`${next.length} things in your calendar today, the first at ${clock(next[0].start)}: ${next[0].title}.`, `Hôm nay lịch có ${next.length} mục, mục đầu lúc ${clock(next[0].start)}: ${next[0].title}.`))
    : shift ? is(t(`Your shift is from ${clock(shift.start)} to ${clock(shift.end)}.`, `Ca của bạn từ ${clock(shift.start)} đến ${clock(shift.end)}.`)) : is(t('Your calendar is empty today.', 'Hôm nay lịch của bạn trống.'), true)
  if (on) return is(t(`Until ${clock(on.end)}: ${upFirst(on.title)}.`, `Đến ${clock(on.end)}: ${upFirst(on.title)}.`))
  if (next[0]) return is(t(`Next is ${next[0].title} at ${clock(next[0].start)}.`, `Tiếp theo là ${next[0].title} lúc ${clock(next[0].start)}.`))
  if (shift && shift.end > now) return is(t(`Your shift goes on until ${clock(shift.end)}.`, `Ca của bạn đến ${clock(shift.end)}.`))
  return done ? is(many(done, t('You have finished one task so far today.', 'Hôm nay bạn đã xong một việc.'), t('You have finished {n} tasks so far today.', 'Hôm nay bạn đã xong {n} việc.'))) : is(t('Nothing more stands in your calendar today.', 'Hôm nay lịch của bạn không còn gì.'), true)
}
/** One good thing from yesterday, for a day on which nothing waits. Nothing good that is on record: nothing is said. */
export function goodOf(box: Box, lang: Lang, now = Date.now()): { words: string; href?: string } | undefined {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), until = dayStart(now), from = daysOn(until, -1), in_ = (at: number) => at >= from && at < until, name = (id: string) => called(box.one('person', id)) || t('Somebody', 'Có người')
  const thanks = box.all('thanks').filter((one) => one.to.includes(box.me) && in_(one.at)).at(-1)
  if (thanks) return { words: t(`Yesterday ${name(thanks.by)} thanked you: “${thanks.words}”`, `Hôm qua ${name(thanks.by)} cảm ơn bạn: “${thanks.words}”`), ...(pageOn(box, 'wins') ? { href: '#/wins' } : {}) }
  const goal = box.all('goal').find((one) => one.won && in_(one.won.at))
  if (goal) return { words: t(`“${goal.name}” was reached yesterday.`, `Hôm qua đã đạt mục tiêu “${goal.name}”.`), ...(pageOn(box, 'numbers') ? { href: `#/numbers/goal/${encodeURIComponent(goal.id)}` } : {}) }
  const mine = doneBetween(box, from, until, box.me).length, ours = mine || doneBetween(box, from, until).length
  if (mine) return { words: mine === 1 ? t('You finished one task yesterday.', 'Hôm qua bạn đã xong một việc.') : t(`You finished ${mine} tasks yesterday.`, `Hôm qua bạn đã xong ${mine} việc.`) }
  if (ours) return { words: ours === 1 ? t('One task was finished here yesterday.', 'Hôm qua cả nhóm đã xong một việc.') : t(`${ours} tasks were finished here yesterday.`, `Hôm qua cả nhóm đã xong ${ours} việc.`) }
  const over = box.all('order').filter((one) => one.steps.some((step) => step.to === 'over' && in_(step.at))).length
  return over ? { words: over === 1 ? t('One order was handed over yesterday.', 'Hôm qua đã giao một đơn.') : t(`${over} orders were handed over yesterday.`, `Hôm qua đã giao ${over} đơn.`), ...(pageOn(box, 'orders') ? { href: '#/orders' } : {}) } : undefined
}
