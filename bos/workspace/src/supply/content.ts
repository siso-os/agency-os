// Evidence from non-empty cells only. Headings and prior choices always win.
import type { SupplyMap, SupplyPart } from './kinds.ts'
import { gtin } from './match/codes.ts'

export type Hints = Partial<Record<SupplyPart, { confidence: number; how: string }>>
const countries = new Set<string>()
for (const locale of ['en', 'vi']) {
  const names = new Intl.DisplayNames(locale, { type: 'region', fallback: 'none' })
  for (let n = 0; n < 676; n++) {
    const name = names.of(String.fromCharCode(65 + Math.floor(n / 26), 65 + n % 26))
    if (name) countries.add(name.toLowerCase())
  }
}
export function infer(head: readonly string[], body: readonly (readonly string[])[], had: SupplyMap, brands: readonly string[] = []) {
  const map: SupplyMap = {}, hints: Hints = {}, used = new Set(Object.values(had)), known = new Set(brands.map(x => x.toLowerCase())), title = head.indexOf(had.name ?? '')
  for (const [at, column] of head.entries()) {
    if (!column || (used.has(column) && column !== had.code)) continue
    const rows = body.slice(0, 300).filter(row => row[at]?.trim()), values = rows.map(row => row[at]!.trim().toLowerCase())
    if (values.length < 3) continue
    const fits = (part: SupplyPart, test: (value: string, n: number) => boolean, threshold = .8) => {
      if (had[part] || map[part]) return false
      const confidence = values.filter(test).length / values.length
      if (confidence < threshold) return false
      map[part] = column
      hints[part] = { confidence, how: part === 'model' ? 'in_name' : part }
      return true
    }
    if (fits('bars', v => !!gtin(v), .9) || column === had.code) continue
    if (fits('picture', v => /^https?:\/\/\S+\.(png|jpe?g|webp|gif|avif)([?#]|$)/.test(v))) continue
    if (fits('video', v => /^https?:\/\/(?:\S+\.(mp4|webm|mov)([?#]|$)|(?:www\.)?(youtu\.be|youtube\.com|vimeo\.com)\/)/.test(v))) continue
    if (fits('link', v => /^https?:\/\/\S+\.\S+/.test(v))) continue
    if (fits('origin', v => countries.has(v)) || fits('warranty', v => /^\d+\s*(months?|years?|mos?|yrs?|tháng|năm)$/.test(v)) || fits('brand', v => known.has(v))) continue
    if (title >= 0 && new Set(values).size >= values.length * .6) fits('model', (v, n) => /\d/.test(v) && !gtin(v) && !known.has(v) && !/^\d+(?:[.,x]\d+)*\s*(mm|cm|m|kg|g|ml|l|in|gb|oz|w|v)?$/.test(v) && !!rows[n]![title]?.toLowerCase().includes(v))
  }
  return { map, hints }
}
