// origin: siso build. Somebody is paid in another money: what an amount of ours is worth in it, by the rate of that day. Whole cents in, whole cents out, and the
// rate goes with the amount, so what went out never moves with a later one.
import { minorDigits, parseDecimal, roundHalfUpDiv, safeInt } from '@siso-blocks/bos'
import type { Abroad, House, Rate } from '../base/model.ts'

/** What a house can choose from, and somebody can be paid in. */
export const MONEYS = ['USD', 'EUR', 'GBP', 'VND', 'SGD', 'JPY', 'AUD', 'CAD', 'INR']
/** All that was ever written down of what other moneys are worth, by day. None is changed and none goes: a wrong one is put right by another for the same day. */
export const ratesOf = (here: { one(of: 'house', id: string): House | undefined; all(of: 'rate'): readonly Rate[] }): Rate[] => [...(here.one('house', 'house')?.rates ?? []), ...here.all('rate')]
/** So many days after its day a rate says nothing any more of what something cost: then the one of the day is asked for, never guessed. */
export const STALE = 7
export function freshOn(rates: readonly Rate[], currency: string, day: string): Rate | undefined { const one = rateOn(rates, currency, day); return one && Date.parse(day) - Date.parse(one.from) <= STALE * 86_400_000 ? one : undefined }
/** The rate that holds on a day: of those that have begun the newest, and of two on one day the one written last. */
export const rateOn = (rates: readonly Rate[] | undefined, currency: string, day: string): Rate | undefined => (rates ?? []).filter((one) => one.currency === currency && one.from <= day).sort((a, z) => (a.from < z.from ? 1 : a.from > z.from ? -1 : z.at - a.at))[0]
/** So much of ours in their money. Half a cent goes away from zero, both ways. */
export function abroad(cents: number, home: string, rate: Rate): Abroad {
  const { value, scale } = parseDecimal(rate.rate, { maxDecimals: MOST_POINTS }), up = 10n ** BigInt(minorDigits(rate.currency)), down = 10n ** BigInt(minorDigits(home)), ours = BigInt(cents) * up
  const worth = rate.per === 'ours' ? roundHalfUpDiv(ours * value, down * scale) : roundHalfUpDiv(ours * scale, down * value)
  return { currency: rate.currency, rate: rate.rate, per: rate.per, on: rate.from, cents: safeInt(worth) }
}
/** So much of theirs in our money, at that rate: what was paid abroad, as it stands in our books. */
export function atHome(cents: number, home: string, rate: Pick<Rate, 'currency' | 'rate' | 'per'>): number {
  const { value, scale } = parseDecimal(rate.rate, { maxDecimals: MOST_POINTS }), up = 10n ** BigInt(minorDigits(home)), down = 10n ** BigInt(minorDigits(rate.currency)), theirs = BigInt(cents) * up
  return safeInt(rate.per === 'ours' ? roundHalfUpDiv(theirs * scale, down * value) : roundHalfUpDiv(theirs * value, down * scale))
}
/** More places behind the point than any bank gives. */
const MOST_POINTS = 8
/** What somebody typed as a rate: "25,400", "1.0835", "0,92". Words, nothing and zero are none. A sign with three digits after it is a thousand where the reader
 *  writes thousands with it, so "25.400" is that much in Vietnamese. */
export function readRate(typed: string, lang: House['lang'] = 'en'): string | undefined {
  const text = typed.replace(/\s/g, ''), [group, point] = lang === 'vi' ? ['.', ','] : [',', '.'], [whole = '', ...rest] = text.split(point!), grouped = rest.length < 2 && !whole.startsWith('0') && new RegExp(`^\\d{1,3}(\\${group}\\d{3})+$`).test(whole)
  const plain = grouped ? [whole.replaceAll(group!, ''), ...rest].join('.') : text.replace(',', '.')
  if (!/^\d{1,12}(\.\d{1,8})?$/.test(plain)) return undefined
  const { value, decimals } = parseDecimal(plain, { maxDecimals: MOST_POINTS }); if (value <= 0n) return undefined
  const digits = value.toString().padStart(decimals + 1, '0')
  return decimals ? `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}` : digits
}
/** Is this a rate somebody may keep? */
export const goodRate = (one: Rate, home: string) => /^[A-Z]{3}$/.test(one.currency) && one.currency !== home && readRate(one.rate) === one.rate && (one.per === 'ours' || one.per === 'theirs') && /^\d{4}-\d{2}-\d{2}$/.test(one.from)
/** An amount of ours as somebody gets it who is paid in another money; `undefined` as long as nobody wrote its rate down. */
export const paidIn = (house: House | null | undefined, currency: string | undefined, cents: number, day: string): Abroad | undefined => { const rate = currency && currency !== house?.currency ? rateOn(house?.rates, currency, day) : undefined; return rate && abroad(cents, house!.currency, rate) }
