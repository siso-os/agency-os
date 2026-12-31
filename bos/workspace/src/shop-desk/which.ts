// origin: siso build. Which shop the page "Shop" is about. "shop/…" is the main one, "shop/of/<slug>/…" a further one.
import type { Box } from '../base/box.ts'
import type { House, Site } from '../base/model.ts'
import { go, to } from '../base/words.ts'
import { draftOf } from '../outside/sites.ts'
import { sells } from '../till/goods.ts'
import { mainShop, shopsOf, slugFor, startsWith, webOf } from '../shop/shops.ts'

export const readPath = (path: string[]): { slug?: string; rest: string[] } => (path[0] === 'of' && path[1] ? { slug: path[1], rest: path.slice(2) } : { rest: path })
export const toShop = (site: Pick<Site, 'shop'> | undefined, ...rest: string[]) => to('shop', ...(site?.shop?.slug ? ['of', site.shop.slug] : []), ...rest)
export const goShop = (site: Pick<Site, 'shop'> | undefined, ...rest: string[]) => go('shop', ...(site?.shop?.slug ? ['of', site.shop.slug] : []), ...rest)
/** The shop this page is about: one that is gone leads to the main one, and a main one nobody opened yet is there as it would be. */
export const siteAt = (box: Box, slug: string | undefined, held: Map<string, Site>): Site => (slug ? shopsOf(box).find((one) => one.shop?.slug === slug) : undefined) ?? mainShop(box) ?? held.get('shop') ?? held.set('shop', draftOf(box, 'shop')).get('shop')!
/** What a shop is called: its own name, or that of the house. */
export const calledOf = (site: Pick<Site, 'shop'>, house: Pick<House, 'name'>): string => site.shop?.name?.trim() || house.name
/** The shelves a shop can sell from: every group of the tables that sell, or the table where it has none. */
export function shelvesIn(box: Pick<Box, 'all'>): { id: string; name: string; of: string }[] {
  return box.all('table').filter(sells).sort((a, z) => a.order - z.order).flatMap((table) => {
    const field = table.fields.find((one) => one.id === table.sell!.group && one.type === 'choice')
    return field?.options?.length ? field.options.map((one) => ({ id: `${table.id}.${one.id}`, name: one.label, of: table.name })) : [{ id: table.id, name: table.name, of: table.name }]
  })
}
/** A further shop. It begins with how the main one sells and is paid, is shut, and shows only what was chosen. */
export function another(box: Box, { name, only }: { name: string; only?: string[] | undefined }): Site {
  const base = draftOf(box, 'shop'), slug = slugFor(box, name), id = `shop-${slug}`
  return box.put('site', { ...base, id: box.one('site', id) ? `${id}-${base.key.slice(0, 6)}` : id, on: false, shop: { ...startsWith(mainShop(box)?.shop), slug, name: name.trim(), ...(only?.length ? { only } : {}) } })
}
/** The orders that came through this one. One of a shop that is gone counts for the main one. */
export function orderedIn(box: Pick<Box, 'all'>, site: Site) {
  const more = new Set(shopsOf(box).flatMap((one) => (one.shop?.slug ? [one.id] : []))), its = (id: string | undefined) => (id && more.has(id) ? id : undefined)
  return box.all('order').filter((one) => its(one.placed?.shop) === (site.shop?.slug ? site.id : undefined))
}
/** Where a shop answers inside this workspace, where its owner is signed in, and not at an address of its own. */
export const insideOf = (site: Site, origin: string): string | undefined => { const { shop: { host: _host, ...rest } = {}, ...bare } = site; return site.on ? webOf({ ...bare, shop: rest }, origin) : undefined }
