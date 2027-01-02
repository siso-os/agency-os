// origin: a partner's rule for what only a supplier has, taken over and told again for the box. A thing we have none of can be sold as long as a supplier has it
// by a list no older than a day. Who it is bought from is picked by one rule, so whoever says yes can read why: who has it, has enough, is the cheapest, brought
// it last, stands first on our lists. One switch on a product beats all of it. Pure.
import type { Box } from '../base/box.ts'
import type { House, Row, SellsFrom, Supply } from '../base/model.ts'
import type { SupplierAvailability, SupplierAvailabilityEntry, SupplierOfferSummary } from './kinds.ts'
export type { SupplierAvailability, SupplierAvailabilityEntry, SupplierOfferSummary } from './kinds.ts'
import { rowName } from '../base/links.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { atHome, ratesOf, rateOn } from '../pay/abroad.ts'
import { homeOf } from '../stock/stock.ts'
import { standsAt } from './pairs.ts'
import { hasIt, linesOf } from './lines.ts'
import { sharesOf } from './shares.ts'

/** So long their list counts: after a day nobody knows whether they still have it. */
export const LIST_FOR = 86_400_000
/** A sheet that is read by itself every day stays good half a day longer: a reading that comes late, or one that fails, does not empty the shop. */
const LINK_FOR = 1.5 * LIST_FOR
/** How long what a list says counts. Whoever said it holds for fewer days is followed. */
export const freshFor = ({ way, days }: Pick<Supply, 'way' | 'days'>): number => Math.min(way === 'link' ? LINK_FOR : LIST_FOR, (days ?? Infinity) * LIST_FOR)
/** What is told of a product that is always sold, where we have fewer; and the most that is told of what only a supplier has. */
export const LOCKED = 5
export interface TheirOffer { /** They have it in one of its colours and do not say which: to be asked, and never told as being there. */ ask?: true; colour?: string; seller: string; who: string; code: string; /** Left out: they only say that they have it. */ left?: number; /** One of it in our own money. Left out: no price, or no rate for theirs. */ cents?: number; /** Its place among our lists. */ at: number; read: number }
export type PickedBy = SellsFrom['by']
export type Here = Pick<Box, 'all' | 'one'>
export const tidy = (n: number) => Math.round(n * 1000) / 1000

/** Open sell-for-order purchases indexed once by seller + product row so lookups are O(1) instead of O(buys). */
export type TakenMap = Map<string, { at: number; code?: string; count: number }[]>
export function indexTaken(here: Here): TakenMap {
  const out: TakenMap = new Map()
  for (const one of here.all('buy')) {
    if (!one.sells || one.state === 'off' || !one.from) continue
    for (const line of one.lines) {
      const key = `${one.from}\0${line.stock}`, list = out.get(key)
      const entry = { at: one.at, count: line.count, ...(line.supplierCode ? { code: line.supplierCode } : {}) }
      if (list) list.push(entry); else out.set(key, [entry])
    }
  }
  return out
}
const takenOf = (taken: TakenMap, row: string, seller: string, code: string, read: number): number => {
  const list = taken.get(`${seller}\0${row}`); if (!list) return 0
  let sum = 0
  for (const one of list) if (one.at > read && (!one.code || one.code === code)) sum += one.count
  return sum
}

/** Full detail for one matched supplier line (including stale readings and out-of-stock entries). */
export interface SupplierOfferDetail extends SupplierOfferSummary {
  at: number
  /** Remaining count after open sell-for-order buys since `readAt`; undefined when supplier only said "has it". */
  remaining?: number
  has?: boolean
}
export interface SupplierStock {
  fresh: SupplierOfferDetail[]
  staleOffers: SupplierOfferDetail[]
  allOffers: SupplierOfferDetail[]
  /** They have it, and say so of several colours together (`supply/shares.ts`). Old ones too. */
  asks: SupplierOfferDetail[]
  /** Sum of fresh positive numeric remaining counts across suppliers. */
  qty?: number
  /** Max fresh positive numeric remaining count from one supplier (matches `fromThem`). */
  maxOne?: number
  hasUnknownQty: boolean
  /** Newest fresh positive reading timestamp. */
  readAt?: number
  /** Sum of stale positive numeric remaining counts (never shown as certain). */
  staleQty?: number
  staleHasUnknownQty: boolean
  staleReadAt?: number
  /** True when fresh positive supplier stock exists (same rule as selling and website feed). */
  available: boolean
  /** True when NO fresh positive supplier stock exists, only stale/undated positive reading(s). */
  staleOnly: boolean
  sellers: string[]
  lists: string[]
}
export interface SupplierStockIndex {
  now: number
  /** Fresh positive offers only (raw `left`, for callers like `fromThem` and `shop/availability`). */
  offers: Map<string, TheirOffer[]>
  /** Full stock summary per matched product row, including stale readings and supplier/list membership. */
  stocks: Map<string, SupplierStock>
  taken: TakenMap
  fromThem(row: Pick<Row, 'id' | 'theirs'>): { n?: number } | undefined
}

