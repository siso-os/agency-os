// origin: siso build. What stands in the shop, read from the tables that sell. There is no second list of goods: a price changed in the
// table is the price in the shop, and what the counter sold is gone here too. Pure: no page, no server.
import type { Field, House, Row, Table } from '../base/model.ts'
import { availability, type Decision, type Policy } from './availability.ts'
import { isColourFieldName, swatchForColour } from './colours.ts'
import { fold } from '../base/fold.ts'
import { homeOf, standOf, stockOf } from '../stock/stock.ts'
import { fromThem, supplierStockIndex, type SupplierStockIndex, type TheirOffer } from '../supply/theirs.ts'
import type { Box } from '../base/box.ts'
import { listed } from '../till/cuts.ts'
import { dealOn } from '../goods-prices/deals.ts'
import { heldBack } from '../goods/ready.ts'
import { sellable, shelfWord, type ShelfWord } from '../stock/word.ts'
import { setFree } from '../making/recipe.ts'
import { ownForSale, type OwnOne } from '../stock/own.ts'
import { goodOf, ownName, sells } from '../till/goods.ts'
import { minorDigits } from '@siso-blocks/bos'
import type { World } from '../base/line.ts'

/** `in`: it lies here. `order`: there is none, and more is coming and may be ordered ahead, or a supplier has it. `out`: neither. */
export type State = 'in' | 'order' | 'out'
export interface Variant { supply?: Decision; /** We have none, a supplier has it: it is sold and bought for the order (`supply/theirs.ts`). `n`: how many of it they have. */ theirs?: { n?: number }; id: string; label: string; code: string; price: number | null; was: number | null; state: State; /** How many can be had; nothing: nobody counts them. */ free?: number; /** There are some, and every one is kept for an order. */ kept?: true; /** Its first photo among those of the product, and its further ones. */ photoAt: number; more?: number[]; /** True when this variant has no own photo yet and falls back to the family lead photo. */ photoFallback?: true; /** Colour value when this product belongs to a colour family. */ colour?: string; /** Resolved swatch hex for the colour picker. */ swatch?: string; /** Light swatch flag so borders stay crisp on light surfaces. */ swatchLight?: true; tax: string; /** The one word that is said of how many there are. */ word?: ShelfWord; /** One piece that is sold only as itself, and what it is of. */ piece?: string; stock?: string; /** It has no photo of its own: it is shown by those of this row, which it is one of. */ as?: string; note?: string; /** So long its own warranty runs, where it has one. */ months?: number }
export interface ProductColour { label: string; swatch?: string; light?: true; state: State; variantId: string; ownPhoto: boolean }
export interface Product { id: string; slug: string; name: string; brand: string | null; group: string; /** The shelf inside that one, where a category holds more than one kind. */ kind?: string; price: number | null; was: number | null; state: State; photos: string[]; variants: Variant[]; words: string; facts: { label: string; value: string }[]; /** The columns the options differ in, as they are called. */ choice: string; options: { name: string; values: string[] }[]; /** Name of the colour axis when variants vary by colour. */ colourAxis?: string; /** Distinct colours in this family for card swatch previews and pickers. */ colours?: ProductColour[]; made: number; /** The option that was asked for by name, where one was. */ lead?: string }
export interface Group { id: string; slug: string; name: string; parent: string | null; subs: string[]; products: string[] }
export interface Goods { products: Product[]; byId: Map<string, Product>; /** Which product a row is an option of. */ of: Map<string, Product>; /** One that was written down twice, and the one it is part of now. */ led: Map<string, string>; groups: Group[]; groupBy: Map<string, Group> }

