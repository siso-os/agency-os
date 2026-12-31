// origin: siso build. The platform's own writers of dates and numbers, each made once: making one takes as long as writing a hundred lines with it.
import { getRegion, writerOf } from '../region/region.ts'

const DATES = new Map<string, Intl.DateTimeFormat>(), NUMBERS = new Map<string, Intl.NumberFormat>()
/** As `new Intl.DateTimeFormat(locale, options)`. Without a `timeZone` it writes in this machine's, as that does. An hour in English follows the
 *  country of the region (`writerOf`), so its cache does too. */
export function dateFormat(locale: string, options: Intl.DateTimeFormatOptions = {}): Intl.DateTimeFormat {
  const key = `${locale}${options.hour ? getRegion().timeZone : ''}${JSON.stringify(options)}`; let one = DATES.get(key)
  if (!one) DATES.set(key, one = writerOf(locale, options))
  return one
}
/** As `new Intl.NumberFormat(locale, options)`. */
export function numberFormat(locale: string, options: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  const key = `${locale}${JSON.stringify(options)}`; let one = NUMBERS.get(key)
  if (!one) NUMBERS.set(key, one = new Intl.NumberFormat(locale, options))
  return one
}