const emptyStock = (): SupplierStock => ({
  fresh: [], staleOffers: [], allOffers: [], asks: [],
  hasUnknownQty: false, staleHasUnknownQty: false,
  available: false, staleOnly: false,
  sellers: [], lists: [],
})

/** Single pre-indexed pass computing supplier stock for all products: used by lists, selling, website feed and `/modules/supply/availability`. */
export function supplierStockIndex(here: Here, now = Date.now()): SupplierStockIndex {
  const offers = new Map<string, TheirOffer[]>(), stocks = new Map<string, SupplierStock>()
  const house = here.one('house', 'house'), taken = indexTaken(here)
  const fromThemRow = (row: Pick<Row, 'id' | 'theirs'>) => fromThem(here, house, row, offers, taken)
  const lists = here.all('supply').filter((one) => !one.off)
  if (!house || !lists.length) return { now, offers, stocks, taken, fromThem: fromThemRow }

  const bySeller = new Map<string, Supply[]>()
  for (const one of lists) {
    const bucket = bySeller.get(one.seller)
    if (bucket) bucket.push(one); else bySeller.set(one.seller, [one])
  }
  const rows = new Map<string, string>()
  for (const one of here.all('pair')) {
    const held = standsAt(one).held
    if (held) rows.set(`${one.seller}\0${one.code}`, homeOf(here, held.row))
  }
  const shares = sharesOf(here, new Set(rows.values()))
  const rates = ratesOf(here), day = dayIn(now, zoneOf(here)), rateCache = new Map<string, ReturnType<typeof rateOn>>()
  const getRate = (currency: string) => {
    if (currency === house.currency) return undefined
    if (!rateCache.has(currency)) rateCache.set(currency, rateOn(rates, currency, day))
    return rateCache.get(currency)
  }
  const sorted = [...lists].sort((a, z) => a.at - z.at || a.id.localeCompare(z.id))
  const orderIndex = new Map(sorted.map((one, i) => [one.id, i]))
  const sellerSets = new Map<string, Set<string>>(), listSets = new Map<string, Set<string>>()

  for (const [seller, sellerLists] of bySeller) {
    const sellerLabel = rowName(here as Box, seller)
    for (const { code, line, lists: from, currency } of linesOf(sellerLists, now)) {
      const holder = rows.get(`${seller}\0${code}`); if (!holder) continue
      const list = from[0]!, { others, several } = shares(holder, line)
      const readAt = line.seenAt ?? list.read
      const stale = list.read === undefined || readAt === undefined || now - readAt > freshFor(list)
      const rate = getRate(currency)
      const cents = line.price === undefined ? undefined : currency === house.currency ? line.price : rate && atHome(line.price, house.currency, rate)
      const who = sellerLabel || list.name
      for (const row of [holder, ...others]) {
        let stock = stocks.get(row)
        if (!stock) { stock = emptyStock(); stocks.set(row, stock); sellerSets.set(row, new Set()); listSets.set(row, new Set()) }
        const sSet = sellerSets.get(row)!, lSet = listSets.get(row)!
        if (!sSet.has(seller)) { sSet.add(seller); stock.sellers.push(seller) }
        for (const f of from) if (!lSet.has(f.id)) { lSet.add(f.id); stock.lists.push(f.id) }
        if (list.prices) continue

        // Their figure is for all the colours of the line together: of one colour it can only say that there is none.
        const all = hasIt(line), has = several && all ? undefined : all, left = several ? undefined : line.left
        const reserved = readAt === undefined ? 0 : takenOf(taken, row, seller, code, readAt)
        const remaining = left === undefined ? undefined : Math.max(0, tidy(left - reserved))
        const detail: SupplierOfferDetail = {
          seller, who, code, list: list.id, listName: list.name, currency, stale,
          at: orderIndex.get(list.id) ?? 0,
          ...(line.colour ? { colour: line.colour } : {}),
          ...(left === undefined ? {} : { left }),
          ...(remaining === undefined ? {} : { remaining }),
          ...(cents === undefined ? {} : { cents }),
          ...(readAt === undefined ? {} : { readAt }),
          ...(has === undefined ? {} : { has }),
          ...(several && all ? { ask: true as const } : {}),
        }
        stock.allOffers.push(detail)
        if (detail.ask) stock.asks.push(detail)
        const positive = has === true && (remaining === undefined || remaining >= 1)
        if (!positive) continue
        if (!stale && readAt !== undefined) {
          stock.fresh.push(detail)
          stock.available = true
          if (remaining === undefined) stock.hasUnknownQty = true
          else {
            stock.qty = tidy((stock.qty ?? 0) + remaining)
            stock.maxOne = stock.maxOne === undefined ? remaining : Math.max(stock.maxOne, remaining)
          }
          if (stock.readAt === undefined || readAt > stock.readAt) stock.readAt = readAt
          const offer: TheirOffer = {
            seller, who, code,
            ...(line.colour ? { colour: line.colour } : {}),
            ...(left === undefined ? {} : { left }),
            ...(cents === undefined ? {} : { cents }),
            at: detail.at, read: readAt,
          }
          const bucket = offers.get(row)
          if (bucket) bucket.push(offer); else offers.set(row, [offer])
        } else {
          stock.staleOffers.push(detail)
          if (remaining === undefined) stock.staleHasUnknownQty = true
          else stock.staleQty = tidy((stock.staleQty ?? 0) + remaining)
          if (readAt !== undefined && (stock.staleReadAt === undefined || readAt > stock.staleReadAt)) stock.staleReadAt = readAt
        }
      }
    }
  }
  for (const stock of stocks.values()) {
    stock.staleOnly = !stock.available && stock.staleOffers.length > 0
  }
  return { now, offers, stocks, taken, fromThem: fromThemRow }
}

