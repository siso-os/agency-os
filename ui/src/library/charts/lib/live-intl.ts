// origin: siso build. Number and date writers that follow the language on the screen. The charts made theirs once, when the
// page loaded, so a person who changed the language kept the old months.
import { getLocale, intlLocale } from '../../../i18n/i18n.ts'

function live<T>(make: (locale: string) => T): () => T {
  const made = new Map<string, T>()
  return () => { const locale = intlLocale(getLocale()); let one = made.get(locale); if (!one) { one = make(locale); made.set(locale, one) } return one }
}
export function liveNumber(options?: Intl.NumberFormatOptions) { const get = live((locale) => new Intl.NumberFormat(locale, options)); return { format: (value: number) => get().format(value) } }
export function liveDate(options?: Intl.DateTimeFormatOptions) { const get = live((locale) => new Intl.DateTimeFormat(locale, options)); return { format: (value: Date | number) => get().format(value) } }
