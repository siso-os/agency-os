// origin: siso build. A shop that speaks two languages calls its shelves by a name in each. The list of goods holds the first one; what the
// others say stands in the shop's own settings. Pure: no page, no server.
import type { Lang } from '../base/model.ts'
import type { Goods } from './goods.ts'
import type { Shopfront } from './settings.ts'

const turned = new WeakMap<Goods, { names: object; lang: Lang; goods: Goods }[]>()
/** The same goods with their shelves called what somebody wrote for this language. One nobody wrote a name for keeps its own, and every one keeps its address. */
export function shelvesIn(goods: Goods, names: Shopfront['shelfNames'], lang: Lang): Goods {
  if (!names || !goods.groups.some((one) => names[one.id]?.[lang]?.trim())) return goods
  const had = turned.get(goods) ?? [], same = had.find((one) => one.names === names && one.lang === lang); if (same) return same.goods
  const groups = goods.groups.map((one) => { const name = names[one.id]?.[lang]?.trim(); return name ? { ...one, name } : one }), next: Goods = { ...goods, groups, groupBy: new Map(groups.map((one) => [one.id, one])) }
  turned.set(goods, [...had.filter((one) => one.names === names), { names, lang, goods: next }]); return next
}