const askedAt = ({ asks }: SupplierStock): number | undefined => asks.reduce<number | undefined>((last, { readAt }) => (readAt === undefined || (last ?? 0) > readAt ? last : readAt), undefined)
/** Build the safe view of supplier stock for one product row, respecting hiddenSupplier and noSupplierListPrices (#2311). */
export function supplierEntryOf(
  stock: SupplierStock | undefined,
  row: Pick<Row, 'theirs'>,
  hideNames: boolean,
  hidePrices: boolean,
): SupplierAvailabilityEntry | undefined {
  if (hideNames) {
    if (row.theirs === 'never') return undefined
    if (row.theirs === 'always') return { hidden: true, orderable: true }
    if (!stock) return undefined
    if (stock.available) return { hidden: true, orderable: true, ...(stock.readAt === undefined ? {} : { readAt: stock.readAt }) }
    if (stock.staleOnly) return { hidden: true, orderable: false, stale: true, ...(stock.staleReadAt === undefined ? {} : { readAt: stock.staleReadAt }) }
    if (stock.asks.length) return { hidden: true, orderable: false, ask: true, ...(askedAt(stock) === undefined ? {} : { readAt: askedAt(stock) }) }
    return undefined
  }
  if (!stock && row.theirs !== 'always') return undefined
  if (!stock) {
    return {
      hidden: false, orderable: true, hasUnknownQty: false, staleOnly: false, staleHasUnknownQty: false,
      sellers: [], lists: [], offers: [],
    }
  }
  const orderable = row.theirs === 'always' || (row.theirs !== 'never' && stock.available)
  const askAt = askedAt(stock), visibleOffers = [...stock.fresh, ...stock.staleOffers, ...stock.asks].map(({ seller, who, code, colour, remaining, left, cents, currency, list, listName, readAt, stale, ask }) => ({
    seller, who, code, currency, list, listName, stale,
    ...(colour ? { colour } : {}),
    ...(remaining !== undefined ? { left: remaining } : left !== undefined ? { left } : {}),
    ...(!hidePrices && cents !== undefined ? { cents } : {}),
    ...(readAt !== undefined ? { readAt } : {}),
    ...(ask ? { ask } : {}),
  }))
  return {
    hidden: false, orderable,
    ...(stock.qty === undefined ? {} : { qty: stock.qty }),
    hasUnknownQty: stock.hasUnknownQty,
    ...(stock.readAt === undefined ? {} : { readAt: stock.readAt }),
    staleOnly: stock.staleOnly,
    ...(stock.staleQty === undefined ? {} : { staleQty: stock.staleQty }),
    staleHasUnknownQty: stock.staleHasUnknownQty,
    ...(stock.staleReadAt === undefined ? {} : { staleReadAt: stock.staleReadAt }),
    sellers: stock.sellers,
    lists: stock.lists,
    offers: visibleOffers,
    ...(!stock.available && !stock.staleOnly && stock.asks.length ? { ask: true as const, ...(askAt === undefined ? {} : { askAt }) } : {}),
  }
}

