// origin: a partner's screen, taken over as code and set on the box.
// Everything for sale as one list: what each thing says of itself, whether it can be sold, what is missing, and the views and filters over it.
// No page in here. A price is read where the counter reads it, so the two never differ.
import { discounted } from '../prices/round.ts'
import { minorDigits } from '@siso-blocks/bos'
import type { Channel, Deal, Field, House, Row, Sells, Table, Tone } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import { plainCode } from '../base/code.ts'
import { fold } from '../base/fold.ts'
import { isFar } from '../base/far.ts'
import { itemOf, type Item } from '../stock/shelf.ts'
import { stockOf } from '../stock/stock.ts'
import { setFree } from '../making/recipe.ts'
import { dealOn } from '../goods-prices/deals.ts'
import { hiddenSupplier, limitsOf, noSupplierListPrices, noSupplierPrices, seesCell } from '../roles/api.ts'
import { supplierEntryOf, supplierStockIndex, supplierSummaryOf, type SupplierAvailability, type SupplierAvailabilityEntry } from '../supply/api.ts'
export { supplierSummaryOf }
import { haltsOf, type Halt } from './ready.ts'
import { goodOf, sells, type Good } from '../till/goods.ts'

/** `out`: none left. `low`: at its line. `blank`: nobody counted it, or this table does not count. */
export type State = 'fine' | 'low' | 'out' | 'blank'
/** What has to be there before a stranger can buy it. */
export type Need = 'name' | 'price' | 'picture' | 'group' | 'brand' | 'code' | 'words'
export { type Halt } from './ready.ts'
export interface Price { id: string; name: string; field?: string; /** In cents; nothing when no price can be said. */ cents?: number; currency: string; /** Somebody set it for this one. */ own: boolean; less?: number; /** A price for some days holds now, and what it costs without it. */ deal?: Deal; usual?: number }
export interface Thing extends Good {
  row: Row; table: Table; brand: string; words: string; pictures: string[]; code: string; family: string; currency: string
  state: State; item?: Item; level?: number; /** Here and not promised to anybody. */ free?: number
  /** The price before, when it was more. */ was?: number
  prices: Price[]; missing: Need[]; online: boolean; /** What keeps it out of the shop on the web. */ halts: Halt[]
  /** Supplier stock summary (anonymized when hiddenSupplier; prices stripped per #2311). */ theirs?: SupplierAvailabilityEntry
  /** True/false when cost field is visible to caller; undefined when hidden (prevents filter oracle). */ hasCost?: boolean
  /** Opaque source tags: `haul:<id>`, `batch:<id>`, and (when supplier names are visible) `list:<id>`. */ sources?: string[]
  /** Supplier row ids from `stock.from` or matched supply lists (omitted when hiddenSupplier). */ sellers?: string[]
}

const fieldOf = (table: Table, id: string | undefined): Field | undefined => (id ? table.fields.find((one) => one.id === id) : undefined)
export const textIn = (table: Table, row: Row, id: string | undefined): string => {
  const field = fieldOf(table, id), value = field && row.values[field.id]
  if (value === undefined || value === null || typeof value === 'object') return ''
  return (field!.type === 'choice' ? field!.options?.find((one) => one.id === value)?.label ?? '' : String(value)).trim()
}
export const centsIn = (value: unknown, currency: string): number | undefined => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value * 10 ** minorDigits(currency)) : undefined)
/** So many percent off, in whole cents, and in money without cents to the round thousand people say it in. */
export function lessBy(cents: number, percent: number, currency: string): number {
  return discounted(cents, percent, minorDigits(currency) === 0)
}
/** What it costs everywhere it is sold: over the counter first. */
export function pricesOf(table: Table, row: Row, name: string, currency: string, base = centsIn(row.values[table.sell!.price], currency)): Price[] {
  const first: Price = { id: 'price', name: fieldOf(table, table.sell!.price)?.name ?? name, field: table.sell!.price, ...(base === undefined ? {} : { cents: base }), currency, own: true }
  const now = (one: Price): Price => { const deal = one.field ? dealOn(row, one.field) : undefined; return deal ? { ...one, cents: deal.cents, deal, ...(one.cents === undefined ? {} : { usual: one.cents }) } : one }
  return [first, ...(table.sell!.channels ?? []).filter((one) => fieldOf(table, one.field)).map((one: Channel): Price => {
    const own = centsIn(row.values[one.field], currency), cents = own ?? (base === undefined ? undefined : lessBy(base, one.less ?? 0, currency))
    return { id: one.id, name: one.name, field: one.field, ...(cents === undefined ? {} : { cents }), currency, own: own !== undefined, ...(one.less ? { less: one.less } : {}) }
  })].map(now)
}
/** The columns a table keeps for it and that are empty: a table without a column for the brand does not miss one. */
export function missingOf(table: Table, row: Row): Need[] {
  const sell: Sells = table.sell!, blank = (id: string | undefined) => { if (!fieldOf(table, id) || isFar(row, id)) return false; const value = row.values[id!]; return value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length) }
  return ([['price', sell.price], ['picture', sell.picture], ['group', sell.group], ['brand', sell.brand], ['code', sell.code], ['words', sell.words]] as [Need, string | undefined][]).flatMap(([need, id]) => (blank(id) ? [need] : []))
}
/** The till sells what has a price. What a stranger is shown needs more, and the house says what. */
export const mayStand = (one: Pick<Thing, 'halts'>) => !one.halts.length

