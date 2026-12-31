// origin: siso build. The costs on top of a purchase as they are written: what each was for, how it is shared out over the goods, and what was paid in another
// money. Together they are the `extra` of the purchase, to the last cent, so whoever only asks what it comes to needs to know nothing of them.
import type { Buy, BuyLine, BuyTop, House, Rate } from '../base/model.ts'
import { minorDigits } from '@siso-blocks/bos'
import { atHome, freshOn, readRate } from '../pay/abroad.ts'

export const WAYS: BuyTop['by'][] = ['value', 'count', 'weight']
export const topsSum = (tops: readonly BuyTop[]): number => tops.reduce((n, one) => n + one.cents, 0)
/** One that says no more than a sum shared out by what the goods are worth is written the plain way, as `extra` alone. */
export function writtenTops(tops: readonly BuyTop[]): Pick<Buy, 'extra' | 'tops'> {
  const all = tops.filter((one) => one.cents > 0), one = all[0]
  return { extra: topsSum(all) || undefined, tops: !one || (all.length === 1 && one.by === 'value' && !one.words && !one.of) ? undefined : all }
}
/** And read again: whatever has no list of its own is one plain cost. */
export const topsOf = (buy: Pick<Buy, 'extra' | 'tops'>): BuyTop[] => buy.tops ?? (buy.extra ? [{ id: 'extra', words: '', cents: buy.extra, by: 'value' }] : [])
/** May it be kept like this: whole cents, each with a way to share it, together what the purchase says, and what was paid abroad at the rate it names. */
export function soundTops(buy: Pick<Buy, 'extra' | 'tops' | 'currency'>, home: string): boolean {
  const all = buy.tops ?? []; let sound = new Set(all.map((one) => one.id)).size === all.length && topsSum(all) === (buy.extra ?? 0)
  for (const { cents, by, of, words } of all) {
    sound &&= Number.isSafeInteger(cents) && cents > 0 && WAYS.includes(by) && typeof words === 'string' && words.length <= 100
    if (of && sound) { try { sound = buy.currency === home && of.currency !== home && Number.isSafeInteger(of.cents) && atHome(of.cents, home, of) === cents } catch { sound = false } }
  }
  return sound
}

/** A cost as it is typed. `rate`: typed by hand, or the one it was kept at; left out, the book of rates says it. */
export interface TypedTop { id: string; words: string; amount: string; by: BuyTop['by']; money: string; rate?: string; per?: Rate['per']; on?: string }
export interface Around { home: string; /** The day of the purchase: the rate is the one of that day. */ day: string; rates: readonly Rate[]; lang: House['lang']; cents: (typed: string, currency: string) => number | undefined }
/** A money without cents stands on the side of the large number, the way people say it. */
export const perOf = (home: string): Rate['per'] => (minorDigits(home) === 0 ? 'theirs' : 'ours')
/** A rate that is written down, as somebody who writes this way would type it: "1.083" is a thousand and more in Vietnamese. */
export const typedRate = (rate: string, lang: House['lang']) => (lang === 'vi' ? rate.replace('.', ',') : rate)
/** The rate a cost in another money is counted at, or nothing: none was typed, and the book has none that is fresh on that day. */
export function rateFor(one: TypedTop, { home, day, rates, lang }: Pick<Around, 'home' | 'day' | 'rates' | 'lang'>): Pick<Rate, 'currency' | 'rate' | 'per' | 'from'> | undefined {
  if (one.rate !== undefined) { const rate = readRate(one.rate, lang); return rate ? { currency: one.money, rate, per: one.per ?? perOf(home), from: one.on ?? day } : undefined }
  return freshOn(rates, one.money, day)
}
/** What was typed as it is kept, and the first that cannot be: an amount in other money without a rate is never guessed. */
export function readTops(typed: readonly TypedTop[], around: Around): { tops: BuyTop[]; noRate?: TypedTop } {
  const tops: BuyTop[] = []; let noRate: TypedTop | undefined
  for (const one of typed) {
    const cents = around.cents(one.amount, one.money); if (!cents) continue
    const said = { id: one.id, words: one.words.trim(), by: one.by }; if (one.money === around.home) { tops.push({ ...said, cents }); continue }
    const rate = rateFor(one, around); if (!rate) { noRate ??= one; continue }
    tops.push({ ...said, cents: atHome(cents, around.home, rate), of: { currency: rate.currency, rate: rate.rate, per: rate.per, on: rate.from, cents } })
  }
  return { tops, ...(noRate ? { noRate } : {}) }
}
/** The lines with what one of each weighs, where a cost asks for it: as typed, or as the product says. */
export const withKg = (lines: readonly BuyLine[], tops: readonly BuyTop[] | undefined, kg: (line: BuyLine) => number | undefined): BuyLine[] => lines.map(({ kg: _was, ...line }) => { const one = tops?.some((top) => top.by === 'weight') ? kg(line) : undefined; return one === undefined ? line : { ...line, kg: one } })
