// Build single-hop redirects from addresses in the old shop and pages in this one.
// Only the reviewed paths need to be kept. The old merchant's catalogue stays in the browser.
import { leafPath } from '../found/leaf.ts'
import { shelfPath, thingPath } from '../found/pages.ts'
import { slugOf, type Goods, type Group } from './goods.ts'

type Source = 'products' | 'collections' | 'pages'
type Counts = Record<string, number>
export type OldUrls = Record<Source, string[]>
export interface Holdings {
  products?: Record<string, { type?: string; vendor?: string }>
  collections?: Record<string, { count: number; types?: Counts; vendors?: Counts }>
}
type Rule = 'product' | 'shelf' | 'brand' | 'directory' | 'both' | 'page' | 'type' | 'group' | 'vendor' | 'near' | 'all' | 'search'
export interface Redirect { from: string; to: string; rule: Rule; confidence: 'high' | 'medium' | 'low'; status: 301 }
const kinds = ['products', 'collections', 'pages'] as const
const all = '/collections/all'
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const prefix = (part: string) => /^(products?|shop)$/.test(part) ? 'products' : /^(collections?|product-category|category|brands?)$/.test(part) ? 'collections' : 'pages'
export function oldPath(value: string, kind?: Source) {
  const s = value.trim()
  if (!s || s.length > 1024 || /[\s\\<>"{}*]/.test(s) || s.startsWith('//')) return
  try {
    const path = /^https?:\/\//i.test(s) ? new URL(s).pathname : s.startsWith('/') ? s.split(/[?#]/)[0]! : kind ? '/' + kind + '/' + s : ''
    const from = path.replace(/\/+$/, '')
    if (!from.startsWith('/') || from.includes('//')) return
    const parts = from.slice(1).split('/').map(part => decodeURIComponent(part))
    if (parts.some(part => !/^[\p{L}\p{M}\p{N}._-]+$/u.test(part) || part === '.' || part === '..')) return
    return '/' + parts.map(encodeURIComponent).join('/')
  } catch { return }
}
export function oldUrls(input: unknown): OldUrls {
  const urls: OldUrls = { products: [], collections: [], pages: [] }
  if (Array.isArray(input)) {
    for (const value of input) {
      if (typeof value !== 'string') throw new Error('address')
      const path = oldPath(value)
      if (!path) { if (/^(https?:\/\/[^/]+)?\/?$/.test(value)) continue; throw new Error('address') }
      urls[prefix(path.split('/')[1]!)].push(path)
    }
  } else if (object(input)) {
    for (const kind of kinds) {
      const list = input[kind] ?? []
      if (!Array.isArray(list)) throw new Error('list')
      for (const value of list) {
        const path = typeof value === 'string' && oldPath(value, kind)
        if (!path) throw new Error('address')
        urls[kind].push(path)
      }
    }
  }
  if (!kinds.some(kind => urls[kind].length)) throw new Error('empty')
  return urls
}
export function oldHoldings(value: unknown): Holdings {
  if (!object(value)) throw new Error('holdings')
  for (const kind of ['products', 'collections']) {
    const rows = value[kind] ?? {}
    if (!object(rows)) throw new Error('rows')
    for (const row of Object.values(rows)) {
      if (!object(row)) throw new Error('row')
      if (kind === 'products') {
        if ([row.type, row.vendor].some(name => name != null && typeof name !== 'string')) throw new Error('name')
      } else {
        const count = row.count
        if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) throw new Error('count')
        for (const counts of [row.types ?? {}, row.vendors ?? {}]) {
          if (!object(counts)) throw new Error('counts')
          let total = 0
          for (const n of Object.values(counts)) {
            if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0 || (total += n) > count) throw new Error('count')
          }
        }
      }
    }
  }
  return value as Holdings
}

const unique = <T>(items: T[], name: (one: T) => string) => {
  const map = new Map<string, T | undefined>()
  for (const item of items) { const key = name(item); map.set(key, map.has(key) ? undefined : item) }
  return map
}
const byBrand = (path: string, brand: string) => path + '?brand=' + encodeURIComponent(brand)
const shelf = (group: Group) => '/' + shelfPath(group)
const top = (goods: Goods, group: Group) => goods.groupBy.get(group.parent ?? '') ?? group
const held = <T>(counts: Counts, map: (name: string) => T | undefined, threshold: number) => {
  const total = new Map<T, number>()
  for (const [name, n] of Object.entries(counts)) { const item = map(name); if (item) total.set(item, (total.get(item) ?? 0) + n) }
  const [a, b] = [...total].sort((a, b) => b[1] - a[1])
  return a && a[1] >= threshold && a[1] !== b?.[1] ? a[0] : undefined
}

