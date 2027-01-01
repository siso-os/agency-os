import type { Rival, RivalSeen } from '../base/model.ts'
import type { Thing } from '../goods/door.ts'
import type { Judged, Theirs } from '../goods-stalls/others.ts'

export type Cadence = 'daily' | 'weekly' | 'monthly'
const hours = { daily: 36, weekly: 192, monthly: 768 }
export function maxAge(one: Rival) { return one.tier ? (hours[one.tier] ?? hours.daily) * 3600000 : 14 * 86400000 }
const words = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim()
const has = (s: string, term: string) => !!term && (' ' + words(s) + ' ').includes(' ' + words(term) + ' ')
const review = /(?:^|[^\p{L}])(combo|gift|bonus|mini|accessory|spare part|filter|blade|quà tặng|tặng kèm|phụ kiện|lưỡi dao|lõi lọc)(?!\p{L})/iu
export function normalized(title: string) {
  return title.normalize('NFC')
    .replace(/\b(\d{1,3}(?:[.,]\d{3})+)(?=\s*(?:ml|mm|g)\b)/gi, s => s.replace(/[.,]/g, ''))
    .replace(/\b(\d+(?:[.,]\d+)?)\s*(l|litres?|liters?|lít)(?!\p{L})/giu, (_, n: string) => Math.round(Number(n.replace(',', '.')) * 1000) + ' ml')
}
export function facts(title: string, brand: string) {
  const text = normalized(title)
  const models = [...text.matchAll(/\b[a-z0-9]+(?:-[a-z0-9]+)*\b/gi)].map(m => m[0].toUpperCase())
    .filter(s => /[A-Z]/.test(s) && /\d/.test(s) && !has(brand, s) && !/^[LD]?\d+(?:X\d+)*(?:CM|MM|ML|KG|G|W|V|PCS?|L|M)$|^\d+X\d+$/i.test(s))
  const generation = [...text.matchAll(/\b(II|III|IV|V|VI|VII|VIII|IX)\b/g)].filter(m => m[0] !== 'V' || !/\b\d+(?:[.,]\d+)?\s*$/.test(text.slice(0,m.index))).map(m => m[0])
  const measures = new Map<string, string[]>()
  for (const m of text.matchAll(/\b[LD]?(\d+(?:[.,]\d+)?(?:\s*[x×]\s*\d+)*)\s*(mm|cm|ml|pcs?|pieces?|cái|chiếc|kg|g)(?!\p{L})/giu)) {
    const unit = m[2]!.toLowerCase(), scale = unit === 'cm' ? 10 : unit === 'kg' ? 1000 : 1
    const key = ['mm','cm'].includes(unit) ? 'length' : ['kg','g'].includes(unit) ? 'weight' : unit === 'ml' ? unit : 'count'
    const value = m[1]!.split(/[x×]/i).map(n => Number(n.replace(',', '.')) * scale).join('x')
    measures.set(key, [...(measures.get(key) ?? []), value])
  }
  return { models, generation, measures }
}
type Identity = Pick<Rival,'code'|'title'|'said'|'variant'|'tier'|'needsReview'>
/** Tighten a positive supply match. Only a person can accept an incomplete description. */
export function identity(thing: Pick<Thing,'name'|'brand'|'codes'>, rival: Identity, judged: Judged): Judged {
  if (judged.fit === 'other' || rival.said?.same === false) return judged
  if (rival.needsReview && !rival.said) return { ...judged, fit: 'ask' }
  const variant = rival.variant === 'Default Title' ? '' : rival.variant ?? ''
  const name = [rival.title, variant, rival.code].filter(Boolean).join(' '), brand = thing.brand.trim()
  const ours = facts([thing.name,...thing.codes].join(' '), brand), theirs = facts(name, brand)
  const other = (): Judged => ({ ...judged, fit: 'other' })
  if (ours.models.length && theirs.models.some(code => !ours.models.includes(code))) return other()
  if (ours.generation.length && theirs.generation.some(g => !ours.generation.includes(g))) return other()
  for (const [key, values] of theirs.measures) {
    const known = ours.measures.get(key)
    if (known && values.some(value => !known.includes(value))) return other()
  }
  if (rival.said?.same) return judged
  const barcode = thing.codes.some(code => /^\d{8,14}$/.test(code) && !/^0+$/.test(code) && has(name, code))
  const model = brand && has(name, brand) && ours.models.some(code => theirs.models.includes(code))
  if (rival.tier === 'daily' || review.test(name) || !(barcode || model) || ours.generation.join() !== theirs.generation.join()) return { ...judged, fit: 'ask' }
  return judged
}

/** A replacement listing starts a new sequence. Legacy observations predate the link marker. */
export function readings(one: Rival): RivalSeen[] {
  const start = one.seen.findLastIndex(s => s.newLink)
  return start < 0 ? one.seen : one.seen.slice(start)
}
export const shopKey = (one: Rival) => one.shop.trim().toLowerCase().replace(/^www\./, '')
const median = (list: Theirs[]) => {
  if (!list.length) return
  const i = Math.floor(list.length / 2), a = list[i]!.last!.cents!, b = list[(list.length - 1) - i]!.last!.cents!
  return Math.round(a + (b - a) / 2)
}
export function compare(all: Theirs[], ours: number | undefined, threshold = 50) {
  const latest = new Map<string, Theirs>()
  for (const line of all) {
    const key = shopKey(line.one), prior = latest.get(key)
    if (!prior || (line.last?.at ?? 0) >= (prior.last?.at ?? 0)) latest.set(key, line)
  }
  const eligible = [...latest.values()].filter(r => r.judged.fit === 'same' && !r.quiet && Number.isSafeInteger(r.last?.cents) && r.last!.cents! > 0)
    .sort((a,b) => a.last!.cents! - b.last!.cents!)
  const middle = median(eligible), cut = Number.isInteger(threshold) && threshold >= 10 && threshold <= 90 ? threshold : 50
  const outliers = new Set(eligible.filter(r => eligible.length >= 3 && middle &&
    BigInt(Math.abs(r.last!.cents! - middle)) * 100n >= BigInt(middle) * BigInt(cut)))
  const count = eligible.filter(r => !outliers.has(r))
  const undercut = count.filter(r => {
    if (!ours || r.last!.cents! >= ours) return false
    const prior = readings(r.one).slice(0,-1).findLast(s => s.cents !== undefined && s.currency === r.last!.currency)
    return prior && prior.cents! >= ours
  })
  return { count, outliers: [...outliers], median: median(count), high: count.at(-1)?.last?.cents, undercut,
    ...(count.length && ours ? { rank: count.filter(r => r.last!.cents! < ours).length + 1 } : {}) }
}