/** Build the server payload for `GET /modules/supply/availability` using the same index and caller privacy rules. */
export function buildSupplierAvailability(
  here: Here,
  now: number,
  hideNames: boolean,
  hidePrices: boolean,
  seesRow: (row: Row) => boolean,
  seesSupply: (supply: Supply) => boolean = () => true,
): SupplierAvailability {
  // For callers who may see supplier names, build index using only supply records they are allowed to see.
  const source: Here = hideNames ? here : {
    one: (of, id) => (of === 'supply' ? (() => { const s = here.one('supply', id); return s && seesSupply(s) ? s : undefined })() : here.one(of, id)),
    all: (of) => (of === 'supply' ? here.all('supply').filter(seesSupply) : here.all(of)),
  } as Here
  const index = supplierStockIndex(source, now)
  const out: Record<string, SupplierAvailabilityEntry> = {}
  const tables = new Map(here.all('table').map((t) => [t.id, t]))
  for (const row of here.all('row')) {
    if (row.bin) continue
    const table = tables.get(row.table)
    if (!table?.sell?.price || !seesRow(row)) continue
    const entry = supplierEntryOf(index.stocks.get(row.id), row, hideNames, hidePrices)
    if (entry) out[row.id] = entry
  }
  return { hidden: hideNames, now, rows: out }
}

