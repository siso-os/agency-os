// origin: a partner's rules, taken over and set on the box. A thing we own, bought to last: what it cost is spread over its months, by the day, and each month
// that is over takes its part. The running total is rounded, not the month, so the parts add up to the whole to the cent. Pure.
import type { Asset, House } from '../base/model.ts'

const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate(), monthNo = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1, two = (n: number) => String(n).padStart(2, '0')
const named = (no: number) => `${Math.floor(no / 12)}-${two((no % 12) + 1)}`
export const lastDay = (month: string) => `${month}-${two(daysIn(Number(month.slice(0, 4)), Number(month.slice(5, 7))))}`
export const dayBefore = (day: string) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)) - 1)).toISOString().slice(0, 10)
/** So much of a sum, half a cent up. */
export const partOf = (cents: number, num: bigint, den: bigint): number => { const all = BigInt(cents) * num * 2n + (cents < 0 ? -den : den); return Number(all / (2n * den)) }

/** What is worn off by the end of a day: the first month by its days from the one it was bought, every later one whole, the last by its days. */
export function wornBy(one: Pick<Asset, 'day' | 'cents' | 'months'>, day: string): number {
  if (one.months <= 0 || one.cents <= 0 || day < one.day) return 0
  const long = daysIn(Number(one.day.slice(0, 4)), Number(one.day.slice(5, 7))), from = Number(one.day.slice(8, 10)), many = monthNo(day) - monthNo(one.day), at = Number(day.slice(8, 10)), size = BigInt(daysIn(Number(day.slice(0, 4)), Number(day.slice(5, 7)))), first = BigInt(long)
  const num = many === 0 ? BigInt(at - from + 1) : BigInt(long - from + 1) * size + BigInt(many - 1) * first * size + BigInt(at) * first, den = many === 0 ? first : first * size, all = BigInt(one.months) * den
  return num >= all ? one.cents : partOf(one.cents, num, all)
}
/** What it had worn off by a day, and nothing after the day before it left. */
const worn = (one: Asset, day: string) => wornBy(one, one.gone && one.gone.day <= day ? dayBefore(one.gone.day) : day)
/** What it had worn off as it left. */
export const wornOut = (one: Asset): number => (one.gone ? worn(one, one.gone.day) : 0)
/** What it is still worth: nothing once it is gone. */
export const leftOf = (one: Asset, day: string): number => (day < one.day || (one.gone && one.gone.day <= day) ? 0 : one.cents - worn(one, day))
/** One that was there before the books began, and what it had worn off by then: that is no cost of ours. */
export const before = (one: Asset, book: House['book']): number => (!one.bill && book && one.day <= book.on ? wornBy(one, book.on) : 0)
export interface Charge { month: string; day: string; cents: number }
/** Each month that is over, on its last day; the one it left in, on that day. */
export function chargesOf(one: Asset, today: string, book: House['book']): Charge[] {
  const out: Charge[] = [], had = before(one, book), from = had && book ? book.on : one.day, last = one.gone && one.gone.day <= today ? one.gone.day : undefined
  let sum = had
  for (let no = monthNo(from); no <= monthNo(last ?? today); no += 1) {
    const month = named(no), day = last && last <= lastDay(month) ? last : lastDay(month); if (day > today || (day === today && day !== last)) break
    const now = worn(one, day); if (now !== sum) out.push({ month, day, cents: now - sum }); sum = Math.max(sum, now)
  }
  return out
}
