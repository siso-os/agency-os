// origin: a partner's screen, taken over as code and set on the box. A day, a sum and typed amounts written one way across the workspace.
import { getLocale, intlLocale, dateFormat } from '@siso-blocks/ui'
import { minorDigits, parseMajorToMinor } from '@siso-blocks/bos'
import { readNumber } from './number.ts'
import { money } from '../fields/values.ts'

/** What somebody typed, as cents: "1,250.50" is 125050. Words that are no amount are 0. */
export function cents(typed: string, currency: string): number { const n = readNumber(typed); try { return Number.isFinite(n) && n > 0 ? parseMajorToMinor(n.toFixed(minorDigits(currency)), currency) : 0 } catch { return 0 } }
export const major = (amount: number, currency: string) => (amount / 10 ** minorDigits(currency)).toFixed(minorDigits(currency))
export const fill = (words: string, facts: Record<string, string | number>) => (words.includes('|') && 'n' in facts ? words.split('|')[String(facts.n) === '1' ? 0 : 1]! : words).replace(/\{(\w+)\}/g, (as, name: string) => (name in facts ? String(facts[name]) : as))
/** The month in figures where everybody reads it the same way, and by its name where the day could be taken for the month. */
export const day = (key: string) => dateFormat(intlLocale(getLocale()), { ...(getLocale() === 'vi' ? { day: '2-digit', month: '2-digit' } : { day: 'numeric', month: 'short' }), year: 'numeric', timeZone: 'UTC' }).format(new Date(`${key.slice(0, 10)}T12:00:00Z`))
/** With its cents, always: a column of sums is read by its points. */
export const sum = (amount: number, currency: string, own?: boolean) => money(amount / 10 ** minorDigits(currency), currency, own, true)
/** An amount as typed. Nothing typed is nothing said; "0" is free. */
export const typedCents = (typed: string, currency: string): number | undefined => (typed.trim() ? cents(typed, currency) : undefined)
/** How many, as typed: "1.5" kilos count too. */
export const typedCount = (typed: string): number => { const n = readNumber(typed); return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) / 1000 : 0 }