type Here = Pick<Box, 'one' | 'all' | 'me'>
export function thingOf(box: Box, house: House, table: Table, row: Row, today?: string): Thing | undefined {
  const good = goodOf(box, house, table, row); if (!good) return
  const sell = table.sell!, currency = fieldOf(table, sell.price)?.currency ?? house.currency, faces = sell.picture ? row.values[sell.picture] : undefined, isSet = row.make?.as === 'set', item = !isSet && stockOf(table) ? itemOf(box, table, row, today) : undefined, setLeft = isSet ? setFree(box, row) : undefined
  const prices = pricesOf(table, row, good.name, currency), before = [centsIn(row.values[sell.was ?? ''], currency), prices[0]!.usual].filter((one) => one !== undefined), was = before.length ? Math.max(...before) : undefined, online = sell.online ? !!row.values[sell.online] : true
  const state: State = isSet ? (setLeft === undefined ? 'blank' : setLeft <= 0 ? 'out' : 'fine') : !item || item.stand === 'blank' ? 'blank' : item.stand === 'none' ? 'out' : item.stand === 'low' ? 'low' : 'fine'
  return {
    ...good, row, table, currency, brand: textIn(table, row, sell.brand), words: textIn(table, row, sell.words), family: textIn(table, row, sell.family), code: textIn(table, row, sell.code), group: textIn(table, row, sell.group) || (sell.group ? '' : table.name),
    pictures: (Array.isArray(faces) ? faces : faces ? [faces] : []).map(String), state, ...(item ? { item } : {}), ...(isSet ? (setLeft === undefined ? {} : { level: setLeft, free: setLeft }) : item?.level === undefined ? {} : { level: item.level, free: Math.max(0, item.level - item.held) }),
    ...(was !== undefined && good.price !== undefined && was > good.price ? { was } : {}), prices, missing: missingOf(table, row), online, halts: haltsOf(table, row, house),
  }
}
export const shopTables = (box: Here): Table[] => box.all('table').filter(sells).sort((a, z) => a.order - z.order)
export interface FilterRights { hideSuppliers?: boolean; hideCost?: boolean }
export const filterRightsOf = (box: Box): FilterRights => {
  const me = box.one('person', box.me), limits = limitsOf(box, me)
  return { hideSuppliers: hiddenSupplier(limits), hideCost: noSupplierPrices(box, limits) }
}
export interface ThingsOptions { now?: number; availability?: SupplierAvailability }
/** The rows that may be for sale, in the order of the house, and what makes one of them a product. What all of them share is looked up once. */
export function thingsIn(box: Box, today?: string, opts?: ThingsOptions): { rows: Row[]; make: (row: Row) => Thing | undefined } {
  const house = box.one('house', 'house')!, tables = shopTables(box), at = new Map(tables.map((one, n) => [one.id, n]))
  const me = box.one('person', box.me), limits = limitsOf(box, me), hideNames = hiddenSupplier(limits), hidePrices = noSupplierListPrices(box, limits)
  const stockIndex = hideNames ? undefined : supplierStockIndex(box, opts?.now ?? Date.now())
  // Pre-index import files (haul) and stock batches once per call (O(H + B), zero per-row scans).
  const haulsByRow = new Map<string, string[]>()
  for (const haul of box.all('haul')) {
    if (haul.back) continue
    const tag = `haul:${haul.id}`, seen = new Set<string>()
    for (const line of haul.lines) if (!seen.has(line.row)) { seen.add(line.row); const arr = haulsByRow.get(line.row); if (arr) arr.push(tag); else haulsByRow.set(line.row, [tag]) }
  }
  const batchesByRow = new Map<string, string[]>()
  for (const batch of box.all('batch')) {
    const tag = `batch:${batch.id}`, arr = batchesByRow.get(batch.row)
    if (arr) arr.push(tag); else batchesByRow.set(batch.row, [tag])
  }
  const costVisible = new Map<string, boolean>()
  const seesCostIn = (table: Table, row: Row) => {
    const costId = table.stock?.cost; if (!costId || !table.fields.some((f) => f.id === costId)) return false
    if (!limits.length) return true
    const key = `${table.id}\0${row.id}`
    if (!costVisible.has(key)) costVisible.set(key, seesCell(box, limits, table.id, costId, row))
    return costVisible.get(key)!
  }
  return { rows: box.all('row').filter((one) => !one.bin && at.has(one.table)).sort((a, z) => at.get(a.table)! - at.get(z.table)! || a.order - z.order), make: (row) => {
    const table = tables[at.get(row.table)!]!, one = thingOf(box, house, table, row, today); if (!one) return
    const theirs = hideNames
      ? opts?.availability?.rows[row.id] ?? (row.theirs === 'always' ? { hidden: true as const, orderable: true } : undefined)
      : supplierEntryOf(stockIndex!.stocks.get(row.id), row, false, hidePrices)
    const canCost = seesCostIn(table, row), costId = table.stock?.cost
    const hasCost = canCost && costId ? centsIn(row.values[costId], one.currency) !== undefined : undefined
    const hTags = haulsByRow.get(row.id) ?? [], bTags = batchesByRow.get(row.id) ?? []
    const lTags = !hideNames && theirs && !theirs.hidden ? theirs.lists.map((id) => `list:${id}`) : []
    const sources = hTags.length || bTags.length || lTags.length ? [...hTags, ...bTags, ...lTags] : undefined
    let sellers: string[] | undefined
    if (!hideNames) {
      const fromVal = table.stock?.from ? row.values[table.stock.from] : undefined
      const fromId = typeof fromVal === 'string' && fromVal ? fromVal : Array.isArray(fromVal) && typeof fromVal[0] === 'string' ? fromVal[0] : undefined
      const set = new Set<string>(theirs && !theirs.hidden ? theirs.sellers : [])
      if (fromId) set.add(fromId)
      if (set.size) sellers = [...set]
    }
    return {
      ...one,
      ...(theirs ? { theirs } : {}),
      ...(hasCost !== undefined ? { hasCost } : {}),
      ...(sources ? { sources } : {}),
      ...(sellers ? { sellers } : {}),
    }
  } }
}
export const thingsOf = (box: Box, today?: string, opts?: ThingsOptions): Thing[] => { const { rows, make } = thingsIn(box, today, opts); return rows.flatMap((row) => make(row) ?? []) }
/** The first `few` lines of the whole list, as `inOrder` has it when nobody sorts: what is sold out stands first, so once that many of those are found nothing comes before them.
 *  Every other variant of theirs comes along, and a line for several says the same as in the whole list. Nothing when fewer are sold out: that takes the whole list. */
