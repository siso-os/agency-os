// origin: a partner's screen, taken over as code and set on the box.
// Everything for sale as one list: what each thing says of itself, whether it can be sold, what is missing, and the views and filters over it.
// No page in here. A price is read where the counter reads it, so the two never differ.
import { discounted } from '../prices/round.ts'
import { minorDigits } from '@siso-blocks/bos'
import type { Channel, Deal, Field, House, Row, Sells, Table, Tone } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import { plainCode } from '../base/code.ts'
import { fold } from '../base/fold.ts'
import { itemOf, type Item } from '../stock/shelf.ts'
import { stockOf } from '../stock/stock.ts'
import { setFree } from '../making/recipe.ts'
import { dealOn } from '../goods-prices/deals.ts'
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
  const sell: Sells = table.sell!, blank = (id: string | undefined) => { if (!fieldOf(table, id)) return false; const value = row.values[id!]; return value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length) }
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
export function thingsOf(box: Box, today?: string): Thing[] {
  const house = box.one('house', 'house')!, tables = shopTables(box), at = new Map(tables.map((one, n) => [one.id, n]))
  return box.all('row').filter((one) => !one.bin && at.has(one.table)).sort((a, z) => at.get(a.table)! - at.get(z.table)! || a.order - z.order).flatMap((row) => { const one = thingOf(box, house, tables[at.get(row.table)!]!, row, today); return one ? [one] : [] })
}

// ---- the quick views, one at a time, and the filters beside them

export type View = 'all' | 'sell' | 'ask' | 'here' | 'missing' | 'online' | 'off'
export const VIEWS: readonly View[] = ['all', 'sell', 'ask', 'here', 'missing', 'off']
/** A thing nobody counts can be sold: a cup of tea has no shelf. */
export const canSell = (one: Thing) => one.price !== undefined && one.state !== 'out'
export const inView = (one: Thing, view: View): boolean => view === 'all' || (view === 'sell' ? canSell(one) : view === 'ask' ? !canSell(one) : view === 'here' ? (one.level ?? 0) > 0 : view === 'missing' ? one.missing.length > 0 : view === 'online' ? one.online && mayStand(one) : !(one.online && mayStand(one)))
export const countViews = (all: Thing[]): Record<View, number> => Object.fromEntries((['all', 'sell', 'ask', 'here', 'missing', 'online', 'off'] as View[]).map((view) => [view, all.reduce((n, one) => (inView(one, view) ? n + 1 : n), 0)])) as Record<View, number>

export interface Picks { group?: string[]; brand?: string[]; state?: State[]; miss?: Need[]; from?: number; to?: number; table?: string[] }
export const picked = (picks: Picks): number => Object.values(picks).filter((one) => (Array.isArray(one) ? one.length : one !== undefined)).length
/** Every word somewhere in it, without its accents: "noi 24" finds "Nồi inox 24 cm". A code may be typed with or without its dashes. */
export function says(one: Pick<Thing, 'name' | 'code' | 'brand' | 'group' | 'codes'>, words: string): boolean {
  const text = fold(`${one.name} ${one.code} ${one.brand} ${one.group}`), bare = fold(one.codes.join(' ')).replace(/[-.\s]/g, '')
  // A whole code, however it was scanned.
  const whole = words.length > 6 && plainCode(words); if (whole && one.codes.some((code) => plainCode(code) === whole)) return true
  return fold(words).split(/\s+/).filter(Boolean).every((word) => text.includes(word) || (word.length > 2 && bare.includes(word.replace(/[-.]/g, ''))))
}
export const sift = (all: Thing[], view: View, words: string, picks: Picks): Thing[] => all.filter((one) =>
  inView(one, view) && says(one, words) && (!picks.group?.length || picks.group.includes(one.group)) && (!picks.brand?.length || picks.brand.includes(one.brand)) && (!picks.table?.length || picks.table.includes(one.table.id)) &&
  (!picks.state?.length || picks.state.includes(one.state)) && (!picks.miss?.length || picks.miss.some((need) => one.missing.includes(need))) && (picks.from === undefined || (one.price ?? -1) >= picks.from) && (picks.to === undefined || (one.price ?? Infinity) <= picks.to))
export interface Heap { name: string; many: number; tone?: Tone }
export function heapsOf(all: Thing[], by: 'group' | 'brand'): Heap[] {
  const out = new Map<string, Heap>()
  for (const one of all) { const had = out.get(one[by]); if (had) had.many += 1; else out.set(one[by], { name: one[by], many: 1, ...(by === 'group' && one.tone ? { tone: one.tone } : {}) }) }
  return [...out.values()].filter((one) => one.name).sort((a, z) => z.many - a.many || a.name.localeCompare(z.name))
}

// ---- the columns

export type Sort = { by: string; down: boolean } | null
/** The ones that every table can show, in the order they stand. `field:<id>` is any other column of the table, `channel:<id>` a price elsewhere. */
export const COLUMNS = ['picture', 'name', 'code', 'brand', 'group', 'state', 'level', 'price'] as const
export interface Column { id: string; name: string; /** Figures stand right. */ number?: true; field?: Field; channel?: string }
/** What can be chosen here: only what somebody may see arrives at all, so a hidden column is not in the list either. */
export function columnsOf(tables: Table[], say: (id: string) => string): Column[] {
  const sell = tables.map((one) => one.sell!), used = new Set(sell.flatMap((one) => [one.price, one.group, one.picture, one.code, one.brand, one.online, ...(one.channels ?? []).map((each) => each.field)])), has = (key: keyof Sells) => tables.some((one) => fieldOf(one, one.sell![key] as string | undefined))
  const counts = tables.some(stockOf), fixed: [string, boolean, true?][] = [['picture', has('picture')], ['name', true], ['code', has('code')], ['brand', has('brand')], ['group', has('group')], ['state', counts], ['level', counts, true], ['price', true, true]]
  const channels = new Map(sell.flatMap((one) => (one.channels ?? []).map((each) => [each.id, each.name] as const))), names = new Set<string>()
  const fields = tables.flatMap((one) => one.fields.slice(1).filter((each) => !used.has(each.id) && each.id !== one.stock?.field && !['picture', 'file', 'long'].includes(each.type)).map((each): Column => ({ id: `field:${each.id}`, name: each.name, field: each, ...(['number', 'money', 'percent', 'sum'].includes(each.type) ? { number: true as const } : {}) }))).filter((one) => !names.has(one.id) && names.add(one.id))
  return [...fixed.flatMap(([id, there, number]): Column[] => (there ? [{ id, name: say(id), ...(number ? { number } : {}) }] : [])), ...[...channels].map(([id, name]): Column => ({ id: `channel:${id}`, name, number: true, channel: id })), { id: 'full', name: say('full') }, ...(has('online') ? [{ id: 'online', name: say('online') }] : []), { id: 'pace', name: say('pace'), number: true as const }, ...fields].filter((one) => one.id !== 'pace' || counts)
}
/** What stands there until somebody chooses: the prices of every channel, and whether it is ready to be sold. Brand and code stand under the name, how it
    stands under how many are left. */
export const usual = (all: Column[]): string[] => all.filter((one) => !one.field && !['pace', 'online', 'brand', 'code', 'state'].includes(one.id)).map((one) => one.id)
const WIDE: Record<string, number> = { picture: 64, name: 250, group: 150, level: 104, state: 126, price: 116, full: 180, brand: 126, code: 150, online: 110, pace: 104 }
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
