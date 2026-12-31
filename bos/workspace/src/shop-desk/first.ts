// origin: siso build. A brand's front as it begins: made of what the house has said of itself already. Nothing is promised in its name; what it did not say is left out.
import type { House, Lang, Site } from '../base/model.ts'
import type { Front, Item, Link, Say, Section } from '../shop-brand/front.ts'
import type { LookId } from '../shop-brand/looks.ts'
import type { Goods } from '../shop/goods.ts'
import type { Said, Shopfront } from '../shop/settings.ts'

const SEE: Say = { en: 'See everything', vi: 'Xem tất cả' }, THINGS: Say = { en: 'Shop', vi: 'Cửa hàng' }
const has = (words: Said | undefined): words is Said => !!(words?.en?.trim() || words?.vi?.trim())
export function firstFront(look: LookId, house: Pick<House, 'name' | 'line' | 'lang'>, shop: Shopfront, goods: Goods): Front {
  const own = (words: string): Say => ({ [house.lang as Lang]: words }), photos = goods.products.filter((one) => one.photos[0]), picture = shop.cover ?? photos[0]?.photos[0], rows = photos.slice(0, 8).map((one) => one.id)
  const title: Say = has(shop.title) ? shop.title : own(house.name), say: Say | undefined = has(shop.line) ? shop.line : has(shop.tagline) ? shop.tagline : house.line ? own(house.line) : undefined
  const why = (shop.promises ?? []).filter((one) => has(one.title)).slice(0, 4).map((one): Item => ({ title: one.title, ...(has(one.note) ? { say: one.note } : {}) })), links = (shop.links ?? []).filter((one) => has(one.label) && one.href).map((one): Link => ({ say: one.label, to: one.href }))
  const home: Section[] = [
    { id: 'hero-1', kind: 'hero', ...(shop.cover ? {} : { way: 'apart' }), on: true, title, ...(say ? { say } : {}), links: [{ say: SEE, to: '#range-1' }], ...(picture ? { shot: { src: picture } } : {}) },
    { id: 'range-1', kind: 'range', on: true, title: THINGS, ...(rows.length ? { goods: rows } : {}) },
    ...(why.length ? [{ id: 'why-1', kind: 'why', on: true, title: { en: 'Good to know', vi: 'Nên biết' }, items: why } satisfies Section] : []),
  ]
  return { look, name: house.name, menu: [{ say: THINGS, to: '#range-1' }], home, item: [{ id: 'more', kind: 'range', on: true, way: 'wall', title: { en: 'More of it', vi: 'Xem thêm' }, ...(rows.length ? { goods: rows } : {}) }], foot: { ...(say ? { line: say } : {}), columns: links.length ? [{ title: own(house.name), links }] : [], ...(shop.seller ? { small: shop.seller } : {}) } }
}