export function firstThings({ rows, make }: ReturnType<typeof thingsIn>, few: number): Thing[] | undefined {
  const found = new Map<string, Thing>(), lines = new Set<string>(), tables = new Map<string, Table>(), inOne = (table: string, family: string) => `${table}\0${family}`
  for (const row of rows) {
    const one = make(row); if (one?.state !== 'out') continue
    found.set(row.id, one); lines.add(one.family ? inOne(row.table, one.family) : row.id); tables.set(row.table, one.table)
    if (lines.size >= few) return rows.flatMap((each) => { const had = found.get(each.id), table = tables.get(each.table), family = had || !table ? '' : textIn(table, each, table.sell!.family); return had ?? (family && lines.has(inOne(each.table, family)) ? make(each) ?? [] : []) })
  }
}

// ---- the quick views, one at a time, and the filters beside them

export type View = 'all' | 'sell' | 'ask' | 'here' | 'missing' | 'online' | 'off'
export const VIEWS: readonly View[] = ['all', 'sell', 'ask', 'here', 'missing', 'off']
/** A thing nobody counts can be sold: a cup of tea has no shelf. */
export const canSell = (one: Thing) => one.price !== undefined && one.state !== 'out'
export const inView = (one: Thing, view: View): boolean => view === 'all' || (view === 'sell' ? canSell(one) : view === 'ask' ? !canSell(one) : view === 'here' ? (one.level ?? 0) > 0 : view === 'missing' ? one.missing.length > 0 : view === 'online' ? one.online && mayStand(one) : !(one.online && mayStand(one)))
export const countViews = (all: Thing[]): Record<View, number> => Object.fromEntries((['all', 'sell', 'ask', 'here', 'missing', 'online', 'off'] as View[]).map((view) => [view, all.reduce((n, one) => (inView(one, view) ? n + 1 : n), 0)])) as Record<View, number>

export type AvailabilityFilter = 'ours' | 'theirs' | 'none'
export const EXTRA_GAPS = ['supplier', 'buyingPrice', 'model', 'barcode', 'specs', 'origin', 'warranty', 'link', 'article'] as const
export type ExtraGap = typeof EXTRA_GAPS[number]
export interface Picks {
  group?: string[]; brand?: string[]; state?: State[]; miss?: Need[]; gaps?: ExtraGap[]; from?: number; to?: number; table?: string[]
  /** Supplier row ids (`stock.from` or matched supply lists). Ignored when `hideSuppliers` is true. */ supplier?: string[]
  /** Import file (`haul:<id>`), stock batch (`batch:<id>`), or supplier list (`list:<id>`). `list:` ignored when `hideSuppliers` is true. */ batch?: string[]
  /** Only ours / only suppliers (fresh only) / nobody has it. */ source?: AvailabilityFilter
  /** Missing cost value. Ignored when `hideCost` is true. */ noCost?: true
  /** Cost audit check deep link (`no_cost` or `under_cost`). Ignored when `hideCost` is true. */ check?: 'no_cost' | 'under_cost'
  /** Missing detailed category (`sell.specs.kind`). */ noKind?: true
  /** No matched supplier code. Ignored when `hideSuppliers` is true. */ unmatched?: true
}
export const GOODS_FILTER_KEYS = ['view', 'group', 'brand', 'table', 'state', 'miss', 'gaps', 'from', 'to', 'supplier', 'batch', 'source', 'noCost', 'check', 'noKind', 'unmatched'] as const
export const GOODS_URL_KEYS = ['q', ...GOODS_FILTER_KEYS] as const
const SOURCES: readonly AvailabilityFilter[] = ['ours', 'theirs', 'none']
const filterGaps = (list: readonly string[] | undefined, rights?: FilterRights): ExtraGap[] =>
  [...new Set((list ?? []).filter((g): g is ExtraGap => (EXTRA_GAPS as readonly string[]).includes(g) && (!rights?.hideSuppliers || g !== 'supplier') && (!rights?.hideCost || g !== 'buyingPrice')))]
