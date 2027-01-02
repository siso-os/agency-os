// origin: a partner's screen, taken over as code and set on the box. A day, a sum and typed amounts written one way across the workspace.
import { getLocale, getRegion, intlLocale, dateFormat, numberFormat } from '@siso-blocks/ui'
import { minorDigits, parseMajorToMinor } from '@siso-blocks/bos'
import { readNumber } from './number.ts'
import { splitMinorBigInt } from './unknown-not-zero.ts'
import { money } from '../fields/values.ts'

/** What somebody typed, as cents: "1,250.50" is 125050. Words that are no amount are 0. */
export function cents(typed: string, currency: string): number { const n = readNumber(typed); try { return Number.isFinite(n) && n > 0 ? parseMajorToMinor(n.toFixed(minorDigits(currency)), currency) : 0 } catch { return 0 } }
export const major = (amount: number, currency: string) => (amount / 10 ** minorDigits(currency)).toFixed(minorDigits(currency))
/** `own`: it is the house's money, so "$" says enough. `cents`: keep minor units even when zero, for columns and statements.
 *  Whole-unit integers and BigInts are formatted through pure BigInt integer division/remainder (no float / 100 math). */
export function minor(amount: number | bigint | null | undefined, currency: string, own = currency === getRegion().currency, cents = false): string {
  if (amount == null) return '—'
  if (typeof amount === 'number') {
    if (!Number.isFinite(amount)) return '—'
    if (!Number.isSafeInteger(amount)) return money(amount / 10 ** minorDigits(currency), currency, own, cents)
  }
  const parts = splitMinorBigInt(typeof amount === 'bigint' ? amount : BigInt(amount), currency, cents)
  const fmt = numberFormat(intlLocale(getLocale()), {
    style: 'currency',
    currency: parts.code,
    ...(own ? { currencyDisplay: 'narrowSymbol' as const } : {}),
    minimumFractionDigits: parts.digits,
    maximumFractionDigits: parts.digits,
  })
  const sample = parts.isZero ? 0n : parts.isSubUnitNonZero ? (parts.isNegative ? -1n : 1n) : (parts.isNegative ? -parts.whole : parts.whole)
  let out = ''
  for (const part of fmt.formatToParts(sample)) {
    if (part.type === 'integer' && parts.isSubUnitNonZero) out += '0'
    else if (part.type === 'fraction' && parts.digits > 0) out += parts.fraction
    else out += part.value
  }
  return out
}
export const fill = (words: string, facts: Record<string, string | number>) => (words.includes('|') && 'n' in facts ? words.split('|')[String(facts.n) === '1' ? 0 : 1]! : words).replace(/\{(\w+)\}/g, (as, name: string) => (name in facts ? String(facts[name]) : as))
/** The month in figures where everybody reads it the same way, and by its name where the day could be taken for the month. */
export const day = (key: string) => dateFormat(intlLocale(getLocale()), { ...(getLocale() === 'vi' ? { day: '2-digit', month: '2-digit' } : { day: 'numeric', month: 'short' }), year: 'numeric', timeZone: 'UTC' }).format(new Date(`${key.slice(0, 10)}T12:00:00Z`))
/** With its cents, always: a column of sums is read by its points. */
export const sum = (amount: number, currency: string, own?: boolean) => money(amount / 10 ** minorDigits(currency), currency, own, true)
/** An amount as typed. Nothing typed is nothing said; "0" is free. */
export const typedCents = (typed: string, currency: string): number | undefined => (typed.trim() ? cents(typed, currency) : undefined)
/** How many, as typed: "1.5" kilos count too. */
export const typedCount = (typed: string): number => { const n = readNumber(typed); return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) / 1000 : 0 }