export function moveShop(goods: Goods, leaves: { slug: string }[], urls: OldUrls, holdings: Holdings = {}): Redirect[] {
  const products = unique(goods.products, p => p.slug), groups = unique(goods.groups, g => g.slug)
  const names = [...new Set(goods.products.flatMap(p => p.brand && p.brand.length <= 120 ? [p.brand] : []))]
  const brands = unique(names, slugOf), pages = new Set(leaves.map(page => page.slug))
  const types = (name: string) => groups.get(slugOf(name)), vendors = (name: string) => brands.get(slugOf(name))
  const live = new Set(['/cart','/search','/ask','/quote','/checkout','/brands',all, ...goods.products.map(p => '/' + thingPath(p)),
    ...goods.groups.map(shelf), ...leaves.map(p => '/' + leafPath(p.slug))])
  const rows = new Map<string, Redirect>()
  for (const kind of kinds) for (const from of urls[kind]) {
    if (rows.has(from) || live.has(from) || oldPath(from) !== from) continue
    const slug = decodeURIComponent(from.split('/').at(-1)!).replace(/\.html?$/i, '')
    const choose = (to: string, rule: Rule, confidence: Redirect['confidence'] = 'high') => {
      if (from !== to && (live.has(to.split('?')[0]!) && (goods.products.length || !to.startsWith('/collections/'))))
        rows.set(from, { from, to, rule, confidence, status: 301 })
    }
    if (kind === 'pages') {
      if (pages.has(slug)) choose('/' + leafPath(slug), 'page')
      else {
        const near = [...pages].filter(name => name.split('-').some(word => word.length > 2 && slug.split('-').includes(word)))
        if (near.length === 1) choose('/' + leafPath(near[0]!), 'page', 'medium')
        else choose('/search?q=' + encodeURIComponent(slug.replaceAll('-', ' ')), 'search', 'low')
      }
      continue
    }
    if (kind === 'products') {
      const p = products.get(slug), data = holdings.products?.[slug]
      const group = data?.type && types(data.type), brand = data?.vendor && vendors(data.vendor)
      if (p) choose('/' + thingPath(p), 'product')
      else if (group) choose(shelf(group), 'type', 'medium')
      else if (brand) choose(byBrand(all, brand), 'vendor', 'medium')
    } else {
      const group = groups.get(slug), brand = brands.get(slug)
      if (group) choose(shelf(group), 'shelf')
      else if (brand) choose(byBrand(all, brand), 'brand')
      else if (names.length && /^(curated-|all-)?brands$/.test(slug)) choose('/brands', 'directory')
      // Split left to right so a long brand suffix wins over its last word.
      for (let i = slug.indexOf('-'); i > 0 && !rows.has(from); i = slug.indexOf('-', i + 1)) {
        const g = groups.get(slug.slice(0, i)), b = brands.get(slug.slice(i + 1))
        if (g && b && g.products.some(id => goods.byId.get(id)?.brand === b)) choose(byBrand(shelf(g), b), 'both')
      }
      if (rows.has(from)) continue
      const data = holdings.collections?.[slug]
      if (data?.count) {
        const type = held(data.types ?? {}, types, data.count * .8)
        const parent = held(data.types ?? {}, name => { const g = types(name); return g && top(goods, g) }, data.count * .5)
        const vendor = held(data.vendors ?? {}, vendors, data.count * .8)
        if (type) choose(shelf(type), 'type', 'medium')
        else if (parent) choose(shelf(parent), 'group', 'medium')
        else if (vendor) choose(byBrand(all, vendor), 'vendor', 'medium')
      } else {
        const first = slug.split('-')[0]!
        const nearby = new Set(goods.groups.filter(g => g.slug.split('-')[0] === first).map(g => top(goods, g)))
        if (nearby.size === 1) choose(shelf([...nearby][0]!), 'near', 'low')
        else {
          const b = brands.get(slug.replace(/^brand-/, ''))
          if (b) choose(byBrand(all, b), 'vendor', 'medium')
        }
      }
    }
    if (!rows.has(from)) choose(goods.products.length ? all : '/search?q=' + encodeURIComponent(slug), goods.products.length ? 'all' : 'search', 'low')
  }
  return [...rows.values()]
}

export const exportMoves = (rows: Redirect[], caddy: boolean) => rows.flatMap(({ from, to }) =>
  [from, from + '/'].map(path => (caddy ? 'redir ' : '') + path + ' ' + to + ' 301')).join('\n') + '\n'