export interface SupplierSummaryText {
  kind: 'none' | 'orderable' | 'fresh' | 'stale' | 'ask'
  label: string
  detail?: string
  stale: boolean
}
/** Single pure formatter for "NCC còn" across product list, price list, phone rows, tiles and product drawer. */
export function supplierSummaryOf(entry: SupplierAvailabilityEntry | undefined, now: number, vi: boolean, formatQty: (n: number) => string = String): SupplierSummaryText {
  if (!entry) return { kind: 'none', label: '—', stale: false }
  if (entry.hidden) {
    if (entry.orderable) return { kind: 'orderable', label: vi ? 'Có thể đặt' : 'Orderable', ...(entry.readAt === undefined ? {} : { detail: ageLabel(entry.readAt, now, vi) }), stale: false }
    if (entry.stale) return { kind: 'stale', label: vi ? 'Chưa chắc (cũ)' : 'Uncertain (stale)', detail: ageLabel(entry.readAt, now, vi), stale: true }
    if (entry.ask) return { kind: 'ask', label: vi ? 'Hỏi lại' : 'Ask again', detail: ageLabel(entry.readAt, now, vi), stale: false }
    return { kind: 'none', label: '—', stale: false }
  }
  const freshOffers = entry.offers.filter((one) => !one.stale && !one.ask)
  const freshSellers = new Set(freshOffers.map((one) => one.seller))
  const staleOffers = entry.offers.filter((one) => one.stale && !one.ask)
  const staleSellers = new Set(staleOffers.map((one) => one.seller))
  const whoText = (sellers: Set<string>, offers: SupplierOfferSummary[]) =>
    sellers.size === 1 ? offers[0]!.who : sellers.size > 1 ? (vi ? `${sellers.size} NCC` : `${sellers.size} suppliers`) : ''
  if (entry.qty !== undefined || entry.hasUnknownQty) {
    const label = entry.qty !== undefined ? `${formatQty(entry.qty)}${entry.hasUnknownQty ? '+' : ''}` : (vi ? 'Còn hàng' : 'In stock')
    const detail = [whoText(freshSellers, freshOffers), ageLabel(entry.readAt, now, vi)].filter(Boolean).join(' · ')
    return { kind: 'fresh', label, detail, stale: false }
  }
  if (entry.staleOnly) {
    const label = entry.staleQty !== undefined ? `${formatQty(entry.staleQty)}${entry.staleHasUnknownQty ? '+' : ''}?` : (vi ? 'Còn?' : 'Stock?')
    const staleTag = vi ? 'Dữ liệu cũ' : 'Stale'
    const detail = [staleTag, whoText(staleSellers, staleOffers), ageLabel(entry.staleReadAt, now, vi)].filter(Boolean).join(' · ')
    return { kind: 'stale', label, detail, stale: true }
  }
  if (entry.ask) {
    const asked = entry.offers.filter((one) => one.ask)
    return { kind: 'ask', label: vi ? 'Hỏi lại' : 'Ask again', detail: [whoText(new Set(asked.map((one) => one.seller)), asked), ageLabel(entry.askAt, now, vi)].filter(Boolean).join(' · '), stale: false }
  }
  if (entry.orderable) return { kind: 'orderable', label: vi ? 'Luôn bán' : 'Always', stale: false }
  return { kind: 'none', label: '—', stale: false }
}

/** Short human age label for a supplier reading timestamp. Pure so `.tsx` stays free of deciding logic. */
export function ageLabel(readAt: number | undefined, now: number, vi: boolean): string {
  if (readAt === undefined || !Number.isFinite(readAt)) return vi ? 'chưa rõ ngày đọc' : 'undated'
  const diff = Math.max(0, now - readAt), mins = Math.floor(diff / 60_000), hours = Math.floor(diff / 3_600_000), days = Math.floor(diff / 86_400_000)
  if (mins < 1) return vi ? 'vừa xong' : 'just now'
  if (mins < 60) return vi ? `${mins} phút trước` : `${mins}m ago`
  if (hours < 24) return vi ? `${hours} giờ trước` : `${hours}h ago`
  return vi ? `${days} ngày trước` : `${days}d ago`
}

