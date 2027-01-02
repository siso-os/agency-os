// origin: a partner's screen, taken over as code and set on the box.
// What is left, as somebody reads it out to a customer: one card a product, and one for all sizes of the same thing. And what stands in the online
// shop, what does not, and the one reason that keeps it out.
import type { Box } from '../base/box.ts'
import { canSell, mayStand, type Thing } from './list.ts'
import type { Halt } from './ready.ts'

export interface Card { id: string; name: string; /** The one whose picture and code it shows. */ first: Thing; all: Thing[]; /** The lowest price of those that can be sold, else of any. */ cents?: number; /** They do not all cost the same. */ from?: true; here: boolean }
/** What the names of a family begin with, all of them: the family's own word is often only a key. */
export function nameOfAll(all: readonly Thing[]): string {
  const [first, ...rest] = all.map((one) => one.name.split(/\s+/)); let n = 0
  while (n < first!.length && rest.every((words) => words[n] === first![n])) n += 1
  const same = first!.slice(0, n).join(' ').replace(/[\s,;:·(/-]+$/, '')
  return same || first!.join(' ').split(/,\s/)[0]!
}
/** What sets one of a family apart, under a head that says the rest already. */
export function apart(name: string, head: string): string {
  const own = name.startsWith(head) ? name.slice(head.length).replace(/^[\s,;:·/-]+/, '') : ''
  return own ? own[0]!.toLocaleUpperCase() + own.slice(1) : name
}
export interface ColourPhotoView {
  primary?: string
  gallery: readonly string[]
  /** True when this colour owns at least one picture of its own. */
  owned: boolean
  /** True when this colour has no picture of its own and falls back to the family lead picture. */
  fallback: boolean
}
export type ColourStockSignal = 'own' | 'supplier' | 'ask' | 'out' | 'uncounted'
export interface ColourAvailability {
  signal: ColourStockSignal
  /** True when available now (own stock or dedicated supplier stock; never true for shared multi-colour lines). */
  available: boolean
  ownLevel?: number
  ownFree?: number
  /** Supplier stock count only when dedicated to this colour and visible (never invented for shared lines). */
  supplierQty?: number
  supplierMatched: boolean
  /** True when supplier stock is shared across colours (`several`): must ask, never invent a per-colour count. */
  supplierAsk: boolean
  supplierStale: boolean
}
export interface FamilyColourSummary {
  total: number
  pictured: number
  fallback: number
  missingPhoto: number
  inStock: number
  ownStock: number
  supplierStock: number
  ask: number
  out: number
  uncounted: number
  matched: number
}

/** First available photo across a product family, used as a clearly marked fallback when a colour has no photo yet. */
export const familyLeadPhoto = (members: readonly Thing[]): string | undefined =>
  members.find((one) => one.pictures.length > 0)?.pictures[0]

/** Per-colour gallery, falling back to the family lead photo only when this colour has none yet. */
export function colourPhotoOf(one: Thing, members: readonly Thing[]): ColourPhotoView {
  if (one.pictures.length > 0) return { primary: one.pictures[0], gallery: one.pictures, owned: true, fallback: false }
  const lead = familyLeadPhoto(members)
  return lead ? { primary: lead, gallery: [lead], owned: false, fallback: true } : { gallery: [], owned: false, fallback: false }
}

/** Per-colour stock and supplier availability signal, preserving `#2474` shared-line (`several`) uncertainty. */
export function colourAvailabilityOf(one: Thing): ColourAvailability {
  const t = one.theirs
  const ownCount = one.free ?? one.level
  const hasOwn = ownCount !== undefined && ownCount > 0
  const supplierMatched = !!t && (t.hidden ? (t.orderable || !!t.ask || !!t.stale) : (t.offers.length > 0 || t.orderable || !!t.ask || t.staleOnly))
  const supplierAsk = !!t?.ask && !t.orderable
  const supplierStale = !!t && (t.hidden ? !!t.stale && !t.orderable : t.staleOnly)
  const supplierQty = t && !t.hidden && t.orderable && !t.ask ? t.qty : undefined
  const base = {
    ...(one.level !== undefined ? { ownLevel: one.level } : {}),
    ...(one.free !== undefined ? { ownFree: one.free } : {}),
    ...(supplierQty !== undefined ? { supplierQty } : {}),
    supplierMatched,
    supplierAsk,
    supplierStale,
  }
  if (hasOwn) return { ...base, signal: 'own', available: true }
  if (t?.orderable) return { ...base, signal: 'supplier', available: true }
  if (supplierAsk) return { ...base, signal: 'ask', available: false }
  if (one.state === 'out' || (ownCount !== undefined && ownCount <= 0)) return { ...base, signal: 'out', available: false }
  return { ...base, signal: 'uncounted', available: false }
}

/** Family-level pictured, stock, and supplier-match counts across colour siblings. */
export function familyColourSummary(members: readonly Thing[]): FamilyColourSummary {
  const out: FamilyColourSummary = { total: members.length, pictured: 0, fallback: 0, missingPhoto: 0, inStock: 0, ownStock: 0, supplierStock: 0, ask: 0, out: 0, uncounted: 0, matched: 0 }
  for (const one of members) {
    const pic = colourPhotoOf(one, members)
    if (pic.owned) out.pictured += 1
    else if (pic.fallback) out.fallback += 1
    else out.missingPhoto += 1
    const avail = colourAvailabilityOf(one)
    if (avail.supplierMatched) out.matched += 1
    if (avail.available) out.inStock += 1
    if (avail.signal === 'own') out.ownStock += 1
    else if (avail.signal === 'supplier') out.supplierStock += 1
    else if (avail.signal === 'ask') out.ask += 1
    else if (avail.signal === 'out') out.out += 1
    else out.uncounted += 1
  }
  return out
}

/** Short per-colour availability line for cards and phone rows (e.g. "Đỏ: sẵn · Đen: hết"). */
export function colourStates(members: readonly Thing[], label: { here: string; out: string; ask: string }, max = 4): string {
  const head = nameOfAll(members)
  const shown = members.slice(0, max).map((one) => {
    const { signal } = colourAvailabilityOf(one)
    const st = signal === 'own' || signal === 'supplier' ? label.here : signal === 'out' ? label.out : label.ask
    return `${apart(one.name, head)}: ${st}`
  })
  return members.length > max ? `${shown.join(' · ')} …` : shown.join(' · ')
}
/** Things of one family stand together, where the first of them stood. */
export function cardsOf(things: Thing[]): Card[] {
  const heaps = new Map<string, Thing[]>()
  for (const one of things) { const key = one.family ? JSON.stringify([one.table.id,one.family]) : one.id; heaps.set(key, [...(heaps.get(key) ?? []), one]) }
  return [...heaps].map(([key, all]) => {
    const can = all.filter(canSell), prices = (can.length ? can : all).flatMap((one) => (one.price === undefined ? [] : [one.price])), first = all.find((one) => one.pictures.length) ?? all[0]!
    return { id: key, name: all.length > 1 ? nameOfAll(all) : first.name, first, all, ...(prices.length ? { cents: Math.min(...prices) } : {}), ...(new Set(prices).size > 1 ? { from: true as const } : {}), here: can.length > 0 }
  })
}

/** `off`: nothing is missing, nobody put it there. */
export type Out = Halt | 'off'
export const outOf = (one: Thing): Out[] => (one.halts.length ? one.halts : one.online ? [] : ['off'])
/** What would sell first, on top: whoever waits for it, then what it brought in a month, then what lies here, then what lacks least. */
export function bySale(waits: ReadonlyMap<string, number> = new Map()): (a: Thing, z: Thing) => number {
  const brings = (one: Thing) => (one.item?.pace ?? 0) * (one.price ?? 0), here = (one: Thing) => ((one.free ?? 0) > 0 ? 1 : 0)
  return (a, z) => (waits.get(z.id) ?? 0) - (waits.get(a.id) ?? 0) || brings(z) - brings(a) || (z.item?.pace ?? 0) - (a.item?.pace ?? 0) || here(z) - here(a) || a.halts.length - z.halts.length
}
export interface Shelf { on: Thing[]; out: { why: Out; things: Thing[] }[]; off: number }
export function shelfOf(things: Thing[], order?: (a: Thing, z: Thing) => number): Shelf {
  const heaps = new Map<Out, Thing[]>(), on: Thing[] = []; let off = 0
  for (const one of things) { const why = outOf(one); if (!why.length) { on.push(one); continue } off += 1; for (const each of why) heaps.set(each, [...(heaps.get(each) ?? []), one]) }
  // What is ready comes first, then a price that is a slip; the rest in the order the table is filled in.
  const FIRST: Out[] = ['off', 'under', 'name', 'price', 'picture'], all = [...FIRST.filter((one) => heaps.has(one)), ...[...heaps.keys()].filter((one) => !FIRST.includes(one))]
  return { on, off, out: all.map((why) => ({ why, things: order ? heaps.get(why)!.sort(order) : heaps.get(why)! })) }
}
/** Shown there, or taken off, as one step. What is not ready is not put there; one whose table has no such column cannot be taken off. */
export function showThere(box: Box, some: Thing[], on: boolean): number {
  let n = 0
  box.together(() => { for (const one of some) { const row = box.one('row', one.id), field = one.table.sell!.online; if (!row || row.bin || !field || (on && !mayStand(one)) || !!row.values[field] === on) continue; box.patch('row', row.id, { values: { ...row.values, [field]: on || undefined }, stood: true, at: Date.now(), by: box.me }); n += 1 } })
  return n
}

export interface VariantGroup {
  key:string
  members:Thing[]
  name:string
  first:Thing
  open:boolean
  stock?:number
  low?:number
  high?:number
}
/** Collapse before paging, so the first and last variant never land in separate groups. */
export function variantRows(things:Thing[],open:ReadonlySet<string>):(Thing|VariantGroup)[] {
  const rows:(Thing|VariantGroup)[]=[]
  for(const card of cardsOf(things)) {
    if(card.all.length===1) { rows.push(card.first); continue }
    const prices=card.all.flatMap(o=>o.price===undefined?[]:[o.price])
    const known=card.all.every(o=>o.level!==undefined)
    rows.push({key:card.id,name:card.name,members:card.all,first:card.first,open:open.has(card.id),
      ...(known?{stock:card.all.reduce((n,o)=>n+o.level!,0)}:{}),
      ...(prices.length?{low:Math.min(...prices),high:Math.max(...prices)}:{})})
    if(open.has(card.id)) rows.push(...card.all)
  }
  return rows
}
/** Every variant that stands under an open product, with all of that product's variants. */
export const expandedMembers=(rows:(Thing|VariantGroup)[]):ReadonlyMap<string,Thing[]>=>new Map(rows.flatMap(row=>'members' in row && row.open?row.members.map(o=>[o.id,row.members] as const):[]))
