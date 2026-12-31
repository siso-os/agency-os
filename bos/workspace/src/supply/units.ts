// A price heading applies only to its column. An explicit unit in the cell wins.
import { minorDigits } from '@siso-blocks/bos'
import { fold } from '../base/fold.ts'
import { isAmount, readNumber } from '../base/number.ts'

export type Scale = 1 | 1000 | 1000000
export type Scales = Partial<Record<'price' | 'sell', Scale>>
export type Warning = { code: 'unit_thousand' | 'unit_million' | 'unit_conflict' | 'suspect_small_prices' | 'merge_filled' | 'two_row_header' | 'invalid_bars'; count?: number; column?: string }
const tags = /\b(k|thousands?|nghin|ngan|tr|millions?|trieu|m)\b/g
export const bareHeading = (s: string) => s.replace(tags, ' ').replace(/\b(usd|eur|gbp|vnd|jpy|cny|chf|sek|nok|dkk|pln|czk|aud|cad|sgd|thb|inr|krw)\b/g, ' ').replace(/\s+/g, ' ').trim()
export function scalesFor(head: string, above: readonly string[], currency: string) {
  if (minorDigits(currency)) return [1] as Scale[]
  const notes = above.map(fold).filter(s => /\b(units?|dvt|don vi|prices?|gia|thousands?|millions?|nghin|ngan|trieu)\b|\((k|tr|m)\)/.test(s))
  return [...new Set([fold(head), ...notes].flatMap(s => s.match(tags) ?? []).map((tag): Scale => /^(k|thousand|ng)/.test(tag) ? 1000 : 1000000))]
}

export function priceOf(said: string, currency: string, point?: '.' | ',', scale: Scale = 1): number | null | undefined {
  if (/^(?:call|contact|tbd|tba|n\/a|quote|ask|inbox|lh|lien he|[-–—?])$/i.test(fold(said.trim()))) return undefined
  const text = said.trim().replace(/\s*\/\s*\p{L}+$/u, ''); if (!text) return undefined
  const digits = minorDigits(currency), inline = !digits && /^(\d[\d.,]*)\s*(tr|m|k)(\d{1,6})?$/i.exec(text)
  let value: number
  if (inline) {
    const [, number, unit, tail] = inline
    if (tail && !/^\d+$/.test(number!)) return null
    scale = unit!.toLowerCase() === 'k' ? 1000 : 1000000
    value = tail ? Number(number + '.' + tail) : /^\d{1,3}([.,]\d{3})+$/.test(number!) ? Number(number!.replace(/\D/g, '')) : readNumber(number!, 'en')
  } else {
    if (!isAmount(text) || /%|[-−]/.test(text)) return null
    value = !point && /^\D*[1-9]\d{0,2}(?:[.,]\d{3})+\D*$/.test(text) ? Number(text.replace(/\D/g, '')) : readNumber(text, 'en', point)
  }
  const n = Math.round(value * (digits ? 10 ** digits : scale))
  return Number.isSafeInteger(n) && n >= 0 && n < 1e13 ? n : null
}
