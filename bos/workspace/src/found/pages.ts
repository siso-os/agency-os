// origin: siso build. Every page of the shop somebody could find, and what is wrong with it. Worked out from the shop itself: nothing is fetched, nobody visits.
// Pure: what puts a thing right is in `mend.ts`.
import { fold } from '../base/fold.ts'
import type { Heading, Lang, Leaf, Site } from '../base/model.ts'
import { MOST_BYTES } from '../goods-pics/shrink.ts'
import type { World } from '../base/line.ts'
import { goodsIn, slugOf, type Goods, type Product } from '../shop/goods.ts'
import { readShop, said, type Shopfront } from '../shop/settings.ts'
import { mentionsOf } from '../docs/door.ts'
import { MAIN as BASE, mainShop } from '../shop/shops.ts'
import { leafPath, leavesIn, saidIn, shotsIn, wordsFor, type Shown } from './leaf.ts'

export { BASE }
export type PageKind = 'home' | 'thing' | 'shelf' | 'words'
/** What is wrong, and with what: `ref` is the picture, the thing or the block it is about. */
export type Wrong = { is: 'about' } | { is: 'title'; like: string } | { is: 'words'; ref: string; doc: string; block: string; says: string } | { is: 'out'; name: string; scene: string; spot: string; ref: string } | { is: 'alone' } | { is: 'heavy'; ref: string; bytes: number }
export interface Page { id: string; kind: PageKind; name: string; /** After the shop's own address, without a language. */ path: string; picture?: string; /** When its words or its thing were last worked on. */ at: number; wrong: Wrong[] }
export interface Stand { site: Site; set: Shopfront; goods: Goods; langs: Lang[]; lang: Lang; leaves: Shown[]; headings: Map<string, Heading> }
export function standIn(here: World): Stand | undefined {
  const site = mainShop(here), house = here.one('house', 'house'); if (!site || !house) return
  const set = readShop(site.shop), langs: Lang[] = set.langs?.length ? set.langs : [house.lang]
  return { site, set, goods: goodsIn(here, set), langs, lang: langs[0]!, leaves: leavesIn(here), headings: new Map(here.all('heading').map((one) => [one.id, one])) }
}
export const thingPath = (one: Pick<Product, 'slug' | 'id'>) => `products/${one.slug}/${encodeURIComponent(one.id)}`
export const shelfPath = (one: { slug: string; id: string }) => `collections/${one.slug}/${encodeURIComponent(one.id)}`
/** The title a page has for whoever looks for it. */
export const titleOf = (heading: Heading | undefined, lang: Lang, name: string) => heading?.title?.[lang]?.trim() || name
const bytesIn = (here: World, ref: string): number => (ref.startsWith('kept:') ? here.one('file', ref.slice(5))?.size ?? 0 : ref.startsWith('data:') ? Math.round((ref.length - ref.indexOf(',')) * .75) : 0)
export function pagesIn(here: World, stand = standIn(here)): Page[] {
  if (!stand) return []
  const { set, goods, lang, leaves, headings } = stand, heavy = (refs: readonly string[]): Wrong[] => refs.flatMap((ref) => { const bytes = bytesIn(here, ref); return bytes > MOST_BYTES ? [{ is: 'heavy' as const, ref, bytes }] : [] })
  const rows = (one: Product) => one.variants.flatMap((each) => here.one('row', each.id) ?? []), about = (id: string) => !!said(headings.get(id)?.about, lang)
  const house = here.one('house', 'house')!, out: Page[] = [{ id: 'home', kind: 'home', name: said(set.title, lang) || said(set.tagline, lang) || house.name, path: '', ...(set.cover ? { picture: set.cover } : {}), at: stand.site.at,
    wrong: [...(said(set.line, lang) || house.line?.trim() || about('home') ? [] : [{ is: 'about' as const }]), ...soldOut(stand), ...heavy([...(set.cover ? [set.cover] : []), ...(set.scenes ?? []).filter((one) => !one.off).flatMap((one) => one.picture ?? [])])] }]
  for (const one of goods.products) out.push({ id: `p:${one.id}`, kind: 'thing', name: one.name, path: thingPath(one), ...(one.photos[0] ? { picture: one.photos[0] } : {}), at: Math.max(0, ...rows(one).map((row) => row.at)), wrong: [...(one.words.trim() || about(`p:${one.id}`) ? [] : [{ is: 'about' as const }]), ...heavy(one.photos)] })
  for (const one of goods.groups) out.push({ id: `c:${one.id}`, kind: 'shelf', name: one.name, path: shelfPath(one), at: 0, wrong: [] })
  const spoken = new Set(leaves.flatMap((one) => Object.values(one.said).flatMap((each) => mentionsOf(each!.body))))
  const linked = new Set((set.links ?? []).map((one) => one.href.replace(/[?#].*$/, '')))
  for (const one of leaves) {
    const is = saidIn(one, lang), docs = here.one('leaf', one.id)!.docs, reached = one.foot || Object.values(docs).some((id) => spoken.has(`doc:${id}`)) || stand.langs.some((each, n) => linked.has(`${BASE}/${n ? `${each}/` : ''}${leafPath(one.slug)}`)), shots = Object.entries(one.said).flatMap(([at, each]) => shotsIn(each!.body).map((shot) => ({ shot, doc: docs[at as Lang]!, words: each! })))
    out.push({ id: `r:${one.id}`, kind: 'words', name: is.title, path: leafPath(one.slug), ...(shots[0] ? { picture: shots[0].shot.url } : {}), at: is.at,
      wrong: [...(is.about || about(`r:${one.id}`) ? [] : [{ is: 'about' as const }]), ...shots.filter(({ shot }) => !shot.words).map(({ shot, doc, words }) => ({ is: 'words' as const, ref: shot.url, doc, block: shot.block, says: wordsFor(here, words.body, shot, words.title) })), ...(reached ? [] : [{ is: 'alone' as const }]), ...heavy([...new Set(shots.map(({ shot }) => shot.url))])] })
  }
  // The first page of a title keeps it; every other one has to say what tells it apart.
  const titles = new Map<string, string>()
  for (const one of out) { const title = titleOf(headings.get(one.id), lang, one.name), at = fold(title), had = titles.get(at); if (had === undefined) titles.set(at, title); else one.wrong.push({ is: 'title', like: title }) }
  return out
}
/** What stands in a room at the top of the first page and nobody can buy. */
function soldOut({ set, goods, lang }: Stand): Wrong[] {
  if (set.home?.some((one) => one.id === 'rooms' && one.off)) return []
  return (set.scenes ?? []).filter((one) => !one.off).flatMap((scene) => {
    const first = scene.sets?.[0]?.with; if (!first) return []
    return scene.spots.flatMap((spot): Wrong[] => { const ref = first[spot.id], one = ref ? goods.of.get(ref) : undefined, its = one?.variants.find((each) => each.id === ref); return one && its?.state === 'out' ? [{ is: 'out', name: [one.name, its.label].filter(Boolean).join(', ') || said(spot.name, lang), scene: scene.id, spot: spot.id, ref: ref! }] : [] })
  })
}
export const isReady = (one: Page) => !one.wrong.length
/** Does an address answer? The shop's own pages are looked up; what belongs to the house beside the shop does. */
export const answersIn = (here: World): (path: string) => boolean => {
  // A list of a thousand addresses is judged one by one, each in the store as it is then: the goods are worked out again only where something of them changed.
  const parts = (['row', 'table', 'site', 'house', 'leaf', 'doc'] as const).map((of) => here.all(of) as object), had = known.get(parts[0]!)
  if (had && parts.every((one, n) => one === had.parts[n])) return had.answers
  const answers = answering(standIn(here)); known.set(parts[0]!, { parts, answers }); return answers
}
const known = new WeakMap<object, { parts: object[]; answers: (path: string) => boolean }>()
function answering(stand: Stand | undefined): (path: string) => boolean {
  return (path) => {
    const page = path.split(/[?#]/)[0]!, parts = page.split('/').filter(Boolean).map((one) => { try { return decodeURIComponent(one) } catch { return one } })
    if (!parts.length || /^(assets|api|app|in|mcp|o|out|p|r|t)$/.test(parts[0]!) || page === '/index.html') return true
    if (parts[0] !== 's' || !stand?.site.on) return false
    const rest = parts.slice(stand.langs.slice(1).some((one) => one === parts[1]) ? 2 : 1), [what, name, id = ''] = rest, long = rest.length
    if (!long) return true
    if (what === 'products') return long === 3 && (stand.goods.of.has(id) || stand.goods.byId.has(id) || stand.goods.of.has(stand.goods.led.get(id) ?? ''))
    if (what === 'collections') return (long === 2 && name === 'all') || (long === 3 && stand.goods.groupBy.has(id))
    if (what === 'read') return long === 2 && stand.leaves.some((one) => one.slug === name)
    return long === 1 && ['search', 'cart', 'checkout', 'sitemap.xml', 'feed.xml'].includes(what!)
  }
}
/** Which page an address in a file is about. */
export function pageAt(pages: readonly Page[], address: string, langs: readonly Lang[]): string | undefined {
  let path: string; try { path = new URL(address, 'https://own.invalid').pathname } catch { return }
  const parts = path.replace(/^\/s(\/|$)/, '').split('/').filter(Boolean); if (langs.slice(1).some((one) => one === parts[0])) parts.shift()
  const said = parts.map((one) => { try { return decodeURIComponent(one) } catch { return one } }), id = said[2]
  return !said.length ? 'home' : said[0] === 'products' && id ? pages.find((one) => one.id === `p:${id}`)?.id : said[0] === 'collections' && id ? pages.find((one) => one.id === `c:${id}`)?.id : pages.find((one) => one.path === said.join('/'))?.id
}
/** One sentence about a thing out of what is written down of it, and nothing else. */
export function plainAbout(one: Product, shelf?: string): string {
  const facts = one.facts.filter((each) => each.value !== '✓').slice(0, 4).map((each) => `${each.label.toLowerCase()} ${each.value}`), head = [one.name, one.brand && !fold(one.name).includes(fold(one.brand)) ? one.brand : '', shelf && !fold(one.name).includes(fold(shelf)) ? shelf.toLowerCase() : ''].filter(Boolean).join(', ')
  return facts.length ? `${head}: ${facts.join(', ')}.` : ''
}
/** What tells one of two things of the same name apart: whose it is, a fact the other does not share, its shelf, its code. */
export function ownTitle(one: Product, others: readonly Product[], shelf?: string): string {
  const free = (more: string | null | undefined) => { const title = more?.trim() ? `${one.name}, ${more.trim()}` : ''; return title && !others.some((each) => each.id !== one.id && fold(titleLike(each, one, more!)) === fold(title)) ? title : undefined }
  return free(one.brand) ?? one.facts.filter((each) => each.value !== '✓').map((each) => free(each.value)).find(Boolean) ?? free(shelf) ?? free(one.variants[0]?.code) ?? `${one.name} ${slugOf(one.id)}`
}
const titleLike = (other: Product, one: Product, more: string) => (fold(other.name) === fold(one.name) && (other.brand === more || other.facts.some((each) => each.value === more)) ? `${one.name}, ${more}` : other.name)
export const leafOf = (here: World, page: Pick<Page, 'id'>): Leaf | undefined => (page.id.startsWith('r:') ? here.one('leaf', page.id.slice(2)) : undefined)

const ASKED = /^(home|[pcr]-.{1,120})\.(en|vi)(?:\.([\w-]{1,80}))?\.jpg$/
/** What the picture of a page is called, for when it is shared (`shared.ts`). Without its mark: the one of today. */
export const cardName = (lang: Lang, id: string, mark?: string) => `${id === 'home' ? id : `${id[0]}-${encodeURIComponent(id.slice(2))}`}.${lang}${mark ? `.${mark}` : ''}.jpg`
export function readName(name: string): { id: string; lang: Lang; mark?: string } | undefined {
  const [, id, lang, mark] = ASKED.exec(name) ?? []
  return id && lang ? { id: id === 'home' ? id : `${id[0]}:${id.slice(2)}`, lang: lang as Lang, ...(mark ? { mark } : {}) } : undefined
}