/** Every one of our things some supplier has today, with all who have it. A code nobody matched says nothing, a list with prices only does not either. */
export type SupplierLine = TheirOffer & { list: string; row?: string; name: string; unit?: string; due?: string }
export function offersIn(here: Here, now: number, selected?: (offer: SupplierLine) => void, match?: (seller: string, code: string, row: string | undefined, name: string) => boolean): Map<string, TheirOffer[]> {
  if (!selected && !match) return supplierStockIndex(here, now).offers
  const out = new Map<string, TheirOffer[]>(), house = here.one('house', 'house'), lists = here.all('supply').filter((one) => !one.off), bySeller = new Map<string, Supply[]>(); if (!house || !lists.length) return out
  for (const one of lists) bySeller.set(one.seller, [...(bySeller.get(one.seller) ?? []), one])
  const rows = new Map(here.all('pair').flatMap((one) => { const held = standsAt(one).held; return held ? [[`${one.seller}\0${one.code}`, homeOf(here, held.row)] as const] : [] })), rates = ratesOf(here), day = dayIn(now, zoneOf(here)), order = new Map([...lists].sort((a, z) => a.at - z.at || a.id.localeCompare(z.id)).map((one, i) => [one.id, i]))
  const shares = sharesOf(here, new Set(rows.values()))
  for (const [seller, sellerLists] of bySeller) {
    // Narrow stock and price lists together so a price in a separate file still counts.
    let some = sellerLists
    if (match) {
      const codes = new Set<string>()
      for (const list of sellerLists) for (const line of list.lines) {
        const row = rows.get(`${seller}\0${line.code}`)
        if ((row ? [row, ...shares(row, line).others] : [undefined]).some((each) => match(seller, line.code, each, line.name))) codes.add(line.code)
      }
      some = sellerLists.map(list => ({ ...list, lines: list.lines.filter(l => codes.has(l.code)) }))
    }
    const sellerLabel = rowName(here as Box, seller)
    for (const { code, line, lists: from, currency } of linesOf(some, now)) {
      const row = rows.get(`${seller}\0${code}`), list = from[0]!; if ((!row && !selected) || list.prices || list.read === undefined || now - (line.seenAt ?? list.read) > freshFor(list) || hasIt(line) !== true) continue
      const rate = currency === house.currency ? undefined : rateOn(rates, currency, day), cents = line.price === undefined ? undefined : currency === house.currency ? line.price : rate && atHome(line.price, house.currency, rate)
      const one: TheirOffer = { seller, who: sellerLabel || list.name, code, ...(line.colour ? { colour: line.colour } : {}), ...(line.left === undefined ? {} : { left: line.left }), ...(cents === undefined ? {} : { cents }), at: order.get(list.id) ?? 0, read: line.seenAt ?? list.read }
      // One line for each product that reads it: whoever asks for the red one is not handed the black one.
      const { others, several } = row ? shares(row, line) : { others: [], several: false }
      for (const each of row ? [row, ...others] : [undefined]) {
        if (match && !match(seller, code, each, line.name)) continue
        selected?.({ ...one, ...(several ? { ask: true as const } : {}), list: list.id, ...(line.due ? { due: line.due } : {}), ...(each ? { row: each } : {}), name: line.name, ...(line.unit ? { unit: line.unit } : {}) })
        if (each && !selected && !several) out.set(each, [...(out.get(each) ?? []), one])
      }
    }
  }
  return out
}
const offerOf = ({ seller, who, code, colour, left, cents, at, readAt, ask }: SupplierOfferDetail): TheirOffer[] => (readAt === undefined ? [] : [{ seller, who, code, at, read: readAt, ...(ask ? { ask } : {}), ...(colour ? { colour } : {}), ...(left === undefined ? {} : { left }), ...(cents === undefined ? {} : { cents }) }])
/** Whom a seller may pick for a sale: whoever has it today, and whoever has it in one of its colours and has to be asked. */
export function offersToPick(here: Here, now: number): ReadonlyMap<string, TheirOffer[]> {
  const { offers, stocks } = supplierStockIndex(here, now), out = new Map(offers)
  for (const [row, { asks }] of stocks) { const more = asks.filter((one) => !one.stale).flatMap(offerOf); if (more.length) out.set(row, [...(out.get(row) ?? []), ...more]) }
  return out
}
/** Who may be asked for what was sold short already: whoever has it by a fresh list, and by one that somebody brought as a file, which nobody reads again by itself.
 *  A person looks at the purchase before it is ordered. What is sold or told to other shops goes by fresh lists alone. */
export function offersToBuy(here: Here, now: number): ReadonlyMap<string, TheirOffer[]> {
  const { offers, stocks } = supplierStockIndex(here, now), brought = new Set(here.all('supply').flatMap((one) => (one.way === 'file' && one.days === undefined ? [one.id] : [])))
  const out = new Map(offers)
  for (const [row, { staleOffers, asks }] of stocks) {
    const more = [...asks.filter((one) => !one.stale), ...[...staleOffers, ...asks.filter((one) => one.stale)].filter(({ list }) => brought.has(list))].flatMap(offerOf)
    if (more.length) out.set(row, [...(out.get(row) ?? []), ...more])
  }
  return out
}
/** Why a thing that was sold short has no purchase written by itself: nobody has read their list today, nobody has it, or somebody else is to buy it. Nothing where
 *  no purchases are written by themselves. Whoever does not see the lists is told only that there is none. */
