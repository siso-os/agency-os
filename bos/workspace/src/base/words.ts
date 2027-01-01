// origin: siso build. A page's words across BCP-47 locales (with EN/VI built in), locale-aware Intl formatters, and the parts of the address.
import { createContext, use, useSyncExternalStore } from 'react'
import { minorDigits } from '@siso-blocks/bos'
import { getLocale, dateFormat, numberFormat } from '@siso-blocks/ui'
import { arrived } from './arrival.ts'
import { useHouse } from './box.ts'
import { normalizeLocaleTag, resolveWords, to, type LocaleCode } from './kind.ts'

/** `const useT = words({ add: 'New page' }, { add: 'Trang mới' })`, then `const t = useT()` and `t.add`. Optional extra BCP-47 catalogs fall back key-by-key to `en`. */
export const words = <T extends Record<string, string>>(
  en: T,
  vi: { [K in keyof T]: string },
  extra?: Partial<Record<string, Partial<Record<keyof T, string>>>>,
) => (): T => resolveWords({ en, vi, ...extra }, useHouse().lang)
/** "3 pages": `count(3, 'page|pages')`. */
export const count = (n: number, forms: string, lang: LocaleCode = getLocale()) => { const [one, many = one] = forms.split('|'); return `${numberFormat(normalizeLocaleTag(lang)).format(n)} ${n === 1 ? one : many}` }

/** Locale-aware currency formatting from integer minor units; zero-decimal currencies (VND, JPY, KRW) omit fractional digits. */
export function formatCurrency(
  amountMinor: number,
  currency: string,
  lang: LocaleCode = getLocale(),
  options: { narrow?: boolean; trimWholeDecimals?: boolean } = {},
): string {
  if (!Number.isFinite(amountMinor)) return '—'
  const code = currency.trim().toUpperCase()
  const digits = minorDigits(code)
  const majorValue = amountMinor / 10 ** digits
  const minDigits = digits === 0 ? 0 : (options.trimWholeDecimals && Number.isInteger(majorValue) ? 0 : digits)
  return numberFormat(normalizeLocaleTag(lang), {
    style: 'currency',
    currency: code,
    ...(options.narrow === false ? {} : { currencyDisplay: 'narrowSymbol' as const }),
    minimumFractionDigits: minDigits,
    maximumFractionDigits: digits,
  }).format(majorValue)
}

/** Locale-aware number formatting for any BCP-47 locale tag. */
export function formatNumber(value: number, lang: LocaleCode = getLocale(), options: Intl.NumberFormatOptions = {}): string {
  if (!Number.isFinite(value)) return '—'
  return numberFormat(normalizeLocaleTag(lang), options).format(value)
}

/** A share as its reader writes it, from a figure out of a hundred: 12.5 is "12.5%" in English and "12,5%" in Vietnamese. Only for what is read: what is kept,
 *  sent, exported or typed back in stays a plain number, where a comma would change it. */
export const formatShare = (ofHundred: number, lang?: LocaleCode): string => formatNumber(ofHundred / 100, lang, { style: 'percent', maximumFractionDigits: 2 })

/** Locale-aware date formatting for any BCP-47 locale tag. */
export function formatDate(
  at: number | Date | string,
  lang: LocaleCode = getLocale(),
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' },
): string {
  const value = typeof at === 'string' ? Date.parse(at) : at instanceof Date ? at.getTime() : at
  if (!Number.isFinite(value)) return ''
  return dateFormat(normalizeLocaleTag(lang), options).format(value)
}

