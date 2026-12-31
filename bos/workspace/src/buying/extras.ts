// origin: a partner's screen, taken over as code and set on the box. The rarer money of a purchase as it is typed, and read again as it is kept.
import { useMemo } from 'react'
import { formatNumber } from '@siso-blocks/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Buy, BuyLine, House, PayWay, Rate } from '../base/model.ts'
import { ratesOf } from '../pay/abroad.ts'
import { rateSays } from '../pay/say.ts'
import { takesOf } from '../stock/load.ts'
import { typedOf } from '../base/money-box.tsx'
import { typedCents, typedCount } from './say.ts'
import { readTops, topsOf, typedRate, withKg, writtenTops, type Around, type TypedTop } from './tops.ts'

/** `tops`: each cost by itself, as soon as there is more to say than one sum. `kg`: what one of a line weighs, by line. */
export interface Extras { off: string; extra: string; tops: TypedTop[] | null; kg: Record<string, string>; vat: string; paid: string; way: PayWay }
export const noExtras: Extras = { off: '', extra: '', tops: null, kg: {}, vat: '', paid: '', way: 'transfer' }
export const typedExtras = (buy: Buy, lang: House['lang']): Extras => ({
  off: typedOf(buy.off, buy.currency), extra: typedOf(buy.extra, buy.currency), vat: typedOf(buy.vat, buy.currency), paid: typedOf(buy.paid?.cents, buy.currency), way: buy.paid?.way ?? 'transfer',
  tops: buy.tops ? topsOf(buy).map((one) => ({ id: one.id, words: one.words, by: one.by, amount: typedOf(one.of?.cents ?? one.cents, one.of?.currency ?? buy.currency), money: one.of?.currency ?? buy.currency, ...(one.of ? { rate: typedRate(one.of.rate, lang), per: one.of.per, on: one.of.on } : {}) })) : null,
  kg: Object.fromEntries(buy.lines.flatMap((one) => (one.kg === undefined ? [] : [[one.id, formatNumber(one.kg)]]))),
})
/** What the costs are read by: the day, the rates that were written down, and what the products say they weigh. */
export interface Know extends Around { says: (rate: Pick<Rate, 'currency' | 'rate' | 'per'>) => string; /** What the product of a line says one of it weighs. */ kg: (line: string) => string | undefined; weigh: (lines: readonly BuyLine[], tops: Buy['tops'], typed: Extras['kg']) => BuyLine[] }
export function useKnow(day: string, lines: readonly Pick<BuyLine, 'id' | 'stock'>[]): Know {
  const box = useBox(), house = useHouse(), written = useAll('rate'), rates = useMemo(() => ratesOf(box), [box, house, written])
  const own = (stock: string | undefined) => { const row = box.one('row', stock), table = row && box.one('table', row.table); return table ? takesOf(table, row).kg : undefined }
  return {
    home: house.currency, day, rates, lang: house.lang, cents: typedCents, says: (rate) => rateSays(house.currency, rate),
    kg: (id) => { const n = own(lines.find((one) => one.id === id)?.stock); return n === undefined ? undefined : formatNumber(n) },
    weigh: (all, tops, typed) => withKg(all, tops, (line) => (typed[line.id] === undefined ? own(line.stock) : typedCount(typed[line.id]!) || undefined)),
  }
}
export const needsRate = (one: Extras, know: Know): TypedTop | undefined => (one.tops ? readTops(one.tops, know).noRate : undefined)
export function readExtras(one: Extras, currency: string, know: Know): Pick<Buy, 'off' | 'extra' | 'tops' | 'vat' | 'paid'> {
  const [off, extra, vat, paid] = [one.off, one.extra, one.vat, one.paid].map((typed) => typedCents(typed, currency) || undefined)
  const own = one.tops ? writtenTops(readTops(one.tops, know).tops) : { extra, tops: undefined }
  return { off, ...own, vat, paid: paid ? { cents: paid, way: one.way } : undefined }
}
