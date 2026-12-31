// origin: siso build. Finding somebody by several wishes at once, in plain words: "speaks Spanish, free on Friday, horse licence". Each wish is weighed by
// itself, so a near miss still stands there and says which one it is.
import type { Booking, Talent } from '../base/model.ts'
import { fold } from '../base/words.ts'
import { dayAfter } from '../base/clock.ts'
import { readLine } from '../mine/read.ts'
import { isClear, clashOf, type Span } from './dates.ts'

export type Wish = { words: string; is: 'free'; span: Span } | { words: string; is: 'has'; parts: string[] }
const FREE = /^(is )?(free|available|open|ranh|trong lich|con trong)\b/, LEAD = /^(and |va |who |that |ma )*(speaks?|talks?|has|have|with|can|does|is|lives in|from|knows|needs|noi|biet|co|o|den tu|la) (an? |the |tieng )?/, THIS = /^(this week|tuan nay)$/, NEXT = /^(next week|tuan sau)$/
/** One wish out of what stands between two commas. */
export function readWish(words: string, today: string): Wish | null {
  const said = fold(words).replace(/\s+/g, ' ').trim(); if (!said) return null
  if (FREE.test(said)) {
    const rest = said.replace(FREE, '').replace(/^ (on|in|at|vao|ngay) /, ' ').trim()
    const week = new Date(`${today}T00:00:00Z`).getUTCDay(), left = (7 - week) % 7
    if (!rest) return { words, is: 'free', span: { from: today, until: today } }
    if (THIS.test(rest)) return { words, is: 'free', span: { from: today, until: dayAfter(today, left) } }
    if (NEXT.test(rest)) return { words, is: 'free', span: { from: dayAfter(today, left + 1), until: dayAfter(today, left + 7) } }
    const day = readLine(`x ${words.trim().replace(/^(is )?(free|available|open|rảnh|trống lịch|còn trống)/i, '').trim()}`, { day: today, minute: 0 }).day
    if (day) return { words, is: 'free', span: { from: day, until: day } }
  }
  const parts = said.replace(LEAD, '').split(' ').filter((one) => one.length > 1 || /\d/.test(one))
  return parts.length ? { words, is: 'has', parts } : null
}
export const readWishes = (line: string, today: string): Wish[] => line.split(/[,;\n]| and | và /i).flatMap((one) => { const wish = readWish(one.trim(), today); return wish ? [wish] : [] })
const kept = new WeakMap<Talent, string>()
/** Everything about them somebody could ask for. What they will not do and what staff wrote is not looked into: a search answers "yes" with neither. */
const about = (one: Talent) => { let text = kept.get(one); if (text === undefined) { text = fold([one.stage, ...one.craft, ...one.languages, ...one.skills, one.home ?? '', ...(one.fields ?? []).map((each) => `${each.name} ${each.value}`), ...one.papers.map((each) => each.title)].join(' \n ')); kept.set(one, text) } return text }
export const meets = (one: Talent, wish: Wish, bookings: Booking[], now: number) => (wish.is === 'free' ? one.state === 'working' && isClear(clashOf(one, wish.span, bookings, now)) : wish.parts.every((part) => about(one).includes(part)))
export interface Found { talent: Talent; /** Which wishes they do not meet. */ lacks: Wish[] }
/** Whoever meets all of them first, then those one wish short. */
export function find(all: Talent[], wishes: Wish[], bookings: Booking[], now: number): { all: Found[]; near: Found[] } {
  const found = all.map((talent) => ({ talent, lacks: wishes.filter((wish) => !meets(talent, wish, bookings, now)) }))
  return { all: found.filter((one) => !one.lacks.length), near: wishes.length > 1 ? found.filter((one) => one.lacks.length === 1) : [] }
}