/** The most of one thing in one order. */
export const MOST = 20
export const slugOf = (name: string) => fold(name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'x'
export const canBuy = (one: Pick<Variant, 'price' | 'state' | 'supply'>) => one.supply?.askDays === undefined && one.price !== null && one.state !== 'out'
export const mostOf = (one: Pick<Variant, 'free' | 'state' | 'theirs'>) => { const n = one.state === 'in' ? one.free : one.theirs?.n; return n === undefined ? MOST : Math.max(1, Math.min(MOST, Math.floor(n))) }

const textOf = (field: Field | undefined, value: unknown): string => (!field || value === undefined || value === null || value === '' ? '' : field.type === 'choice' ? (field.options?.find((one) => one.id === value)?.label ?? '') : field.type === 'choices' && Array.isArray(value) ? value.map((each) => field.options?.find((one) => one.id === each)?.label ?? '').filter(Boolean).join(', ') : typeof value === 'object' ? '' : String(value))
/** In the shop: it has a name, it is not thrown away, nobody weighs it, and where the table has a column for it, that is ticked. */
export const stands = (table: Table, row: Row) => !row.bin && row.table === table.id && (!table.sell?.online || row.values[table.sell.online] === true)
const lead = (all: State[]): State => (all.includes('in') ? 'in' : all.includes('order') ? 'order' : 'out')

/** Does a shop that sells from these shelves only (`shops.ts`) have it? */
export const onShelf = (only: string[] | undefined, table: Table, row: Row) => !only || only.includes(table.id) || (!!table.sell?.group && only.includes(`${table.id}.${String(row.values[table.sell.group] ?? '')}`))
/** `only`: the shelves this shop sells from. */
export function goodsIn(here: World, { ahead = false, only, availability: policy }: { availability?: Policy; ahead?: boolean | undefined; only?: string[] | undefined } = {}): Goods {
  const house = here.one('house', 'house')!, tables = here.all('table').filter(sells).sort((a, z) => a.order - z.order), products: Product[] = [], groups: Group[] = [], groupBy = new Map<string, Group>()
  const rows = new Map<string, Row[]>()
  for (const row of here.all('row')) { const all = rows.get(row.table); if (all) all.push(row); else rows.set(row.table, [row]) }
  const shown = tables.map((table) => ({ table, all: (rows.get(table.id) ?? []).filter((row) => stands(table, row) && !heldBack(table, row, house)).sort((a, z) => a.order - z.order) })).filter((one) => one.all.length)
  const now = Date.now(), apart = ownForSale(here), stockIndex = house.sellsTheirs ? supplierStockIndex(here, now) : undefined, offers = stockIndex?.offers ?? new Map<string, TheirOffer[]>()
  const decide = policy && availability(here, offers, policy, now)
  for (const { table, all } of shown) {
    const own = [...productsOf(here, house, table, all, ahead, offers, decide, stockIndex), ...ownOf(here, house, table, all, apart)].filter((one) => !only || only.includes(table.id) || only.includes(one.group)), field = table.fields.find((one) => one.id === table.sell!.group && one.type === 'choice'), deep = shown.length > 1 && !!field
    products.push(...own)
    const add = (id: string, name: string, parent: string | null, inside: Product[]) => { if (!inside.length) return; const one: Group = { id, slug: slugOf(name), name, parent, subs: [], products: inside.map((each) => each.id) }; groups.push(one); groupBy.set(id, one); if (parent) groupBy.get(parent)?.subs.push(id) }
    if (!field || deep) add(table.id, table.name, null, own)
    // The kinds inside a category: a shelf each, in the order the house wrote them in. One kind alone is no choice.
    const column = table.fields.find((one) => one.id === table.sell!.specs?.kind && one.id !== field?.id), kinds: { id: string; label: string }[] = column?.type === 'choice' ? (column.options ?? []) : [], said = new Map<Product, string>()
    for (const one of own) { const kind = one.kind; delete one.kind; if (!kind) continue; if (column?.type === 'text') { const id = slugOf(kind); said.set(one, id); if (!kinds.some((each) => each.id === id)) kinds.push({ id, label: kind }) } else said.set(one, kind) }
    for (const option of field?.options ?? []) {
      const id = `${table.id}.${option.id}`, inside = own.filter((one) => one.group === id), within = kinds.map((kind) => ({ id: `${id}.${kind.id}`, name: kind.label, has: inside.filter((one) => said.get(one) === kind.id) })).filter((one) => one.has.length)
      add(id, option.label, deep ? table.id : null, inside)
      if (within.length > 1) for (const { id: shelf, name, has } of within) { for (const one of has) one.kind = shelf; add(shelf, name, id, has) }
    }
  }
  return { led: new Map(here.all('row').flatMap((one) => (one.bin && one.joined ? [[one.id, homeOf(here, one.id)] as const] : []))), products, groups, groupBy, byId: new Map(products.map((one) => [one.id, one])), of: new Map(products.flatMap((one) => one.variants.map((each) => [each.id, one] as const))) }
}

/** What every one of a family is called by: "Kettle, red" and "Kettle, green" are both a kettle. */
export function alike(names: string[]): string {
  const all = names.map((one) => one.trim().split(/\s+/)), first = all[0] ?? []; let n = 0
  while (n < first.length && all.every((one) => one[n]?.replace(/[,;:]+$/, '') === first[n]!.replace(/[,;:]+$/, ''))) n += 1
  const said = first.slice(0, n).join(' ').replace(/[\s,;:·|/(–—-]+$/, '')
  return said.length > 2 ? said : ''
}
const centsBefore = (value: unknown, currency: string) => (typeof value === 'number' ? Math.round(value * 10 ** minorDigits(currency)) : 0)
function productsOf(here: World, house: House, table: Table, all: Row[], ahead: boolean, offers: ReadonlyMap<string, TheirOffer[]>, decide?: ReturnType<typeof availability>, stockIndex?: SupplierStockIndex): Product[] {
  const sell = table.sell!, field = (id: string | undefined) => (id ? table.fields.find((one) => one.id === id) : undefined), family = field(sell.family), kind = field(sell.specs?.kind), options = (sell.options ?? []).flatMap((id) => field(id) ?? []), heaps = new Map<string, Row[]>()
  for (const row of all) { const key = textOf(family, family && row.values[family.id]).trim(), at = key ? `f ${key}` : `r ${row.id}`, had = heaps.get(at); if (had) had.push(row); else heaps.set(at, [row]) }
  return [...heaps].flatMap(([key, some]): Product[] => {
    const photos: string[] = [], goods = some.flatMap((row) => { const good = goodOf(here, house, table, row); return good && !good.weighed && !good.foreign ? [{ row, good }] : [] })
    if (!goods.length) return []
    const facts = (sell.facts ?? []).flatMap((id) => field(id) ?? []), wasField = field(sell.was), group = field(sell.group), first = goods[0]!.row, names = new Set(goods.map((one) => one.good.name))
    const say = (row: Row, one: Field) => { const text = textOf(one, row.values[one.id]); return text && one.type === 'check' ? '✓' : text }
    const extraColour = goods.length > 1 && !options.some((one) => isColourFieldName(one.name))
      ? table.fields.find((one) => (one.type === 'text' || one.type === 'choice') && isColourFieldName(one.name) && new Set(goods.map(({ row }) => say(row, one)).filter(Boolean)).size > 1)
      : undefined
    const effectiveOptions = extraColour ? [...options, extraColour] : options
    const varying = effectiveOptions.filter((one) => new Set(goods.map(({ row }) => say(row, one)).filter(Boolean)).size > 1)
    const shownOptions = varying.length ? varying : effectiveOptions
    const colourField = shownOptions.find((one) => isColourFieldName(one.name)) ?? (goods.length > 1 ? effectiveOptions.find((one) => isColourFieldName(one.name)) : undefined)
    const distinctColours = colourField ? new Set(goods.map(({ row }) => fold(say(row, colourField)).trim()).filter(Boolean)) : new Set<string>()
    const hasColourAxis = !!colourField && distinctColours.size > 1
    const variants = goods.map(({ row, good }): Variant => {
      const refs = sell.picture ? [row.values[sell.picture]].flat().filter((one): one is string => typeof one === 'string' && !!one) : [], at = refs[0] ? (photos.includes(refs[0]) ? photos.indexOf(refs[0]) : photos.length) : -1
      for (const ref of refs) if (!photos.includes(ref)) photos.push(ref)
      const more = refs.slice(1).map((ref) => photos.indexOf(ref)).filter((n, k, all) => n !== at && all.indexOf(n) === k)
      const before = wasField && typeof row.values[wasField.id] === 'number' ? Math.round((row.values[wasField.id] as number) * 10 ** minorDigits(wasField.currency ?? house.currency)) : 0, price = good.price ?? null, usual = price !== null && dealOn(row, sell.price) ? centsBefore(row.values[sell.price], field(sell.price)?.currency ?? house.currency) : 0, most = Math.max(before, usual), stand = standing(here, table, row, ahead, offers, decide, textOf(field(sell.brand), sell.brand && row.values[sell.brand]), stockIndex)
      const colour = hasColourAxis ? say(row, colourField!) : ''
      const sw = colour ? swatchForColour(colour) : undefined
      return {
        id: row.id,
        label: shownOptions.map((one) => say(row, one)).filter(Boolean).join(' · ') || (goods.length > 1 ? good.name : ''),
        code: textOf(field(sell.code), sell.code && row.values[sell.code]),
        price,
        was: price !== null && most > price ? most : null,
        ...stand,
        photoAt: at,
        ...(more.length ? { more } : {}),
        ...(colour ? { colour } : {}),
        ...(sw ? { swatch: sw.hex, ...(sw.light ? { swatchLight: true as const } : {}) } : {}),
        tax: good.tax,
      }
    })
    if (photos.length > 0) {
      for (const v of variants) if (v.photoAt < 0) v.photoFallback = true
    }
    const colours: ProductColour[] = []
    if (hasColourAxis) {
      const seen = new Map<string, ProductColour>()
      for (const v of variants) {
        if (!v.colour) continue
        const ck = fold(v.colour).trim()
        const prev = seen.get(ck)
        if (!prev) {
          const item: ProductColour = {
            label: v.colour,
            ...(v.swatch ? { swatch: v.swatch } : {}),
            ...(v.swatchLight ? { light: true as const } : {}),
            state: v.state,
            variantId: v.id,
            ownPhoto: v.photoAt >= 0,
          }
          seen.set(ck, item)
          colours.push(item)
        } else {
          if (prev.state === 'out' && v.state !== 'out') prev.state = v.state
          else if (prev.state === 'order' && v.state === 'in') prev.state = 'in'
          if (!prev.ownPhoto && v.photoAt >= 0) prev.ownPhoto = true
        }
      }
    }
    const best = [...variants].filter(canBuy).sort((a, z) => a.price! - z.price!)[0] ?? variants[0]!, name = names.size > 1 ? alike([...names]) || key.slice(2) : goods[0]!.good.name, words = field(sell.words)
    return [{ id: first.id, slug: slugOf(name), name, brand: textOf(field(sell.brand), sell.brand && first.values[sell.brand]) || null, group: group?.type === 'choice' ? `${table.id}.${String(first.values[group.id] ?? '')}` : table.id, ...(kind && first.values[kind.id] ? { kind: String(first.values[kind.id]).trim() } : {}), price: best.price, was: best.was, state: lead(variants.map((one) => one.state)), photos, variants,
      words: words && typeof first.values[words.id] === 'string' ? String(first.values[words.id]) : '', facts: facts.flatMap((one) => { const value = [...new Set(goods.map(({ row }) => say(row, one)).filter(Boolean))].join(', '); return value ? [{ label: one.name, value }] : [] }),
      choice: shownOptions.map((one) => one.name).join(' · '), options: shownOptions.map((one) => ({ name: one.name, values: [...new Set(goods.map(({ row }) => say(row, one)).filter(Boolean))] })),
      ...(hasColourAxis ? { colourAxis: colourField!.name, colours } : {}),
      made: Math.max(...goods.map(({ row }) => row.made)) }]
  })
}
/** What was shown, opened or used and has its price: a thing of its own, of which there is one. */
function ownOf(here: World, house: House, table: Table, all: Row[], apart: OwnOne[]): Product[] {
  const rows = new Set(all.map((one) => one.id))
  return apart.flatMap(({ piece, own, row }): Product[] => {
    const [like] = rows.has(row.id) ? productsOf(here, house, table, [row], false, new Map()) : [], was = like?.variants[0]; if (!like || !was || own.cents === undefined) return []
    const name = ownName(like.name, own.is, house.lang), price = own.cents, before = was.price !== null && was.price > price ? was.price : null, photos = own.photos?.length ? own.photos : like.photos
    return [{ ...like, id: piece.id, slug: slugOf(name), name, price, was: before, state: 'in', photos, words: [own.fault, like.words].filter(Boolean).join('\n\n'), choice: '', options: [], made: own.at,
      variants: [{ id: piece.id, label: '', code: piece.code, price, was: before, state: 'in', free: 1, photoAt: photos.length ? 0 : -1, ...(photos.length > 1 ? { more: photos.slice(1).map((_, n) => n + 1) } : {}), tax: was.tax, piece: piece.id, stock: row.id, ...(own.photos?.length ? {} : { as: row.id }), ...(own.fault ? { note: own.fault } : {}), ...(own.months ? { months: own.months } : {}) }] }]
  })
}
/** The photos of one that can be chosen: its first, then its further ones. */
export const photosOf = ({ photoAt, more = [] }: Pick<Variant, 'photoAt' | 'more'>): number[] => (photoAt < 0 ? [] : [photoAt, ...more])
/** Photos shown for a variant in the storefront gallery, falling back cleanly to the family lead photo when it has no photo of its own. */
export const displayPhotosOf = ({ photoAt, more = [] }: Pick<Variant, 'photoAt' | 'more'>, totalPhotos: number): number[] => (photoAt >= 0 ? [photoAt, ...more] : totalPhotos > 0 ? [0] : [])
/** What is said of a product as a whole: only what is true of every one that can be chosen. */
export function saidOf({ variants }: Pick<Product, 'variants'>): Pick<Variant, 'word' | 'piece' | 'supply'> {
  const [first] = variants; if (variants.length === 1) return { ...(first!.supply ? { supply: first!.supply } : {}), ...(first!.word ? { word: first!.word } : {}), ...(first!.piece ? { piece: first!.piece } : {}) }
  const is = first?.word?.is; return is && is !== 'few' && variants.every((one) => one.word?.is === is) ? { word: { is } } : {}
}
/** What is kept for an order is not for sale again, though it still lies there. */
function standing(here: World, table: Table, row: Row, ahead: boolean, offers: ReadonlyMap<string, TheirOffer[]>, decide: ReturnType<typeof availability> | undefined, brand: string, stockIndex?: SupplierStockIndex): Pick<Variant, 'supply' | 'state' | 'free' | 'kept' | 'word' | 'theirs'> {
  if (row.make?.as === 'set') {
    const free = setFree(here, row); if (free === undefined) return { state: 'in' }
    const word = shelfWord(here, table, row)
    return { free, ...(word ? { word } : {}), state: free >= 1 ? 'in' : 'out' }
  }
  if (!stockOf(table)) return { state: 'in' }
  const { level = 0, coming } = standOf(here as Box, table, row)
  const free = sellable(here, table, row), word = shelfWord(here, table, row); if (free === undefined) return { state: 'in' }
  if (decide) {
    const supply = decide(row, free, brand)
    return { supply, free: supply.qty, state: supply.askDays !== undefined ? 'order' : supply.qty ? 'in' : 'out',
      ...(supply.source === 'own' && word ? { word } : {}),
      ...(supply.source === 'supplier' ? { theirs: { n: supply.qty } } : {}) }
  }
  const them = free < 1 ? fromThem(here, here.one('house', 'house'), row, offers, stockIndex?.taken) : undefined; if (them) return { free, ...(word && word.is !== 'out' ? { word } : {}), theirs: them, state: 'order' }
  // Preserve `#2474` shared-colour supplier uncertainty (`several`): never invent a per-colour count or show as in stock.
  const asked = free < 1 && row.theirs !== 'never' && stockIndex?.stocks.get(homeOf(here, row.id))?.asks.some((one) => !one.stale)
  if (asked) return { free, ...(word && word.is !== 'out' ? { word } : {}), supply: { own: 0, supplier: 0, source: 'ask', qty: 0, askDays: 0 }, state: 'order' }
  return { free, ...(word ? { word } : {}), ...(free < 1 && level >= 1 ? { kept: true as const } : {}), state: free >= 1 ? 'in' : ahead && coming > 0 ? 'order' : 'out' }
}
/** What a buyer has bought in another shop of ours already, in a house that sells ahead of its goods: it is ordered here as well, as many as they bought.
 *  A no would reach nobody there. What is `never` sold without goods stays shut, and so does a piece that is sold only as itself. */
export function boughtElsewhere(here: World, goods: Goods, bought: ReadonlyMap<string, number>): Goods {
  if (!here.one('house', 'house')?.sellingPolicy?.sellAhead) return goods
  const asked = (one: Variant): Variant => {
    const n = bought.get(one.id); if (n === undefined || one.piece || (canBuy(one) && n <= mostOf(one)) || here.one('row', one.id)?.theirs === 'never') return one
    const { supply: _, ...rest } = one; return { ...rest, state: 'order', theirs: { n } }
  }
  const products = goods.products.map((one) => (one.variants.some((each) => bought.has(each.id)) ? { ...one, variants: one.variants.map(asked) } : one))
  return { ...goods, products, byId: new Map(products.map((one) => [one.id, one])), of: new Map(products.flatMap((one) => one.variants.map((each) => [each.id, one] as const))) }
}
/** What one costs in the shop right now, by the same rule as the counter. */
export const priceNow = (here: World, id: string): number | null => listed(here, id) ?? null
export const offOf = (price: number | null, was: number | null) => (price !== null && was !== null && was > price ? Math.round(100 - (100 * price) / was) : 0)

export { defaults as stockDefaults, type Policy, type Override } from './availability.ts'
/** Compare the settings and the quantities shown in the owner's review, without storing the catalogue. */
export function stockReview(here: World, policy: Policy, only?: string[]) {
  const goods = goodsIn(here, { availability: policy, only })
  const rows = goods.products.flatMap(p => p.variants.flatMap(v => v.supply ? [{ id: v.id, name: p.name, code: v.code, ...v.supply }] : []))
    .sort((a, b) => a.id < b.id ? -1 : a.id === b.id ? 0 : 1)
  let version = 0
  for (const char of JSON.stringify([policy.buffer, policy.cap, policy.available, policy.days, policy.seller, policy.brand, policy.locks, rows]))
    version = (Math.imul(version, 31) + char.charCodeAt(0)) | 0
  return { rows, reviewed: version.toString(36) }
}
export function stockReviewed(here: World, policy: Policy & { reviewed: string }, only: string[] | undefined, by: string, old?: Policy) {
  const { buffer, cap, available, days, locks, reviewed } = policy
  if (![buffer, cap, available, days].every(n => Number.isInteger(n) && n >= 0 && n <= 9999) || !cap || !available || days > 365) return false
  for (const [id, lock] of Object.entries(locks ?? {})) {
    if (!lock || !['in', 'ask', 'out'].includes(lock.mode) || !Number.isSafeInteger(lock.at)) return false
    if (lock.by !== by && JSON.stringify(old?.locks?.[id]) !== JSON.stringify(lock)) return false
  }
  return !!here.one('house', 'house')?.sellsTheirs && reviewed === stockReview(here, policy, only).reviewed
}
