// origin: siso build (a partner app's i18n rules: vnd(), fmtDate(), periods)
// How the kit writes money, numbers, dates and searches, in one place, so every screen and agent says it the same way.
// Money is whole minor units of the region's one currency (đồng until a host names another); dates are dd/mm/yyyy in the region's time zone (../region/region.ts: UTC until
// a host calls configureRegion).
// Per language (../i18n/i18n.ts): Vietnamese writes 7.500.000 ₫ and 07/11/2026; English writes 7,500,000 ₫ and
// 7 Nov 2026. Money stays đồng in both (never converted). Inputs (parseDong, parseVnDate) accept both.
import { kitT } from '../i18n/kit.ts'
import { getLocale, intlLocale, type Locale } from '../i18n/i18n.ts'
import { currencyDigits, getRegion, noonOf, zoneFormat } from '../region/region.ts'

const NUMBER: Record<Locale, Intl.NumberFormat> = {
  vi: new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }),
  en: new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 }),
}

/** 7500000 -> "7.500.000" (English: "7,500,000"). Rounds to whole đồng; null, undefined and NaN read as an em dash. */
export function formatNumber(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return NUMBER[getLocale()].format(Math.round(value))
}

/** A count in the page's language, without rounding away decimals (0.5 -> "0,5" / "0.5"). */
export function formatCount(value: number | null | undefined, maximumFractionDigits = 2): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat(intlLocale(getLocale()), { maximumFractionDigits }).format(value)
}

/** 7500000 -> "7.500.000 ₫" (vnd(): whole đồng, vi-VN grouping, the đồng sign after a space). */
export function formatDong(value: number | null | undefined, options: { sign?: boolean; symbol?: boolean } = {}): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const rounded = Math.round(value)
  const sign = options.sign && rounded > 0 ? '+' : rounded < 0 ? '−' : ''
  if (getRegion().currency !== 'VND') return `${sign}${otherMoney(options.symbol !== false).format(Math.abs(rounded) / 10 ** currencyDigits())}`
  return `${sign}${NUMBER[getLocale()].format(Math.abs(rounded))}${options.symbol === false ? '' : ' ₫'}`
}

const OTHER = new Map<string, Intl.NumberFormat>()
/** Any currency but đồng, by the platform's own rules ("£1,250.50"); made once per language, currency and form. */
function otherMoney(symbol: boolean, short = false): Intl.NumberFormat {
  const locale = intlLocale(getLocale()), { currency } = getRegion(), key = `${locale}|${currency}|${symbol}|${short}`
  let f = OTHER.get(key)
  if (!f) {
    const digits = currencyDigits()
    f = new Intl.NumberFormat(locale, {
      ...(symbol ? { style: 'currency' as const, currency, currencyDisplay: 'narrowSymbol' as const } : {}),
      ...(short ? { notation: 'compact' as const, minimumFractionDigits: 0, maximumFractionDigits: 1 } : { minimumFractionDigits: digits, maximumFractionDigits: digits }),
    })
    OTHER.set(key, f)
  }
  return f
}

/** Short money for glance numbers: 1250000 -> "1,25 tr", 3400000000 -> "3,4 tỷ", 950000 -> "950 N"
 *  (English: "1.25M", "3.4B", "950K"). */
export function formatDongShort(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const locale = getLocale()
  const abs = Math.abs(value)
  const sign = value < 0 ? '−' : ''
  if (getRegion().currency !== 'VND') return `${sign}${otherMoney(true, true).format(abs / 10 ** currencyDigits())}`
  const short = (n: number, unit: string) => {
    const digits = new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: n >= 100 ? 0 : 2 }).format(n)
    return locale === 'en' ? `${sign}${digits}${unit}` : `${sign}${digits} ${unit}`
  }
  const units: readonly [string, string, string] = [kitT('money.billion'), kitT('money.million'), kitT('money.thousand')]
  if (abs >= 1e9) return short(abs / 1e9, units[0])
  if (abs >= 1e6) return short(abs / 1e6, units[1])
  if (abs >= 1e3) return short(abs / 1e3, units[2])
  return `${sign}${NUMBER[locale].format(abs)}`
}

/**
 * Pasted or typed money to integer đồng. Paste-safe the way his staff paste from Excel and bank SMS:
 * "150.000" -> 150000, "150,000" -> 150000, "1.250.000 ₫" -> 1250000, "150000đ" -> 150000, "-20.000" -> -20000,
 * "150.000,00" -> 150000 (a final separator with one or two digits is a decimal and is dropped: there are no xu).
 * Returns null when there is no digit at all.
 */
