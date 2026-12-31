// origin: siso build. A list of goods as somebody narrowed it down: which makers, which prices, only what is here, in which order, and what
// they typed. All of it stands in the address, so a list can be sent to somebody and the way back leads to it. Pure: no page, no server.
export { found, matchBrands, matchShelves, search } from './search.ts'
import { offOf, type Product } from './goods.ts'

export const SORTS = ['', 'up', 'down', 'save'] as const
export type Sort = (typeof SORTS)[number]
export interface Ask { q: string; brand: string[]; group: string[]; /** "2000-5000" in cents, from and up to; an open end is left out. */ price: string; stock: boolean; sale: boolean; sort: Sort; /** So many are shown. */ n: number }
export const PAGE = 24, NOTHING: Ask = { q: '', brand: [], group: [], price: '', stock: false, sale: false, sort: '', n: PAGE }
const BAND = /^(\d{1,12})?-(\d{1,12})?$/

export function readAsk(from: URLSearchParams): Ask {
  const many = (name: string) => [...new Set(from.getAll(name).map((one) => one.slice(0, 120)).filter(Boolean))].slice(0, 40), price = from.get('price') ?? '', sort = from.get('sort') as Sort, n = Math.floor(Number(from.get('n')))
  return { q: (from.get('q') ?? '').replace(/\s+/g, ' ').trim().slice(0, 120), brand: many('brand'), group: many('group'), price: price !== '-' && BAND.test(price) ? price : '', stock: from.get('stock') === '1', sale: from.get('sale') === '1', sort: SORTS.includes(sort) ? sort : '', n: n > PAGE ? Math.min(2000, n) : PAGE }
}
/** The same as the end of an address: "?brand=Tide&stock=1", or nothing. */
export function writeAsk(ask: Ask): string {
  const to = new URLSearchParams()
  if (ask.q) to.set('q', ask.q); for (const one of ask.brand) to.append('brand', one); for (const one of ask.group) to.append('group', one)
  if (ask.price) to.set('price', ask.price); if (ask.stock) to.set('stock', '1'); if (ask.sale) to.set('sale', '1'); if (ask.sort) to.set('sort', ask.sort); if (ask.n > PAGE) to.set('n', String(ask.n))
  const text = to.toString(); return text ? `?${text}` : ''
}
/** One more choice, or one less. Whatever is chosen, the list begins at its top again. */
export function turned(ask: Ask, name: 'brand' | 'group' | 'price' | 'stock' | 'sale', value: string): Ask {
  const next = { ...ask, n: PAGE }
  if (name === 'price') return { ...next, price: ask.price === value ? '' : value }
  if (name === 'stock' || name === 'sale') return { ...next, [name]: !ask[name] }
  return { ...next, [name]: ask[name].includes(value) ? ask[name].filter((one) => one !== value) : [...ask[name], value] }
}
export const chosenIn = (ask: Ask) => ask.brand.length + ask.group.length + (ask.price ? 1 : 0) + (ask.stock ? 1 : 0) + (ask.sale ? 1 : 0)

const inBand = (price: number | null, band: string) => { const [, from, to] = BAND.exec(band) ?? []; return price !== null && price >= Number(from ?? 0) && (to === undefined || price < Number(to)) }
/** `but`: everything asked for, except this. So a choice says how many it would bring. */
export function sift(all: Product[], ask: Ask, topOf: (one: Product) => string, but?: 'brand' | 'group' | 'price' | 'stock' | 'sale'): Product[] {
  return all.filter((one) => (but === 'brand' || !ask.brand.length || (!!one.brand && ask.brand.includes(one.brand))) && (but === 'group' || !ask.group.length || ask.group.includes(topOf(one))) && (but === 'price' || !ask.price || inBand(one.price, ask.price)) && (but === 'stock' || !ask.stock || one.state === 'in') && (but === 'sale' || !ask.sale || offOf(one.price, one.was) > 0))
}
/** What nobody can buy now stands last, whatever the order. */
export function sorted(all: Product[], sort: Sort): Product[] {
  const by: Record<Sort, (a: Product, z: Product) => number> = { '': () => 0, up: (a, z) => (a.price ?? Infinity) - (z.price ?? Infinity) || 0, down: (a, z) => (z.price ?? -1) - (a.price ?? -1), save: (a, z) => offOf(z.price, z.was) - offOf(a.price, a.was) }, at = new Map(all.map((one, i) => [one, i])), gone = (one: Product) => (one.state === 'out' ? 1 : 0)
  return [...all].sort((a, z) => gone(a) - gone(z) || by[sort](a, z) || at.get(a)! - at.get(z)!)
}

export interface Band { id: string; from: number; to?: number; n: number }
/** Up to four spans of price with round ends, about as many goods in each, in whatever money the house has. */
export function bandsOf(all: Product[]): Band[] {
  const prices = all.flatMap((one) => (one.price === null ? [] : [one.price])).sort((a, z) => a - z), low = prices[0], high = prices.at(-1)
  if (low === undefined || high === undefined || prices.length < 4 || low === high) return []
  const round: number[] = []
  for (let ten = 1; ten <= high; ten *= 10) for (const one of [1, 2, 5]) if (one * ten > low && one * ten <= high) round.push(one * ten)
  const cuts = [...new Set([1, 2, 3].map((part) => prices[Math.floor((part * prices.length) / 4)]!).flatMap((want) => { const near = [...round].sort((a, z) => Math.abs(Math.log(a / want)) - Math.abs(Math.log(z / want)))[0]; return near === undefined ? [] : [near] }))].sort((a, z) => a - z)
  const spans = [0, ...cuts].map((from, i) => ({ from, to: cuts[i] })).map(({ from, to }) => ({ id: `${from || ''}-${to ?? ''}`, from, ...(to === undefined ? {} : { to }), n: prices.filter((one) => one >= from && (to === undefined || one < to)).length })).filter((one) => one.n)
  return spans.length > 1 ? spans : []
}
