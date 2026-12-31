// origin: siso build. The shops of one house. Goods, stock, orders and customers are the same for all of them; each has its own name, looks, ways
// to pay and the shelves it sells from. The main one stands at "/s/", a further one at "/shops/<slug>/", and any of them may have an address
// of its own on the web, where nothing but the shop answers.
import type { World } from '../base/line.ts'
import type { House, Lang, Site } from '../base/model.ts'
import { fold } from '../base/fold.ts'
import { said, type Shopfront } from './settings.ts'

type Here = Pick<World, 'all'>
export const MAIN = '/s', MORE = '/shops'
/** Every shop, the main one first. */
export const shopsOf = (here: Here): Site[] => here.all('site').filter((one) => one.kind === 'shop').sort((a, z) => (a.shop?.slug ?? '').localeCompare(z.shop?.slug ?? '', 'en'))
export const mainShop = (here: Here): Site | undefined => here.all('site').find((one) => one.kind === 'shop' && !one.shop?.slug)
/** The shop an order came through, or the main one when nothing is said of it. */
export const shopOf = (here: Here, id?: string): Site | undefined => (id && here.all('site').find((one) => one.kind === 'shop' && one.id === id)) || mainShop(here)
/** Where it stands at the address of the house, without a stroke at the end. */
export const pathOf = (site: Pick<Site, 'shop'> | undefined): string => (site?.shop?.slug ? `${MORE}/${site.shop.slug}` : MAIN)
/** Which shop an address of the house belongs to, and what follows its beginning. */
export function shopAt(here: Here, pathname: string): { site?: Site; base: string; path: string } | undefined {
  if (pathname === MAIN || pathname.startsWith(`${MAIN}/`)) { const site = mainShop(here); return { ...(site ? { site } : {}), base: MAIN, path: pathname.slice(MAIN.length) } }
  const [, slug] = /^\/shops\/([a-z0-9-]+)(?=\/|$)/.exec(pathname) ?? []; if (!slug) return
  const site = shopsOf(here).find((one) => one.shop?.slug === slug), base = `${MORE}/${slug}`
  return { ...(site ? { site } : {}), base, path: pathname.slice(base.length) }
}

/** An address as somebody types it ("https://www.Shop.example/"), as it is kept ("shop.example"). Nothing when it is none. */
export function hostSaid(typed: string): string | undefined {
  const text = typed.trim().replace(/^[a-z]+:\/\//i, ''); if (!text || !URL.canParse(`https://${text}`)) return
  const host = new URL(`https://${text}`).hostname.replace(/^www\./, '').replace(/\.$/, '')
  return /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])$/.test(host) ? host : undefined
}
const bare = (host: string) => host.toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '')
/** The shop whose own address this is. Only one that was seen to lead here counts, and never the address the house itself works at. */
export function atHost(here: Here, host: string, house?: string): Site | undefined {
  const at = bare(host); if (!at || (house && at === bare(house))) return
  return here.all('site').find((one) => one.kind === 'shop' && one.shop?.hostAt !== undefined && one.shop.host === at)
}
/** Its pages for whoever is sent there: its own address, or the one of the house. No stroke at the end. */
export const webOf = (site: Site | undefined, address: string | undefined): string | undefined => (site?.shop?.host && site.shop.hostAt ? `https://${site.shop.host}` : address && `${address.replace(/\/+$/, '')}${pathOf(site)}`)
/** An address of the house that leads into a shop with one of its own: there. */
export function awayOf(here: Here, to: string): string | undefined {
  const at = shopAt(here, to.split(/[?#]/)[0]!), set = at?.site?.shop
  return at && set?.host && set.hostAt ? `https://${set.host}${to.slice(at.base.length) || '/'}` : undefined
}
/** The shop somebody wrote in from, or the main one. */
export const cameTo = (here: Here, thread: string): Site | undefined => shopsOf(here).find((one) => one.on && one.came?.[`thread/${thread}`]) ?? mainShop(here)

/** The house as this shop shows it: its own name and mark, where it has them. */
export const faceOf = <T extends Pick<House, 'name' | 'logo' | 'line' | 'icon'>>(house: T, set: Pick<Shopfront, 'name' | 'logo'> | undefined): T => {
  const name = set?.name?.trim(); if (!name) return house
  const { logo: _logo, line: _line, icon: _icon, ...rest } = house
  return { ...rest, name, ...(set?.logo ? { logo: set.logo } : {}) } as T
}
/** A short name for its address that no other shop has. */
export function slugFor(here: Here, name: string): string {
  const all = new Set(shopsOf(here).map((one) => one.shop?.slug)), own = fold(name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'shop'
  let n = 1, slug = own; while (all.has(slug)) slug = `${own}-${(n += 1)}`
  return slug
}
/** What a further shop begins with: how the house sells and is paid is the same until somebody changes it; what it wears is its own. */
const SAME = ['langs', 'areas', 'places', 'hours', 'ways', 'closes', 'pays', 'bank', 'scan', 'seller', 'asks', 'ahead', 'counts', 'back', 'ask', 'sizes', 'remembers', 'shelfNames'] as const
export const startsWith = (main: Shopfront | undefined): Shopfront => Object.fromEntries(SAME.flatMap((key) => (main?.[key] === undefined ? [] : [[key, main[key]]])))
/** The address of a website as somebody types it: also without what stands before it. */
export const webAt = (typed: string) => (/^\/(?!\/)/.test(typed) ? typed : `https://${typed.replace(/^(https?:)?\/\//i, '')}`)
/** Every page of the house's own website, by which one it is. Nothing where none is said, or where it is no address of a page. */
export function ownPages(shop: Shopfront | undefined, lang: Lang): { first: string; thing?: string; basket?: string; checkout?: string } | undefined {
  const own = shop?.own, first = said(own?.at, lang)
  if (!own || !/^(https:\/\/|\/(?!\/))[^\s"'<>]*$/i.test(first)) return undefined
  const after = (more: string | undefined) => (more?.trim() ? `${first.replace(/\/+$/, '')}/${more.trim().replace(/^\/+/, '')}` : undefined)
  return { first, thing: after(own.thing), basket: after(own.basket), checkout: after(own.checkout) }
}