const DAY = 86_400_000
export const dayStart = (at: number) => { const day = new Date(at); day.setHours(0, 0, 0, 0); return day.getTime() }
/** The hour that "today" is counted from: another one while the page shows the past. */
export const today = { now: () => Date.now() }
export const daysTo = (at: number) => Math.round((dayStart(at) - dayStart(today.now())) / DAY)
/** When, as short as it can be said: the hour for today, then yesterday, the weekday, the day and month, and the year only when it is another. */
export function when(at: number, locale: LocaleCode = getLocale()): string {
  const lang = normalizeLocaleTag(locale), off = daysTo(at), date = new Date(at)
  if (off === 0) return dateFormat(lang, { hour: '2-digit', minute: '2-digit' }).format(date)
  if (off === -1 || off === 1) return new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(off, 'day').toLocaleLowerCase(lang)
  if (Math.abs(off) < 7) return dateFormat(lang, { weekday: 'long' }).format(date)
  return dateFormat(lang, { day: 'numeric', month: 'short', ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }).format(date)
}
/** A day somebody promised: today, tomorrow or yesterday by name, any other by its number, with the year only when it is another. */
export function promised(key: string, locale: LocaleCode = getLocale()): string {
  const at = Date.parse(`${key.slice(0, 10)}T12:00:00`), off = daysTo(at), lang = normalizeLocaleTag(locale)
  if (Number.isNaN(at)) return ''
  return Math.abs(off) < 2 ? new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(off, 'day').toLocaleLowerCase(lang) : dateFormat(lang, { day: 'numeric', month: 'short', ...(new Date(at).getFullYear() === new Date(today.now()).getFullYear() ? {} : { year: 'numeric' }) }).format(new Date(at))
}
export const clock = (at: number, locale: LocaleCode = getLocale()) => dateFormat(normalizeLocaleTag(locale), { hour: '2-digit', minute: '2-digit' }).format(new Date(at))
/** From one hour to another, less than half a day on: "14:00 – 14:30", and where the country says AM and PM, that once: "2:00 – 2:30 PM". The last hour and its PM never part. */
export function clockSpan(from: number, until: number, locale: LocaleCode = getLocale()): string {
  const start = clock(from, locale), end = clock(until, locale), half = until - from < 43_200_000 ? /\s[AP]M$/i.exec(start)?.[0] : undefined
  return `${half && end.endsWith(half) ? start.slice(0, -half.length) : start} – ${end.replace(/\s(?=[AP]M$)/, '\u00a0')}`
}
export { fold, foldVi, stripDiacritics, vietnameseKeys } from './fold.ts'
export { localeFallbackChain, normalizeLocaleTag, resolveLang, resolveWords, to, type BuiltinLang, type LocaleCode } from './kind.ts'
/** A list in heaps: every item under what `key` says of it, in the order they came. */
export const gather = <T,>(list: T[], key: (one: T) => string) => { const heaps = new Map<string, T[]>(); for (const one of list) { const at = key(one), heap = heaps.get(at); if (heap) heap.push(one); else heaps.set(at, [one]) } return heaps }

// The address: "#/docs/abc" is ['docs', 'abc'].
const hear = new Set<() => void>(), tell = () => { look(); for (const one of hear) one() }
let read = '', parts: string[] = []
export const partsOf = (hash: string) => hash.split('?')[0]!.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
const ROUTE_ALIASES: Record<string, readonly string[]> = { today: ['home'], evening: ['orders', 'live'], reports: ['numbers'] }
/** Legacy or guessed short hashes redirected to their real destination, preserving any subpath. */
export function resolveRouteAlias(parts: readonly string[]): string[] | null {
  const target = parts[0] ? ROUTE_ALIASES[parts[0]] : undefined
  return target ? [...target, ...parts.slice(1)] : null
}
const look = () => { const now = typeof location === 'undefined' ? '' : location.hash.split('?')[0]!; if (now !== read) { read = now; parts = partsOf(now) } return parts }
const path = () => (turning.by && read ? parts : look())
/** How the page turns to another address. A phone slides it (base/turn.ts), and until it does the old address stands. */
export const turning: { by?: (tell: () => void) => void; /** The same page, under an address that says more: a filter in it. */ same?: (hash: string) => void } = {}
/** On the way back to an address where more than the hash is another, a browser tells only of `popstate`. */
const TURNS = ['hashchange', 'popstate'] as const
const turn = () => { if (turning.by) turning.by(tell); else tell() }
/** The address a page was drawn for. The workspace lays it round the page, which stands on for a moment after the next one is pressed. */
export const PageAt = createContext<string[] | undefined>(undefined)
/** Inside a page: the page's own address. Around it: the one that was pressed. */
export function usePath(): string[] { const live = useSyncExternalStore(heard, path); return use(PageAt) ?? live }
/** Another place was pressed, and this page stands only until that one is there. */
export function useLeaving(): boolean { const live = useSyncExternalStore(heard, path), own = use(PageAt); return !!own && own !== live }
const heard = (one: () => void) => { if (!hear.size) for (const how of TURNS) window.addEventListener(how, turn); hear.add(one); return () => { hear.delete(one); if (!hear.size) for (const how of TURNS) window.removeEventListener(how, turn) } }
export const go = (...at: (string | number | undefined)[]) => { location.hash = to(...at) }
/** The same, and it is there. */
export const turnTo = (...at: Parameters<typeof go>) => new Promise<void>((there) => { if (location.hash === to(...at)) return there(); window.addEventListener('hashchange', () => { setTimeout(() => { void arrived().then(there) }) }, { once: true }); go(...at) })
/** A key with Command or Ctrl, as this keyboard has it. */
export const keyed = (key: string) => (typeof navigator !== 'undefined' && /Mac|iP(hone|ad|od)/.test(navigator.platform) ? `⌘${key}` : `Ctrl ${key}`)
