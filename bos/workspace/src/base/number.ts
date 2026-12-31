// origin: siso build. A number the way people write it: "1,234.56", "1.234,56", "1 234", "(12)", "250.000 ₫".
import { getLocale, intlLocale } from '@siso-blocks/ui'

const marks = new Map<string, string>()
/** What stands between the thousands in this language: a comma in English, a dot in Vietnamese. */
const between = (lang: string) => { let mark = marks.get(lang); if (mark === undefined) marks.set(lang, mark = new Intl.NumberFormat(lang, { useGrouping: 'always' }).formatToParts(12345).find((one) => one.type === 'group')?.value ?? ''); return mark }
/** NaN when there is no number in it. */
export function readNumber(text: string, lang = intlLocale(getLocale()), /** Known already from the rest of its column. */ known?: '.' | ','): number {
  const body = text.replace(/[^\d.,]/g, '').replace(/[.,]+$/, ''), first = text.search(/\d/)
  // Words between two figures make it a sentence: "5 to 7" is not 57.
  if (first < 0 || (/\d[^\d]*\p{L}[^\d]*\d/u.test(text) && !/^\s*[-−]?[\d.,]+e[-+]?\d+\s*$/i.test(text))) return NaN
  if (/\de[-+]?\d/i.test(text)) return Number(text.replace(',', '.').replace('−', '-'))
  const dots = body.split('.').length - 1, commas = body.split(',').length - 1, less = /[-−]/.test(text.slice(0, first)) || /^\s*\(.*\)\s*$/.test(text)
  let point = ''
  // Both marks in one figure: the last one stands before the cents, whatever the rest of the column does.
  if (dots && commas) point = body.lastIndexOf('.') > body.lastIndexOf(',') ? '.' : ','
  else if (dots + commas === 1) {
    // One mark with three figures behind it can be either: its column decides, else this language. "0.125" and "12,50" are never thousands.
    const mark = dots ? '.' : ',', [whole = '', rest = ''] = body.split(mark), either = rest.length === 3 && whole.length < 4 && /^[1-9]/.test(whole)
    point = either && (known ? known !== mark : between(lang) === mark) ? '' : mark
  }
  const at = point ? body.lastIndexOf(point) : -1, n = Number(at < 0 ? body.replace(/[.,]/g, '') : `${body.slice(0, at).replace(/[.,]/g, '') || '0'}.${body.slice(at + 1)}`)
  return less ? -n : n
}
/** The shape of one written number and nothing else. A leading nought is a code (a postcode, an article), and stays words. */
export const isWrittenNumber = (text: string) => /^-?(\d+|\d{1,3}([.,\s'’]\d{3})+)([.,]\d+)?$/.test(text) && !/^-?0\d/.test(text)

const SIGNS: Record<string, string> = { $: 'USD', '€': 'EUR', '£': 'GBP', '₫': 'VND', 'đ': 'VND', '¥': 'JPY', '₹': 'INR', '₩': 'KRW', '฿': 'THB', '₽': 'RUB', '₺': 'TRY', '₴': 'UAH', '₱': 'PHP', '₪': 'ILS', '₦': 'NGN', 'zł': 'PLN', 'Kč': 'CZK', 'R$': 'BRL', 'A$': 'AUD', 'C$': 'CAD', 'S$': 'SGD', 'HK$': 'HKD', 'NZ$': 'NZD', 'US$': 'USD', Rp: 'IDR', RM: 'MYR', Fr: 'CHF' }
const CODES = 'USD|EUR|GBP|VND|JPY|CNY|INR|KRW|THB|RUB|TRY|UAH|PHP|ILS|NGN|PLN|CZK|BRL|AUD|CAD|SGD|HKD|NZD|IDR|MYR|CHF|SEK|NOK|DKK|HUF|RON|AED|SAR|ZAR|MXN|TWD'
const MARK = `(?:${[...Object.keys(SIGNS)].sort((a, z) => z.length - a.length).map((one) => one.replaceAll('$', '\\$')).join('|')}|kr\\.?|${CODES})`
const FIGURE = "(?:\\d{1,3}(?:[.,\\s'’]\\d{2,3})+|\\d+)(?:[.,]\\d+)?|[.,]\\d+"
const AMOUNT = new RegExp(`^\\(?\\s*[-−+]?\\s*(${MARK})?\\s*[-−+]?\\s*(?:${FIGURE})(?:,-)?\\s*(${MARK}|%)?\\s*-?\\)?$`, 'i')
/** One amount as any country writes it, "1.234,50 €" or "CHF 1'200", and nothing beside it. */
export const isAmount = (text: string) => AMOUNT.test(text.trim())
/** The money it is in, when it says so. */
export function currencyOf(text: string): string | undefined {
  const found = AMOUNT.exec(text.trim()), mark = found?.[1] ?? found?.[2]
  if (!mark || mark === '%') return undefined
  return SIGNS[mark] ?? Object.entries(SIGNS).find(([one]) => one.toLowerCase() === mark.toLowerCase())?.[1] ?? (/^kr/i.test(mark) ? 'SEK' : mark.toUpperCase())
}
/** Which mark stands before the cents in a whole column. "1.234,50" settles it for "1.234" beside it. */
export function pointOf(column: string[]): '.' | ',' | undefined {
  let dot = 0, comma = 0
  for (const one of column) {
    const body = one.replace(/[^\d.,]/g, '').replace(/[.,]+$/, ''), dots = body.split('.').length - 1, commas = body.split(',').length - 1
    if (dots && commas) { if (body.lastIndexOf('.') > body.lastIndexOf(',')) dot += 3; else comma += 3 }
    else if (dots > 1) comma += 2
    else if (commas > 1) dot += 2
    else if (dots + commas === 1) { const [whole = '', rest = ''] = body.split(dots ? '.' : ','); if (rest.length !== 3 || whole.length > 3 || whole === '0' || !whole) { if (dots) dot += 1; else comma += 1 } }
  }
  return dot === comma ? undefined : dot > comma ? '.' : ','
}