export const picked = (picks: Picks): number => Object.values(picks).filter((one) => (Array.isArray(one) ? one.length : one !== undefined)).length
export const togglePickList = <T extends string>(current: readonly T[] | undefined, item: T): T[] | undefined => {
  const next = new Set(current ?? [])
  if (!next.delete(item)) next.add(item)
  return next.size ? [...next] : undefined
}
/** Parse URL hash query params into filter state, dropping forbidden params so callers cannot probe hidden fields. */
export function parseGoodsQuery(uq: URLSearchParams, rights?: FilterRights): { words: string; view: View; picks: Picks } {
  const picks: Picks = {}, listOf = (k: string) => uq.getAll(k).filter(Boolean)
  if (listOf('group').length) picks.group = listOf('group')
  if (listOf('brand').length) picks.brand = listOf('brand')
  if (listOf('table').length) picks.table = listOf('table')
  if (listOf('state').length) picks.state = listOf('state') as State[]
  if (listOf('miss').length) picks.miss = [...new Set(listOf('miss'))] as Need[]
  const parsedGaps = filterGaps(listOf('gaps'), rights)
  if (parsedGaps.length) picks.gaps = parsedGaps
  const uFrom = uq.get('from'), uTo = uq.get('to')
  if (uFrom && /^\d+$/.test(uFrom)) picks.from = Number(uFrom)
  if (uTo && /^\d+$/.test(uTo)) picks.to = Number(uTo)
  if (!rights?.hideSuppliers && listOf('supplier').length) picks.supplier = listOf('supplier')
  const batches = listOf('batch').filter((id) => !rights?.hideSuppliers || !id.startsWith('list:'))
  if (batches.length) picks.batch = batches
  const src = uq.get('source')
  if (src && (SOURCES as readonly string[]).includes(src)) picks.source = src as AvailabilityFilter
  if (!rights?.hideCost && (uq.get('noCost') === '1' || uq.get('noCost') === 'true')) picks.noCost = true
  const chk = uq.get('check')
  if (!rights?.hideCost && (chk === 'no_cost' || chk === 'under_cost')) picks.check = chk
  if (uq.get('noKind') === '1' || uq.get('noKind') === 'true') picks.noKind = true
  if (!rights?.hideSuppliers && (uq.get('unmatched') === '1' || uq.get('unmatched') === 'true')) picks.unmatched = true
  return { words: uq.get('q') ?? '', view: (uq.get('view') || 'all') as View, picks }
}
export function serializeGoodsPicks(words: string, view: View, picks: Picks, rights?: FilterRights): Record<string, string | string[] | undefined> {
  const batches = rights?.hideSuppliers ? picks.batch?.filter((id) => !id.startsWith('list:')) : picks.batch
  const gaps = filterGaps(picks.gaps, rights)
  return {
    q: words.trim() || undefined,
    view: view === 'all' ? undefined : view,
    group: picks.group,
    brand: picks.brand,
    table: picks.table,
    state: picks.state,
    miss: picks.miss,
    gaps: gaps.length ? gaps : undefined,
    from: picks.from === undefined ? undefined : String(picks.from),
    to: picks.to === undefined ? undefined : String(picks.to),
    supplier: rights?.hideSuppliers ? undefined : picks.supplier,
    batch: batches?.length ? batches : undefined,
    source: picks.source,
    noCost: !rights?.hideCost && picks.noCost ? '1' : undefined,
    check: !rights?.hideCost && picks.check ? picks.check : undefined,
    noKind: picks.noKind ? '1' : undefined,
    unmatched: !rights?.hideSuppliers && picks.unmatched ? '1' : undefined,
  }
}
export const sanitizeSavedPicks = (f: Record<string, string | string[]>, rights?: FilterRights): Picks => {
  const next: Picks = {}
  if (Array.isArray(f.group)) next.group = f.group
  if (Array.isArray(f.brand)) next.brand = f.brand
  if (Array.isArray(f.table)) next.table = f.table
  if (Array.isArray(f.state)) next.state = f.state as State[]
  if (Array.isArray(f.miss)) next.miss = f.miss as Need[]
  if (Array.isArray(f.gaps)) {
    const allowedGaps = filterGaps(f.gaps, rights)
    if (allowedGaps.length) next.gaps = allowedGaps
  }
  if (typeof f.from === 'string' && /^\d+$/.test(f.from)) next.from = Number(f.from)
  if (typeof f.to === 'string' && /^\d+$/.test(f.to)) next.to = Number(f.to)
  if (!rights?.hideSuppliers && Array.isArray(f.supplier)) next.supplier = f.supplier
  if (Array.isArray(f.batch)) {
    const allowed = rights?.hideSuppliers ? f.batch.filter((id) => !id.startsWith('list:')) : f.batch
    if (allowed.length) next.batch = allowed
  }
  if (typeof f.source === 'string' && (SOURCES as readonly string[]).includes(f.source)) next.source = f.source as AvailabilityFilter
  if (!rights?.hideCost && (f.noCost === '1' || f.noCost === 'true')) next.noCost = true
  if (!rights?.hideCost && (f.check === 'no_cost' || f.check === 'under_cost')) next.check = f.check
  if (f.noKind === '1' || f.noKind === 'true') next.noKind = true
  if (!rights?.hideSuppliers && (f.unmatched === '1' || f.unmatched === 'true')) next.unmatched = true
  return next
}
const isBlankCell = (value: unknown) => value == null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && !value.length)
const GAP_HEADINGS: Record<'model' | 'barcode' | 'origin' | 'warranty' | 'link', readonly string[]> = {
  model: ['model', 'mau ma'],
  barcode: ['barcode', 'bar code', 'ma vach', 'ean', 'ean13', 'gtin', 'upc'],
  origin: ['origin', 'country', 'country of origin', 'made in', 'xuat xu', 'noi san xuat', 'nuoc san xuat'],
  warranty: ['warranty', 'bao hanh'],
  link: ['web link', 'url', 'link web', 'duong dan web', 'product link', 'website'],
}
/** What a column's name says, folded once for each name: the counts ask it of every product again, and folding is slow on a phone. */
const headings = new Map<string, { kept: boolean; words: string }>()
function headingOf(field: Field) {
  const key = `${field.name} ${field.id}`, known = headings.get(key)
  if (known) return known
  const said = { kept: /cost|supplier|floor|gia von|gia san|nha cung cap/.test(fold(key)), words: fold(field.name).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() }
  headings.set(key, said)
  return said
}
/** Finds the catalogue column matching an extra missing-info filter (`model`, `barcode`, `origin`, `warranty`, `link`). Never returns cost/supplier/stock/code. */
export function findGapField(table: Table, key: keyof typeof GAP_HEADINGS): Field | undefined {
  const sell = table.sell, stock = table.stock
  const blocked = new Set([table.fields[0]?.id, sell?.price, sell?.was, sell?.code, sell?.brand, sell?.group, sell?.online, stock?.cost, stock?.from, stock?.field].filter((id): id is string => !!id))
  if (key === 'model' && sell?.model && !blocked.has(sell.model)) {
    const exact = table.fields.find((f) => f.id === sell.model)
    if (exact) return exact
  }
  const phrases = GAP_HEADINGS[key]
  return table.fields.find((f) => {
    if (blocked.has(f.id) || !['text', 'long', 'number', 'choice', 'url'].includes(f.type)) return false
    const { kept, words } = headingOf(f)
    if (kept) return false
    if (key === 'link' && f.type === 'url') return true
    return phrases.some((p) => words.includes(p))
  })
}
const hasBuyingQuote = (one: Thing): boolean => {
  if (one.hasCost === true) return true
  if (one.theirs && !one.theirs.hidden && one.theirs.offers.some((o) => o.cents !== undefined)) return true
  return false
}
/** Checks whether a product is missing one of the #1606 extra catalogue fields, honouring caller rights so hidden fields never act as an oracle. */
export function hasMissingGap(one: Thing, gap: ExtraGap, rights?: FilterRights): boolean {
  if (gap === 'supplier') return !rights?.hideSuppliers && !one.sellers?.length
  if (gap === 'buyingPrice') {
    if (rights?.hideCost) return false
    return rights?.hideSuppliers ? one.hasCost === false : !hasBuyingQuote(one) && one.hasCost !== true
  }
  if (gap === 'article') return !one.row.article || (one.row.article.state !== 'done' && one.row.article.state !== 'not_needed')
  if (gap === 'specs') {
    const factIds = one.table.sell?.facts ?? []
    return factIds.length > 0 && factIds.some((id) => isBlankCell(one.row.values[id]))
  }
  const field = findGapField(one.table, gap)
  return !!field && !isFar(one.row, field.id) && isBlankCell(one.row.values[field.id])
}
/** Counts for every pick in the "Missing" filter section, computed in one pass and respecting caller rights. */
export function missingCountsOf(all: readonly Thing[], rights?: FilterRights) {
  const counts: Record<Need | ExtraGap | 'noKind' | 'noCost' | 'unmatched', number> = {
    name: 0, price: 0, picture: 0, group: 0, brand: 0, code: 0, words: 0,
    supplier: 0, buyingPrice: 0, model: 0, barcode: 0, specs: 0, origin: 0, warranty: 0, link: 0, article: 0,
    noKind: 0, noCost: 0, unmatched: 0,
  }
  for (const one of all) {
    for (const need of one.missing) counts[need] += 1
    for (const gap of EXTRA_GAPS) if (hasMissingGap(one, gap, rights)) counts[gap] += 1
    const kindId = one.table.sell?.specs?.kind
    if (kindId && isBlankCell(one.row.values[kindId])) counts.noKind += 1
    if (!rights?.hideCost && one.hasCost === false) counts.noCost += 1
    if (!rights?.hideSuppliers && (!one.theirs || (!one.theirs.hidden && one.theirs.lists.length === 0))) counts.unmatched += 1
  }
  return counts
}
const hasFreshTheirs = (one: Thing): boolean => !one.theirs ? false : one.theirs.hidden ? one.theirs.orderable : (one.theirs.qty !== undefined && one.theirs.qty > 0) || one.theirs.hasUnknownQty
/** Every word somewhere in it, without its accents: "noi 24" finds "Nồi inox 24 cm". A code may be typed with or without its dashes. */
export function says(one: Pick<Thing, 'name' | 'code' | 'brand' | 'group' | 'codes'>, words: string): boolean {
  const text = fold(`${one.name} ${one.code} ${one.brand} ${one.group}`), bare = fold(one.codes.join(' ')).replace(/[-.\s]/g, '')
  // A whole code, however it was scanned.
  const whole = words.length > 6 && plainCode(words); if (whole && one.codes.some((code) => plainCode(code) === whole)) return true
  return fold(words).split(/\s+/).filter(Boolean).every((word) => text.includes(word) || (word.length > 2 && bare.includes(word.replace(/[-.]/g, ''))))
}
export const sift = (all: Thing[], view: View, words: string, picks: Picks, rights?: FilterRights): Thing[] => {
  const activeBatches = rights?.hideSuppliers ? picks.batch?.filter((id) => !id.startsWith('list:')) : picks.batch
  return all.filter((one) => {
    if (!inView(one, view) || !says(one, words)) return false
    if (picks.group?.length && !picks.group.includes(one.group)) return false
    if (picks.brand?.length && !picks.brand.includes(one.brand)) return false
    if (picks.table?.length && !picks.table.includes(one.table.id)) return false
    if (picks.state?.length && !picks.state.includes(one.state)) return false
    if (picks.miss?.length && !picks.miss.every((need) => one.missing.includes(need))) return false
    const activeGaps = filterGaps(picks.gaps, rights)
    if (activeGaps.length && !activeGaps.every((gap) => hasMissingGap(one, gap, rights))) return false
    if (picks.from !== undefined && (one.price ?? -1) < picks.from) return false
    if (picks.to !== undefined && (one.price ?? Infinity) > picks.to) return false
    if (!rights?.hideSuppliers && picks.supplier?.length && !one.sellers?.some((s) => picks.supplier!.includes(s))) return false
    if (activeBatches?.length && !one.sources?.some((s) => activeBatches.includes(s))) return false
    if (picks.source) {
      const oursHas = (one.level ?? 0) > 0, theirsHas = hasFreshTheirs(one)
      if (picks.source === 'ours' && !(oursHas && !theirsHas)) return false
      if (picks.source === 'theirs' && !(!oursHas && theirsHas)) return false
      if (picks.source === 'none' && (oursHas || theirsHas)) return false
    }
    if (!rights?.hideCost && picks.noCost && one.hasCost !== false) return false
    if (picks.noKind && (!one.table.sell?.specs?.kind || textIn(one.table, one.row, one.table.sell.specs.kind) !== '')) return false
    if (!rights?.hideSuppliers && picks.unmatched && one.theirs && !one.theirs.hidden && one.theirs.lists.length > 0) return false
    return true
  })
}
export interface SourceOption { value: string; label: string; many: number }
export function supplierOptionsOf(all: Thing[], box: Here, hideNames?: boolean): SourceOption[] {
  if (hideNames) return []
  const counts = new Map<string, number>(), names = new Map<string, string>()
  for (const one of all) {
    if (one.theirs && !one.theirs.hidden) for (const o of one.theirs.offers) if (!names.has(o.seller)) names.set(o.seller, o.who)
    for (const s of one.sellers ?? []) counts.set(s, (counts.get(s) ?? 0) + 1)
  }
  const labelOf = (id: string) => {
    const cached = names.get(id); if (cached) return cached
    const row = box.one('row', id), table = row && box.one('table', row.table), first = table?.fields[0]?.id
    const v = first ? row?.values[first] : undefined
    return typeof v === 'string' && v.trim() ? v.trim() : id
  }
  return [...counts.entries()].map(([value, many]) => ({ value, label: labelOf(value), many })).sort((a, z) => z.many - a.many || a.label.localeCompare(z.label))
}
export function batchOptionsOf(all: Thing[], box: Here, hideNames: boolean | undefined, kindLabels: { file: string; lot: string; list: string }): SourceOption[] {
  const counts = new Map<string, number>()
  for (const one of all) for (const tag of one.sources ?? []) {
    if (hideNames && tag.startsWith('list:')) continue
    counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  if (!counts.size) return []
  const labels = new Map<string, string>()
  for (const h of box.all('haul')) if (counts.has(`haul:${h.id}`)) labels.set(`haul:${h.id}`, `${kindLabels.file}: ${h.file}`)
  for (const b of box.all('batch')) if (counts.has(`batch:${b.id}`)) labels.set(`batch:${b.id}`, `${kindLabels.lot}: ${b.code || b.came || b.id}`)
  if (!hideNames) for (const s of box.all('supply')) if (counts.has(`list:${s.id}`)) labels.set(`list:${s.id}`, `${kindLabels.list}: ${s.name}`)
  return [...counts.entries()].map(([value, many]) => ({ value, label: labels.get(value) ?? value, many })).sort((a, z) => z.many - a.many || a.label.localeCompare(z.label))
}
export interface ChipItem { key: keyof Picks; label: string }
export function filterChipsOf(
  picks: Picks,
  rights: FilterRights,
  names: {
    group: string; brand: string; table: string; state: string; missing: string; from: string; to: string
    supplier: string; batch: string; source: string; sourceOurs: string; sourceTheirs: string; sourceNone: string
    noCost: string; noKind?: string; unmatched: string; stateLabel: (s: State) => string; needLabel: (n: Need) => string; gapLabel?: (g: ExtraGap) => string
    money: (cents: number) => string; supplierName: (id: string) => string; batchName: (id: string) => string
  },
): ChipItem[] {
  const out: ChipItem[] = []
  if (picks.group?.length) out.push({ key: 'group', label: `${names.group}: ${picks.group.join(', ')}` })
  if (picks.brand?.length) out.push({ key: 'brand', label: `${names.brand}: ${picks.brand.join(', ')}` })
  if (picks.table?.length) out.push({ key: 'table', label: `${names.table}: ${picks.table.length}` })
  if (!rights.hideSuppliers && picks.supplier?.length) out.push({ key: 'supplier', label: `${names.supplier}: ${picks.supplier.map(names.supplierName).join(', ')}` })
  const activeBatches = rights.hideSuppliers ? picks.batch?.filter((id) => !id.startsWith('list:')) : picks.batch
  if (activeBatches?.length) out.push({ key: 'batch', label: `${names.batch}: ${activeBatches.map(names.batchName).join(', ')}` })
  if (picks.source) out.push({ key: 'source', label: `${names.source}: ${picks.source === 'ours' ? names.sourceOurs : picks.source === 'theirs' ? names.sourceTheirs : names.sourceNone}` })
  if (picks.state?.length) out.push({ key: 'state', label: `${names.state}: ${picks.state.map(names.stateLabel).join(', ')}` })
  if (picks.miss?.length) out.push({ key: 'miss', label: `${names.missing}: ${picks.miss.map(names.needLabel).join(' + ')}` })
  const activeGaps = filterGaps(picks.gaps, rights)
  if (activeGaps.length && names.gapLabel) out.push({ key: 'gaps', label: `${names.missing}: ${activeGaps.map(names.gapLabel).join(' + ')}` })
  if (!rights.hideCost && picks.noCost) out.push({ key: 'noCost', label: names.noCost })
  if (picks.noKind && names.noKind) out.push({ key: 'noKind', label: names.noKind })
  if (!rights.hideSuppliers && picks.unmatched) out.push({ key: 'unmatched', label: names.unmatched })
  if (picks.from !== undefined) out.push({ key: 'from', label: `${names.from} ${names.money(picks.from)}` })
  if (picks.to !== undefined) out.push({ key: 'to', label: `${names.to} ${names.money(picks.to)}` })
  return out
}
export interface Heap { name: string; many: number; tone?: Tone }
export function heapsOf(all: Thing[], by: 'group' | 'brand'): Heap[] {
  const out = new Map<string, Heap>()
  for (const one of all) { const had = out.get(one[by]); if (had) had.many += 1; else out.set(one[by], { name: one[by], many: 1, ...(by === 'group' && one.tone ? { tone: one.tone } : {}) }) }
  return [...out.values()].filter((one) => one.name).sort((a, z) => z.many - a.many || a.name.localeCompare(z.name))
}

// ---- the columns

export type Sort = { by: string; down: boolean } | null
/** The ones that every table can show, in the order they stand. `field:<id>` is any other column of the table, `channel:<id>` a price elsewhere. */
export const COLUMNS = ['picture', 'name', 'code', 'brand', 'group', 'state', 'level', 'theirs', 'price'] as const
export interface Column { id: string; name: string; /** Figures stand right. */ number?: true; field?: Field; channel?: string }
/** What can be chosen here: only what somebody may see arrives at all, so a hidden column is not in the list either. */
export function columnsOf(tables: Table[], say: (id: string) => string): Column[] {
  const sell = tables.map((one) => one.sell!), used = new Set(sell.flatMap((one) => [one.price, one.group, one.picture, one.code, one.brand, one.online, ...(one.channels ?? []).map((each) => each.field)])), has = (key: keyof Sells) => tables.some((one) => fieldOf(one, one.sell![key] as string | undefined))
  const counts = tables.some(stockOf), fixed: [string, boolean, true?][] = [['picture', has('picture')], ['name', true], ['code', has('code')], ['brand', has('brand')], ['group', has('group')], ['state', counts], ['level', counts, true], ['theirs', counts, true], ['price', true, true]]
  const channels = new Map(sell.flatMap((one) => (one.channels ?? []).map((each) => [each.id, each.name] as const))), names = new Set<string>()
  const fields = tables.flatMap((one) => one.fields.slice(1).filter((each) => !used.has(each.id) && each.id !== one.stock?.field && !['picture', 'file', 'long'].includes(each.type)).map((each): Column => ({ id: `field:${each.id}`, name: each.name, field: each, ...(['number', 'money', 'percent', 'sum'].includes(each.type) ? { number: true as const } : {}) }))).filter((one) => !names.has(one.id) && names.add(one.id))
  return [...fixed.flatMap(([id, there, number]): Column[] => (there ? [{ id, name: say(id), ...(number ? { number } : {}) }] : [])), ...[...channels].map(([id, name]): Column => ({ id: `channel:${id}`, name, number: true, channel: id })), { id: 'full', name: say('full') }, ...(has('online') ? [{ id: 'online', name: say('online') }] : []), { id: 'pace', name: say('pace'), number: true as const }, ...fields].filter((one) => one.id !== 'pace' || counts)
}
/** What stands there until somebody chooses: the prices of every channel, and whether it is ready to be sold. Brand and code stand under the name, how it
    stands under how many are left. */
export const usual = (all: Column[]): string[] => all.filter((one) => !one.field && !['pace', 'online', 'brand', 'code', 'state'].includes(one.id)).map((one) => one.id)
const WIDE: Record<string, number> = { picture: 64, name: 250, group: 150, level: 104, theirs: 150, state: 126, price: 116, full: 180, brand: 126, code: 150, online: 110, pace: 104 }
/** What of the usual columns has room: the prices of further channels go first, the last of them before the others, then the group, then what is
    missing. The name, how many are left and the price always stand there. `tick`: the width of what stands before the first. */
export function fitting(columns: Column[], room: number, tick = 44): Column[] {
  const wide = (some: Column[]) => some.reduce((sum, one) => sum + (WIDE[one.id] ?? 124), tick), out = [...columns]
  for (const id of [...columns.flatMap((one) => (one.channel ? [one.id] : [])).reverse(), 'group', 'full']) { if (wide(out) <= room) break; const at = out.findIndex((one) => one.id === id); if (at >= 0) out.splice(at, 1) }
  return out
}
/** What a column sorts by. Nothing there stands last, whichever way it is turned. */
export function worthOf(one: Thing, column: string): string | number | undefined {
  if (column === 'name') return one.name
  if (column === 'state') return { out: 0, low: 1, fine: 2, blank: 3 }[one.state]
  if (column === 'level') return one.level
  if (column === 'theirs') {
    const t = one.theirs; if (!t) return undefined
    if (t.hidden) return t.orderable ? 1 : t.stale ? 0 : undefined
    return t.qty !== undefined ? 10 + t.qty : t.hasUnknownQty ? 9 : t.staleOnly ? (t.staleQty !== undefined ? 1 + t.staleQty / 1_000_000 : 0.5) : t.orderable ? 0.1 : undefined
  }
  if (column === 'price') return one.price
  if (column === 'full') return one.missing.length
  if (column === 'online') return one.online && mayStand(one) ? 1 : 0
  if (column === 'pace') return one.item?.pace
  if (column === 'code' || column === 'brand' || column === 'group') return one[column] || undefined
  if (column.startsWith('channel:')) return one.prices.find((each) => each.id === column.slice(8))?.cents
  const value = one.row.values[column.slice(6)]; return typeof value === 'number' ? value : textIn(one.table, one.row, column.slice(6)) || undefined
}
/** Unsorted, a shelf that needs a hand stands on top: what is out, then what is low. */
export function inOrder(all: Thing[], sort: Sort): Thing[] {
  const by = sort?.by ?? 'state', turn = sort?.down ? -1 : 1, rank = (one: Thing) => (sort ? worthOf(one, by) : one.state === 'out' ? 0 : one.state === 'low' ? 1 : 2)
  return all.map((one, n) => ({ one, n, at: rank(one) })).sort((a, z) => (a.at === undefined || z.at === undefined ? Number(a.at === undefined) - Number(z.at === undefined) : typeof a.at === 'string' || typeof z.at === 'string' ? String(a.at).localeCompare(String(z.at), undefined, { numeric: true }) * turn : (a.at - z.at) * turn) || a.n - z.n).map(({ one }) => one)
}
export const nextSort = (sort: Sort, by: string): Sort => (sort?.by !== by ? { by, down: false } : sort.down ? null : { by, down: true })