export function parseDong(text: string): number | null {
  const trimmed = text.trim()
  if (!/\d/.test(trimmed)) return null
  const negative = /^[-−(]/.test(trimmed)
  const decimal = trimmed.match(/[.,](\d{1,2})\s*(?:₫|đ|vnd|vnđ)?\s*\)?$/i)
  const whole = decimal ? trimmed.slice(0, decimal.index) : trimmed
  const digits = whole.replace(/\D/g, '')
  if (!digits) return null
  const value = Number(digits)
  return negative ? -value : value
}

/**
 * A number the way people write one, by hand or in a sheet: "1.000" and "1,000" are both a thousand, "1.234,5" and "1,234.5"
 * the same figure, "12,5" and "0.125" have a part, "(500)" and "−500" are below nought. One mark before exactly three
 * figures means thousands: a stock count of 1.000 read as 1 is the costlier mistake. Null when it is not a number.
 */
export function parseNumber(text: string): number | null {
  const found = /^(\()?([-−+])?([\d.,]+)(\))?$/.exec(text.replace(/[\s\u00a0\u202f']|₫|vnđ|vnd|đ|[$€£]/gi, ''))
  if (!found || Boolean(found[1]) !== Boolean(found[4])) return null
  const body = found[3]!, dot = body.lastIndexOf('.'), comma = body.lastIndexOf(','), marks = body.replace(/\d/g, '')
  const thousands = marks.length === 1 && /^[1-9]\d{0,2}[.,]\d{3}$/.test(body), mixed = dot >= 0 && comma >= 0
  const at = mixed ? Math.max(dot, comma) : marks.length === 1 && !thousands ? Math.max(dot, comma) : -1
  const whole = at < 0 ? body : body.slice(0, at), part = at < 0 ? '' : body.slice(at + 1)
  if (/[.,]/.test(part) || !/\d/.test(body) || !/^(?:\d*|\d{1,3}(?:\.\d{2,3})*\.\d{3}|\d{1,3}(?:,\d{2,3})*,\d{3})$/.test(whole)) return null
  const value = Number(`${whole.replace(/[.,]/g, '') || '0'}.${part || '0'}`)
  return found[1] || found[2] === '-' || found[2] === '−' ? -value : value
}

/** The region's money, by the names a new screen should use: whole minor units in, the page's language out. */
export const formatMoney = formatDong
export const formatMoneyShort = formatDongShort

const VN_DATE = () => zoneFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
/** English: "7 Nov 2026" (d MMM yyyy), still the region's calendar day. */
const EN_DATE = () => zoneFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const EN_DATE_LOCAL = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const VN_TIME = () => zoneFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
const VN_KEY = () => zoneFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' })

/** A date-only key "2026-11-07" stays that calendar day; a timestamp is read in the region's time zone. */
function toInstant(value: Date | string): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (dateOnly) return noonOf(value)
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

/** dd/mm/yyyy in the region's time zone: "2026-11-07T01:30:00Z" -> "07/11/2026" (English: "7 Nov 2026"); a Date from a picker
 *  keeps its calendar day. */
export function formatVnDate(value: Date | string | null | undefined): string {
  if (value == null || value === '') return '—'
  const en = getLocale() === 'en'
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '—'
    if (en) return EN_DATE_LOCAL.format(value)
    return `${String(value.getDate()).padStart(2, '0')}/${String(value.getMonth() + 1).padStart(2, '0')}/${value.getFullYear()}`
  }
  const instant = toInstant(value)
  return instant ? (en ? EN_DATE() : VN_DATE()).format(instant) : '—'
}

/** dd/mm/yyyy HH:mm in the region's time zone (English: "7 Nov 2026 08:30"). */
export function formatVnDateTime(value: Date | string | null | undefined): string {
  if (value == null || value === '') return '—'
  const instant = toInstant(value)
  return instant ? `${(getLocale() === 'en' ? EN_DATE() : VN_DATE()).format(instant)} ${VN_TIME().format(instant)}` : '—'
}

/** A calendar day (a picker's local Date) as the API's date key "2026-11-07" (tu_ngay, den_ngay). */
export function toDateKey(day: Date): string {
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
}

/** Today in the region's time zone as a date key, whatever the browser's zone. */
export function vnTodayKey(at: Date = new Date()): string {
  return VN_KEY().format(at)
}

/** "07/11/2026" or "7/11/26" typed by hand -> a local calendar Date, or null. */
export function parseVnDate(text: string): Date | null {
  const match = text.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/)
  if (!match) return null
  const day = Number(match[1]), month = Number(match[2]), yearRaw = Number(match[3])
  const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw
  const date = new Date(year, month - 1, day)
  return date.getDate() === day && date.getMonth() === month - 1 ? date : null
}

/** Folds Vietnamese for search: "Áo khoác Hà Nội" -> "ao khoac ha noi", so staff can type without marks. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
}

/** True when every word of the query is found in the folded haystack. */
export function matches(query: string, ...fields: Array<string | number | null | undefined>): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = fold(fields.filter((field) => field != null).join(' '))
  return words.every((word) => hay.includes(word))
}