export function whyNoDraft(here: Here, now: number): ((row: string) => 'unread' | 'nobody' | 'noDraft') | undefined {
  if (!here.one('house', 'house')?.sellingPolicy?.buyShort) return undefined
  const has = offersToBuy(here, now), { stocks } = supplierStockIndex(here, now), sees = here.all('supply').some((one) => !one.off)
  return (row) => (!sees || has.has(row) ? 'noDraft' : stocks.get(row)?.staleOffers.length ? 'unread' : 'nobody')
}
/** Who brought it last. */
export const lastFrom = (here: Here, row: string): string | undefined => here.all('buy').filter((one) => one.state === 'in' && one.from && one.lines.some((line) => line.stock === row)).sort((a, z) => z.day.localeCompare(a.day) || z.at - a.at)[0]?.from
/** The rule. Where nobody has enough of it everybody who has some stays in; one without a price comes after all that have one, and one that has to be asked after all
 *  that surely have enough. */
export function pickFrom(offers: readonly TheirOffer[], need: number, last?: string): { offer: TheirOffer; by: PickedBy; of: number } | undefined {
  const of = new Set(offers.map((one) => one.seller)).size, one = (some: readonly TheirOffer[], by: PickedBy) => (new Set(some.map((each) => each.seller)).size === 1 ? { offer: [...some].sort(better)[0]!, by, of } : undefined)
  if (!offers.length) return undefined
  const all = offers.filter((each) => each.left === undefined || each.left >= need), sure = all.filter((each) => !each.ask), enough = sure.length ? sure : all, able = enough.length ? enough : offers, least = Math.min(...able.map((each) => each.cents ?? Infinity)), cheap = able.filter((each) => (each.cents ?? Infinity) === least)
  return one(offers, 'only') ?? one(able, 'enough') ?? one(cheap, 'price') ?? one(cheap.filter((each) => each.seller === last), 'last') ?? { offer: [...cheap].sort((a, z) => a.at - z.at)[0]!, by: 'list', of }
}
const better = (a: TheirOffer, z: TheirOffer) => (a.cents ?? Infinity) - (z.cents ?? Infinity) || a.at - z.at

/** What of it is spoken for already since they said how many they have. */
const taken = (here: Here, row: string, offer: TheirOffer) => here.all('buy').reduce((n, one) => (one.sells && one.state !== 'off' && one.from === offer.seller && one.at > offer.read ? n + one.lines.reduce((sum, line) => (line.stock === row && (!line.supplierCode || line.supplierCode === offer.code) ? sum + line.count : sum), 0) : n), 0)
/** Whether it can be sold while we have none. `n`: at most so many of one, where that is known. The switch on it comes first: `always` needs no list and no rule. */
export function fromThem(here: Here, house: Pick<House, 'sellsTheirs'> | undefined, row: Pick<Row, 'id' | 'theirs'>, offers: ReadonlyMap<string, TheirOffer[]>, takenMap?: TakenMap): { n?: number } | undefined {
  if (row.theirs) return row.theirs === 'always' ? {} : undefined
  const some = house?.sellsTheirs ? (offers.get(row.id) ?? []).map((one) => (one.left === undefined ? Infinity : tidy(one.left - (takenMap ? takenOf(takenMap, row.id, one.seller, one.code, one.read) : taken(here, row.id, one))))).filter((n) => n >= 1) : []
  return some.length ? { ...(some.includes(Infinity) ? {} : { n: Math.max(...some) }) } : undefined
}
/** How many another shop is told, where we have `ours` to sell. Always sold: the larger of ours and five. By the rule: what they have, five at the most, and only when we have none. */
export const toldOf = (ours: number, row: Pick<Row, 'theirs'>, them: { n?: number } | undefined): number => (row.theirs === 'always' ? Math.max(ours, LOCKED) : ours > 0 || !them ? ours : Math.min(LOCKED, Math.floor(them.n ?? LOCKED)))

/** The same for many of them, with the lists and purchases read once. */
export function themFor(here: Here, now = Date.now()): (row: Pick<Row, 'id' | 'theirs'>) => { n?: number } | undefined {
  const house = here.one('house', 'house')
  if (!house?.sellsTheirs) return (row) => (row.theirs === 'always' ? {} : undefined)
  const index = supplierStockIndex(here, now)
  return (row) => index.fromThem(row)
}
export const setTheirs = (box: Pick<Box, 'patch'>, id: string, theirs: Row['theirs']) => box.patch('row', id, { theirs })
