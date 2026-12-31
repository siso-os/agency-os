import type { World } from '../../base/line.ts'
import type { Advert } from '../../base/model.ts'

type Product = { id: string; codes: string[]; external: string[] }
/** Keep case and leading zeroes. The till also offers normalized scanner codes,
 * which collapse distinct merchant SKUs and must not be used as exact keys. */
export function catalogue(here: World): Product[] {
  const out: Product[] = []
  for (const row of here.all('row')) {
    const table = here.one('table', row.table)
    if (!table?.sell || row.bin) continue
    const read = (key?: string) => key ? String(row.values[key] ?? '').trim().split(/[,;\s]+/).filter(Boolean) : []
    const external = table.fields.filter(field => /^(external sku|storefront sku|merchant sku|mã sku ngoài|sku cửa hàng)$/i.test(field.name)).flatMap(field => read(field.id))
    out.push({ id: row.id, codes: read(table.sell.code), external })
  }
  return out
}
export function matchProducts(goods: Product[]) {
  const exact = new Map<string, string | null>(), folded = new Map<string, string | null>(), external = new Map<string, string | null>()
  const add = (index: typeof exact, key: string, id: string) => index.set(key, !index.has(key) || index.get(key) === id ? id : null)
  for (const one of goods) {
    for (const code of one.codes) { add(exact, code, one.id); add(folded, code.toLowerCase(), one.id) }
    for (const code of one.external) add(external, code, one.id)
  }
  return (item: string) => exact.has(item) ? exact.get(item) : folded.has(item.toLowerCase()) ? folded.get(item.toLowerCase()) : external.get(item)
}
export function linked(adverts: Advert[], goods: Product[]) {
  const match = matchProducts(goods)
  return adverts.map(one => one.report?.item ? { ...one, good: match(one.report.item) ?? undefined } : one)
}
