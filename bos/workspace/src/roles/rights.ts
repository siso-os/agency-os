// origin: siso build. What roles allow. The owner has full access. Of several the
// most generous wins; what no role gives is not there. An agent is held to its own roles and to those of whoever it works for. Pure: only
// `server/sight.ts` asks here for the server, and the page asks the same to show what it will be told.
import { PROJECT_HEALTH } from '../base/model.ts'
import { fold } from '../base/fold.ts'
import { GATHERED_ROLE_ME, gatheredRoleOwn, gatheredRoleSees } from '../base/gather-said.ts'
import { same } from '../base/merge.ts'
import { salesChannelOf, sellerOf } from '../base/sold-by.ts'
import { cutsAt } from '../till/cuts.ts'
import { priceFor } from '../trade/price.ts'
import { dealFields } from '../goods-prices/deals.ts'
import type { Errand, Care, Claim, Amend, Batch, Bill, Buy, Call, Card, Change, Checklist, Column, Day, Deed, Doc, Drawer, Field, Gate, Goal, House, Job, Kind, Kinds, Letter, Lot, Message, Notice, Order, Pair, PriceTag, Parcel, Part, Past, Payment, Person, Role, RolePart, Round, Row, Invoice, Supply, Rule, Site, Slip, Stock, Scan, StoreSlip, Table, Test, Thread, Trip, Turn, View, Visit, PayRun, Share, Terms, Wait } from '../base/model.ts'
import type { Make } from '../making/kinds.ts'
import { isAbove, isOwner, type World } from '../base/line.ts'
import { ledBy } from '../base/teams.ts'
import { sharedWith } from '../base/seen.ts'
import type { Chosen } from '../print/onto.ts'
import { assigned, assignee, billCustomer, follows, sellers } from './assignment.ts'
import { exceptions, principals, restricted } from './exceptions.ts'
import { columnIn, COSTLESS, isAmount, limitsOf, type Limit } from './limits.ts'
import { FULL, READ, lotOf, OWN, owedOf, PART, PARTS, tableLot } from './things.ts'

export { columnIn, isAmount, limitsOf, type Limit }

type Any = Kinds[Kind]
/** Nothing at all is kept from them. */
const free = (limits: Limit[]) => !limits.length && limits !== COSTLESS
export const costless = (limits: Limit[]) => limits === COSTLESS
/** What this role hides: the cost of a thing, and with it what is worked out from it. */
const plains = new WeakMap<Table[], Role[]>()
function plain(here: World): Role[] {
  const tables = here.all('table'), had = plains.get(tables)
  if (had) return had
  const role: Role = { id: '', name: '', icon: '', order: 0, opens: [], parts: {}, by: '', at: 0, tables: Object.fromEntries(tables.map((t) => [t.id, { ...FULL, columns: t.stock?.cost ? { [t.stock.cost]: 'hidden' as const } : {} }])) }, made = [role]
  plains.set(tables, made)
  return made
}
export const holds = (here: World, me: Person | undefined, role: string): boolean => !!me && principals(here, me).some(p => p.roles?.includes(role))

const best = (lots: Lot[]): Lot['sees'] => (lots.some((one) => one.sees === 'all') ? 'all' : lots.some((one) => one.sees === 'own') ? 'own' : 'none')
const partOf = ({ roles }: Limit, part: RolePart) => best(roles.map((role) => lotOf(role, part)))
/** Every limit lets them see all of it. */
const whole = (limits: Limit[], part: RolePart) => limits.every((one) => partOf(one, part) === 'all')

/** They are shown what customers owe, by the bills of the business or by that alone (`owedOf` in `things.ts`). Nothing of a supplier comes with it. */
export const showsOwed = (limits: Limit[]): boolean => limits.length > 0 && limits.every((one) => partOf(one, 'bills') === 'all' || partOf(one, 'owed') === 'all')
/** This person, or an agent that works for them. */
const mine = (here: World, who: Person, id: string | undefined): boolean => { if (!id) return false; if (id === who.id) return true; const one = here.one('person', id); return !!one?.agent && one.boss === who.id }
/** With customers, orders and rows, whoever leads a team has those of everybody in it as their own: it is they who look after them. */
const near = (here: World, who: Person, id: string | undefined): boolean => mine(here, who, id) || (!!id && ledBy(here, who.id).has(id))
const words = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : value ? [String(value)] : [])
/** Their name stands on it, or they put it in. */
function ownRow(here: World, who: Person, row: Row): boolean {
  const rule = here.one('table', row.table)?.assignment
  if (rule) return assigned(here, who.id, row, rule)
  if (near(here, who, row.maker)) return true
  return !!here.one('table', row.table)?.fields.some((field) => field.type === 'person' && words(row.values[field.id]).some((id) => near(here, who, id)))
}
const reads = (here: World, limit: Limit, role: Role, row: Row): boolean => { const { sees } = tableLot(role, row.table); return sees === 'all' || (sees === 'own' && ownRow(here, limit.who, row)) }

// ---- columns

const blinds = new WeakMap<Table, Map<string, { roles: Role[]; tables: Table[]; hidden: Set<string> }>>(), NO = new Set<string>()
const seesTable = (roles: Role[], table: string) => roles.filter((role) => tableLot(role, table).sees !== 'none')
/** The columns none of these roles shows. What is worked out of one that is hidden would give it away, so it is hidden too. */
function hiddenIn(here: World, roles: Role[], table: Table, read?: string[], deep = 0): Set<string> {
  const key = `${roles.map((one) => one.id).join(' ')} ${deep}`, tables = here.all('table'), by = blinds.get(table) ?? new Map<string, { roles: Role[]; tables: Table[]; hidden: Set<string> }>(), had = by.get(key)
  if (had && had.tables === tables && had.roles.length === roles.length && had.roles.every((one, n) => one === roles[n])) return had.hidden
  const hidden = new Set(table.fields.filter((field) => roles.every((role) => columnIn(tableLot(role, table.id), field, role.id) === 'hidden')).map((one) => one.id))
  if (roles.length && read) for (const field of table.fields) if (read.includes(table.id + '.' + field.id)) hidden.delete(field.id)
  const named = (on: Table, name: string) => on.fields.find((one) => fold(one.name) === fold(name.trim()))
  const covered = (path: string): boolean => {
    const own = named(table, path)
    if (own && hidden.has(own.id)) return true
    // "Order.Cost" reads a column over there: through a link, or back from a table that links here.
    const dot = path.indexOf('.')
    if (dot < 0) return false
    if (deep > 3) return true
    const link = named(table, path.slice(0, dot)), said = fold(path.slice(0, dot).trim())
    return tables.some((other) => (link?.to === other.id || fold(other.name) === said) && other.id !== table.id && ((one) => !!one && hiddenIn(here, seesTable(roles, other.id), other, read, deep + 1).has(one.id))(named(other, path.slice(dot + 1))))
  }
  for (let more = true; more;) { more = false; for (const field of table.fields) if (!hidden.has(field.id) && ((field.type === 'sum' && [...(field.sum ?? '').matchAll(/\{([^}]+)\}/g)].some(([, path]) => covered(path!))) || (field.type === 'live' && !!field.of && hidden.has(field.of)))) { hidden.add(field.id); more = true } }
  by.set(key, { roles, tables, hidden }); blinds.set(table, by)
  return hidden
}
/** The columns of a table, or of one row in it, that somebody does not see. Nothing: all of them, because the table is gone and nobody can say. */
export function blind(here: World, limits: Limit[], table: string, row?: Row): Set<string> | null {
  if (free(limits)) return NO
  const on = here.one('table', table)
  if (!on) return null
  if (!limits.length) return hiddenIn(here, plain(here), on)
  // A row that is not theirs yet is judged like the table.
  const all = limits.map((limit) => { const theirs = row ? limit.roles.filter((role) => reads(here, limit, role, row)) : []; return hiddenIn(here, theirs.length ? theirs : seesTable(limit.roles, table), on, limit.read) })
  return all.length === 1 ? all[0]! : new Set(all.flatMap((one) => [...one]))
}
/** They see this column in this row; without the row, in every row there may have been. A column that is gone may have held anything. */
export function seesCell(here: World, limits: Limit[], table: string, field: string, row?: Row): boolean {
  if (free(limits)) return true
  const hidden = blind(here, limits, table, row)
  return !!hidden && !hidden.has(field) && !!here.one('table', table)?.fields.some((one) => one.id === field) && (!!row || limits.every(({ roles }) => best(roles.map((role) => tableLot(role, table))) === 'all'))
}
/** They see every row and every column of it. */
export const openTable = (here: World, limits: Limit[], table: string | undefined): boolean => limits.every(({ roles }) => best(roles.map((role) => tableLot(role, table ?? ''))) === 'all') && !blind(here, limits, table ?? '')?.size
const seenTable = (limits: Limit[], table: string) => limits.every(({ roles }) => seesTable(roles, table).length > 0)

// ---- files

/** Where a file hangs: in a cell of a row, on a message, on words to a customer. Worked out once for each list. */
type Cell = { row: Row; field: string } | { message: Message } | { turn: Turn }
const hung = new WeakMap<object, Map<string, Cell[]>>()
function cells<T extends object>(list: T[], of: (one: T) => [string, Cell][]): Map<string, Cell[]> { let by = hung.get(list); if (!by) { by = new Map(); for (const one of list) for (const [id, cell] of of(one)) { const had = by.get(id); if (had) had.push(cell); else by.set(id, [cell]) } hung.set(list, by) } return by }
const inCell = (value: unknown): string[] => words(value).map((one) => one.replace(/^kept:/, ''))
const hangs = (here: World, id: string): Cell[] => [
  ...(cells(here.all('row'), (row) => Object.entries(row.values).flatMap(([field, value]) => (typeof value === 'string' || Array.isArray(value) ? inCell(value).map((one): [string, Cell] => [one, { row, field }]) : []))).get(id) ?? []),
  ...(cells(here.all('message'), (message) => (message.files ?? []).map((one) => [one, { message }])).get(id) ?? []),
  ...(cells(here.all('turn'), (turn) => (turn.files ?? []).map((one) => [one, { turn }])).get(id) ?? []),
]

// ---- what is seen

/** Of the pages of writing they see only those shared with them. */
export const sharedOnly = (here: World, me: Person | undefined): boolean => { if (me?.access === 'guest') return true; const limits = limitsOf(here, me); return limits.some((one) => partOf(one, 'docs') === 'own') && limits.every((one) => partOf(one, 'docs') !== 'none') }

type Sees = (of: Kind, item: Any) => boolean
/** Do their roles let them see it? `sees` is asked of what it hangs on; whether they would see it without any role is not asked here. */
const forOrder = (here: World, limits: Limit[], id: string | undefined, sees: Sees): boolean => { const order = here.one('order', id); return !!order && sees('order', order) && limits.every(({ roles }) => roles.some((role) => lotOf(role, 'orders').change)) }
/** The orders of the slips that came or went, when nothing else about the row did. '' for a slip of no order. */
function slipsOnly(was: Row, now: Row): string[] {
  const [less, more] = [was.slips ?? [], now.slips ?? []].sort((a, z) => a.length - z.length) as [Slip[], Slip[]]
  return moved(was, now).every((key) => ['slips', 'at', 'by'].includes(key)) && same(more.slice(0, less.length), less) ? more.slice(less.length).map((one) => one.order ?? '') : []
}
/** How it went when somebody was asked for money they owe: whoever keeps the bills may write that down as well, though customers are not theirs to change. How far a customer is stays with customers. */
const isChase = (of: Kind, ...sides: (Any | null)[]) => of === 'call' && sides.every((one) => !one || (!!(one as Call).owed && !(one as Call).stage))
export const hiddenSupplier = (limits: Limit[]) => limits.some(({ roles }) => roles.every(role => role.hideSuppliers))
/** They are told neither who we buy from nor what we pay: no name on anything, no page of suppliers, no cost. */
export function knowsNoSuppliers(here: World, me: Person): boolean {
  const limits = limitsOf(here, me), makers = goodsTables(here).flatMap(({ stock, fields }) => fields.find((one) => one.id === stock?.from)?.to ?? [])
  return hiddenSupplier(limits) && noSupplierPrices(here, limits) && makers.every((table) => limits.some(({ roles }) => !seesTable(roles, table).length))
}
/** What is only about a supplier: their list, their papers, their bank, and what we and they owe one another. */
const OF_SUPPLIERS = new Set<Kind>(['supply', 'pair', 'sellAsk', 'invoice', 'supplierBank', 'supplierCredit', 'shipment', 'offset', 'triOffset'])
/** The bank and the books: they name everybody who was paid, and what the goods came to. */
const BOOKS = new Set<Kind>(['entry', 'statement', 'habit', 'odd', 'journal', 'closing', 'handed'])
/** Kinds that somebody who may not know the suppliers is given nothing of. */
export const shutFrom = (limits: Limit[], of: Kind): boolean => (OF_SUPPLIERS.has(of) || BOOKS.has(of)) && hiddenSupplier(limits)
// A supplier may also be a customer. A phone field alone is not evidence
// of a sale. Index the actual links once per immutable order list.
const customers = new WeakMap<Order[], Set<string>>()
function hasOrder(here: World & { hasOrderForRow?: (id: string) => boolean; linked?: (kind: 'order', field: 'row', id: string) => Order[] | undefined }, id: string) {
  if (here.hasOrderForRow) return here.hasOrderForRow(id)
  const linked = here.linked?.('order', 'row', id)
  if (linked) return linked.length > 0
  const orders = here.all('order')
  let ids = customers.get(orders)
  if (!ids) {
    ids = new Set<string>()
    for (const order of orders) if (order.row) ids.add(order.row)
    customers.set(orders, ids)
  }
  return ids.has(id)
}
const suppliers = new WeakMap<Buy[], { lists: Supply[]; ids: Set<string> }>()
function supplierRow(here: World, id: string) {
  const buys = here.all('buy'), lists = here.all('supply')
  let index = suppliers.get(buys)
  if (!index || index.lists !== lists) {
    const ids = new Set(lists.map(s => s.seller))
    for (const b of buys) if (b.from) ids.add(b.from)
    suppliers.set(buys, index = { lists, ids })
  }
  return index.ids.has(id)
}
/** A customer who is somebody we buy from, and never bought a thing: their name, and what they owe, gives the supplier away. */
const onlySupplier = (here: World, id: string) => (supplierRow(here, id) || !!here.one('buyer', id)?.seller) && !hasOrder(here, id)
const isGoods = (of: Kind) => of === 'batch' || of === 'piece' || of === 'trip'
/** What a thing cost is not for these roles: amounts are kept from them, or one column with an amount in it is. */
const noCost = (here: World, limits: Limit[], row: Row | undefined): boolean => !row || limits === COSTLESS || !!here.one('table', row.table)?.fields.some((field) => isAmount(field) && blind(here, limits, row.table, row)?.has(field.id)) || limits.some(({ roles }) => seesTable(roles, row.table).every((role) => tableLot(role, row.table).money === 'hidden'))
/** One of the things in it has a cost that is not for them: then none of its money is. */
export const noPrices = (here: World, limits: Limit[], buy: Buy): boolean => !free(limits) && !toldPrices(limits) && (buy.lines.length ? buy.lines.some((line) => { const row = here.one('row', line.stock); return noCost(here, limits, row) }) : noSupplierPrices(here, limits))
/** What of a purchase is money, line by line of those that say a price. */
const moneyIn = (buy: Buy | null) => (buy ? [buy.off ?? 0, buy.extra ?? 0, buy.tops ?? null, buy.vat ?? 0, buy.paid ?? null, (buy.fixes ?? []).length, buy.lines.flatMap(({ id, price, percent, off }) => (price === undefined && !percent && !off ? [] : [[id, price ?? null, percent ?? 0, off ?? 0]]))] : [0, 0, null, 0, null, 0, []])
const cheapless = ({ credits: _credits, off: _off, extra: _extra, tops: _tops, vat: _vat, paid: _paid, fixes: _fixes, lines, ...left }: Partial<Buy>): Partial<Buy> => ({ ...left, ...(lines ? { lines: lines.map(({ price: _price, percent: _percent, off: _less, ...line }) => line) } : {}) })
/** What suppliers ask is a cost as well: for nobody who does not see what the things on some shelf cost. */
const goodsTables = (here: World) => here.all('table').filter((one) => !!one.stock || !!one.sell)
export const noSupplierPrices = (here: World, limits: Limit[]): boolean => limits === COSTLESS || limits.length > 0 && goodsTables(here).some((table) => limits.some(({ roles }) => seesTable(roles, table.id).every((role) => tableLot(role, table.id).money === 'hidden')) || table.fields.some((field) => field.id === table.stock?.cost && blind(here, limits, table.id)?.has(field.id)) || (!!table.stock && !table.stock.cost && limits.some(({ roles }) => seesTable(roles, table.id).every((role) => Object.entries(tableLot(role, table.id).columns ?? {}).some(([col, state]) => state === 'hidden' && !table.fields.some((f) => f.id === col))))))
/** Supplier price lists stay hidden whenever cost is hidden, unless explicitly granted on the person or role (never when suppliers are hidden). */
export const noSupplierListPrices = (here: World, limits: Limit[]): boolean => hiddenSupplier(limits) || (noSupplierPrices(here, limits) && !toldPrices(limits))
/** They may know what suppliers ask, and so what a purchase came to, and still not what our own things cost. */
const toldPrices = (limits: Limit[]): boolean => limits !== COSTLESS && limits.length > 0 && !hiddenSupplier(limits) && limits.every((limit) => limit.supplierPrices === true || limit.roles.some((role) => role.supplierPrices === true && !role.hideSuppliers))
/** What is still owed to suppliers stays with the bills: who may only know their prices is not told what was paid. */
export const noSupplierDebt = (here: World, limits: Limit[]): boolean => noSupplierListPrices(here, limits) || (noSupplierPrices(here, limits) && !whole(limits, 'bills'))
const debtless = ({ paid: _paid, credits: _credits, ...left }: Partial<Buy>): Partial<Buy> => left
const settledIn = (buy: Buy | null) => [buy?.paid ?? null, buy?.credits ?? []]
const SUPPLY_ALLOW = ['id', 'name', 'seller', 'way', 'currency', 'prices', 'off', 'days', 'read', 'ask', 'by', 'at', 'daily'] as const satisfies readonly (keyof Supply)[]
const SUPPLY_LINE_ALLOW = ['seenAt', 'code', 'name', 'bars', 'model', 'brand', 'group', 'colour', 'size', 'unit', 'pack', 'left', 'has', 'said', 'due', 'note', 'picture', 'section', 'video', 'link', 'origin', 'warranty', 'of', 'twice'] as const satisfies readonly (keyof Supply['lines'][number])[]
const SUPPLY_LINE_PRICE_ALLOW = [...SUPPLY_LINE_ALLOW, 'price'] as const satisfies readonly (keyof Supply['lines'][number])[]
const SUPPLY_READ_ALLOW = ['id', 'at', 'by', 'many', 'odd', 'wrong', 'no'] as const satisfies readonly (keyof Supply['reads'][number])[]
const SUPPLY_CHANGE_ALLOW = ['id', 'at', 'code', 'name', 'what', 'was', 'now'] as const satisfies readonly (keyof Supply['changes'][number])[]
const SUPPLY_HELD_ALLOW = ['id', 'at', 'by', 'currency', 'odd', 'prices'] as const satisfies readonly (keyof NonNullable<Supply['held']>)[]
const pickKeys = <T extends object>(one: T, keys: readonly (keyof T)[]): T => {
  const out = {} as T
  for (const key of keys) if (Object.hasOwn(one, key) && one[key] !== undefined) out[key] = one[key]
  return out
}
/** Strict allow-list projection for cost-hidden readers: any field not listed stays closed, including future fields. */
const supplierListOf = (some: Partial<Supply>, withPrices: boolean): Partial<Supply> => {
  const out = pickKeys(some, SUPPLY_ALLOW)
  if (Array.isArray(some.lines)) out.lines = some.lines.map((line) => pickKeys(line, withPrices ? SUPPLY_LINE_PRICE_ALLOW : SUPPLY_LINE_ALLOW))
  if (Array.isArray(some.reads)) out.reads = some.reads.map((read) => pickKeys(read, SUPPLY_READ_ALLOW))
  if (Array.isArray(some.changes)) out.changes = some.changes.filter((one) => one.what !== 'price').map((one) => pickKeys(one, SUPPLY_CHANGE_ALLOW))
  if (some.held && typeof some.held === 'object') {
    const held = pickKeys(some.held, SUPPLY_HELD_ALLOW)
    if (Array.isArray(some.held.lines)) held.lines = some.held.lines.map((line) => pickKeys(line, withPrices ? SUPPLY_LINE_PRICE_ALLOW : SUPPLY_LINE_ALLOW))
    out.held = held
  }
  return out
}
const sumless = ({ read, total: _total, ...left }: Partial<Invoice>): Partial<Invoice> => { if (!read) return left; const { off: _off, extra: _extra, vat: _vat, all: _all, lines, ...some } = read; return { ...left, read: { ...some, lines: lines.map(({ sum: _sum, ...line }) => line) } } }
export const noMakeCost = (here: World, limits: Limit[], make: Make): boolean => !free(limits) && (noCost(here, limits, here.one('row', make.row)) || make.parts.some((one) => { const r = here.one('row', one.row); return !!r && noCost(here, limits, r) }) || noSupplierPrices(here, limits))
const costlessMake = ({ cost: _cost, labour: _labour, unknown: _unknown, parts, ...left }: Partial<Make>): Partial<Make> => ({ ...left, ...(parts ? { parts: parts.map(({ cents: _cents, ...part }) => part) } : {}) })
const makeMoney = (make: Make | null) => (make ? [make.cost ?? null, make.labour ?? null, make.parts.map((one) => one.cents ?? null)] : [null, null, []])
/** A client restriction also bounds broader permissions on the things linked to it. */
function restrictedClients(limit: Limit, table: string) {
  return !limit.roles.some(role => tableLot(role, table).sees === 'all') ||
    partOf(limit, 'customers') === 'own' || partOf(limit, 'orders') === 'own' || partOf(limit, 'bills') === 'own'
}
export function teamRestricted(here: World, limits: Limit[]): boolean {
  return !!limits.length && here.all('table').some(table => table.assignment && table.assignment.teamScoped &&
    limits.some(limit => restrictedClients(limit, table.id)))
}

function clientVisible(here: World, limit: Limit, of: Kind, item: Any, sees: Sees): boolean {
  const row = (id: string | undefined, clientOnly = true) => {
    const client = here.one('row', id)
    const rule = client && here.one('table', client.table)?.assignment
    return !!client && (!clientOnly || (!!rule && !!rule.teamScoped)) && sees('row', client)
  }
  const linked = (kind: 'thread' | 'order' | 'bill' | 'message', id: string | undefined) => {
    const record = here.one(kind, id)
    return !!record && sees(kind, record)
  }
  switch (of) {
    case 'row': {
      const client = item as Row, table = here.one('table', client.table), rule = table?.assignment
      if (!table) return false
      if (!rule || !rule.teamScoped) return true
      if (!restrictedClients(limit, client.table)) return true
      return !client.bin && table.fields.some(f => f.id === rule.field && f.type === 'person') && assigned(here, limit.who.id, client, rule)
    }
    case 'order': case 'thread': return row((item as Order | Thread).row)
    case 'bill': {
      const bill = item as Bill
      const order = here.one('order', bill.order)
      if (bill.order && (!order || !row(order.row))) return false
      return bill.row ? row(bill.row) : !!order
    }
    case 'payment': {
      const pay = item as Payment
      return !!(pay.order || pay.bill) && (!pay.order || linked('order', pay.order)) && (!pay.bill || linked('bill', pay.bill))
    }
    case 'turn': case 'visit': return linked('thread', (item as Turn | Visit).thread)
    case 'message': {
      let message: Message | undefined = item as Message
      const visited = new Set<string>()
      while (message) {
        if (visited.has(message.id)) return false
        visited.add(message.id)
        const ref = message.carries
        if (ref?.of === 'row' && !row(ref.id.split('~')[0], false)) return false
        if (ref?.of === 'bill' && !linked('bill', ref.id)) return false
        if (!message.under) return true
        message = here.one('message', message.under)
      }
      return false
    }
    case 'notice': {
      const on = (item as Notice).on
      if (on?.of === 'room' && on.at) return linked('message', on.at)
      if (on?.of === 'bill' || on?.of === 'thread' || on?.of === 'order') return linked(on.of, on.id)
    }
  }
  return true
}
const clientLinks = new Set<Kind>(['row', 'order', 'thread', 'bill', 'payment', 'turn', 'visit', 'message', 'notice'])
export function allows(here: World, limits: Limit[], of: Kind, item: Any, sees: Sees): boolean {
  const scoped = clientLinks.has(of) && teamRestricted(here, limits)
  return limits.every(limit => (!scoped || clientVisible(here, limit, of, item, sees)) && lets(here, limit, limits, of, item, sees))
}
/** Whoever may change some of our things takes the goods in, and reads every invoice of a supplier. */
/** Who may write the orders and the customers of everybody: an order that came in by itself is theirs to answer. */
export const servesAll = (here: World, me: Person | undefined): boolean => !!me && !me.agent && !me.left && me.access !== 'guest' &&
  limitsOf(here, me).every(({ roles }) => (['orders', 'customers'] as const).every((part) => roles.some((role) => { const lot = lotOf(role, part); return lot.sees === 'all' && !!lot.change })))
export const takesIn = (here: World, roles: Limit['roles']): boolean => goodsTables(here).some((table) => roles.some((role) => tableLot(role, table.id).change))
function lets(here: World, limit: Limit, limits: Limit[], of: Kind, item: Any, sees: Sees): boolean {
  const { who, roles } = limit, part = PART[of], own = (id: string | undefined) => mine(here, who, id), ours = (id: string | undefined) => near(here, who, id)
  // What lies on a shelf, and what went on and off it, is told to whoever sees the thing and how many there are.
  if (hiddenSupplier(limits)) {
    if (shutFrom(limits, of)) return false
    if (of === 'payee' && (item as Kinds['payee']).of === 'row') { const row = here.one('row', item.id); if (!row || supplierRow(here, item.id) || !sees('row', row)) return false }
    const party = of === 'row' || of === 'buyer' ? item.id : of === 'openingDebt' ? (item as Kinds['openingDebt']).row : undefined
    if (party && onlySupplier(here, party)) return false
  }
  if (isGoods(of)) { const row = here.one('row', (item as Trip).row), counted = row && here.one('table', row.table)?.stock?.field; return !!row && roles.some((role) => reads(here, limit, role, row)) && !(counted && blind(here, limits, row.table, row)?.has(counted)) }
  // What was bought is told to whoever sees all the things in it; empty-line migrated receipts stay open to every role that sees suppliers and buying.
  if (of === 'buy') return (item as Buy).lines.length ? (item as Buy).lines.every((line) => { const row = here.one('row', line.stock); return !row || roles.some((role) => reads(here, limit, role, row)) }) : own((item as Buy).by) || (!hiddenSupplier(limits) && roles.some((role) => role.opens.includes('buying')))
  if (of === 'slip') return (item as StoreSlip).lines.length ? (item as StoreSlip).lines.every((line) => { const row = here.one('row', line.row), counted = row && here.one('table', row.table)?.stock?.field; return !row || (roles.some((role) => reads(here, limit, role, row)) && !(counted && blind(here, limits, row.table, row)?.has(counted))) }) : own((item as StoreSlip).by)
  if (of === 'make') { const make = item as Make, row = here.one('row', make.row), counted = row && here.one('table', row.table)?.stock?.field; return !!row && roles.some((role) => reads(here, limit, role, row)) && !(counted && blind(here, limits, row.table, row)?.has(counted)) && make.parts.every((part) => { const p = here.one('row', part.row); return !p || roles.some((role) => reads(here, limit, role, p)) }) }
  // Their papers are for whoever may change some of our things: it is who takes the goods in.
  if (of === 'invoice') return own((item as Invoice).by) || takesIn(here, roles)
  // A supplier's list, and which of our things its codes are, is for whoever sees that supplier.
  if (of === 'supply' || of === 'pair') { const row = here.one('row', (item as Supply | Pair).seller); return row ? roles.some((role) => reads(here, limit, role, row)) : own((item as Supply | Pair).by) }
  // What was printed on tags is for whoever sees all the things on it; that they see the price too, the list of what is seen says.
  if (of === 'tag') return (item as PriceTag).lines.every((line) => { const row = here.one('row', line.row); return row ? roles.some((role) => reads(here, limit, role, row)) : seesTable(roles, (item as PriceTag).table).length > 0 })
  if (part === 'rows') return of === 'row' ? roles.some((role) => reads(here, limit, role, item as Row)) : seesTable(roles, item.id).length > 0
  const roleCtx = { who, partOf: (each: RolePart) => partOf(limit, each), whole: (each: RolePart) => whole(limits, each), own, ours, above: (id: string | undefined) => !!id && isAbove(here, who.id, id), one: (k: string, id: string | undefined) => here.one(k as Kind, id), sees: (k: string, v: unknown) => sees(k as Kind, v as Any) }
  const custom = gatheredRoleSees(of, item, roleCtx)
  if (custom !== undefined) return custom
  if (of === 'notice') {
    const on = (item as Notice).on
    if (on?.of === 'thread' || on?.of === 'row') {
      const target = here.one(on.of, on.id)
      return !!target && sees(on.of, target)
    }
  }
  const touches = (table: string | undefined) => !table || openTable(here, limits, table)
  if (of === 'remark' || of === 'letter') { const { on } = item as Kinds['remark' | 'letter'], there = here.one(on.of, on.id); return !!there && sees(on.of, there) }
  // A sentence with a value out of a column they do not see says that value.
  if (of === 'rule') { const { when, then } = item as Rule; return touches('table' in when ? when.table : undefined) && then.every((act) => touches(act.do === 'add' ? act.table : undefined)) }
  if (of === 'gate') {
    const { on, table, fields, tests, approveBy } = item as Gate
    if (on !== 'row') return on === 'rights' || whole(limits, on === 'refund' || on === 'off' ? 'orders' : 'bills')
    // A named approver needs the stage rule even when unrelated columns
    // are private. Never disclose predicates on a hidden field.
    return touches(table) || (!!table && !!approveBy?.some(id => roles.some(r => r.id === id && tableLot(r, table).sees === 'all'))
      && [...(fields ?? []), ...(tests ?? []).map(test => test.field)].every(field => seesCell(here, limits, table, field)))
  }
  if (!part) return true
  // What was counted in a till, brought to the bank or taken out of it is a part of the books.
  if (of === 'drawer' && partOf(limit, 'bills') === 'all') return true
  const sight = partOf(limit, part)
  // The file of a supplier's invoice says what everything cost.
  if (of === 'file' && here.all('invoice').some((one) => one.file === item.id) && !own((item as Kinds['file']).by) && noSupplierPrices(here, limits)) return false
  if (of === 'file') {
    const link = (item as Kinds['file']).of
    if (link?.startsWith('thread/')) {
      const thread = here.one('thread', link.split('/')[1])
      if (thread && assignedTalk(here, thread)) return sees('thread', thread)
    }
    const hangsOn = hangs(here, item.id)
    const seen = hangsOn.some(one => 'row' in one ? sees('row', one.row) && seesCell(here, limits, one.row.table, one.field, one.row) : 'message' in one ? sees('message', one.message) : sees('turn', one.turn))
    if (hangsOn.some(one => 'turn' in one && assignedTalk(here, here.one('thread', one.turn.thread)))) return seen
    return own((item as Kinds['file']).by) || seen || (hangsOn.every(one => !('row' in one)) && sight === 'all' && ((item as Kinds['file']).cell ?? []).every(one => { const [table, field] = one.split('/') as [string, string]; return seesCell(here, limits, table, field) }))
  }
  // Their own hours, and those of people under them, are never taken from anybody.
  if (part === 'hours') return true
  // What a customer owes goes with the customer: who is not theirs to see is no debtor to them either.
  if (sight !== 'all' && owedOf(of, item) && partOf(limit, 'owed') === 'all' && ofCustomer(here, of, item, sees)) return true
  if (sight === 'none') return false
  if (of === 'card' || of === 'goal' || of === 'alarm') return figures(here, limits, item as Card | Goal, of !== 'card')
  if (of === 'digest') {
    const d = item as Kinds['digest']
    if (d.card) { const c = here.one('card', d.card); return !!c && figures(here, limits, c, true) }
    return whole(limits, 'numbers')
  }
  if (of === 'part') { const { what } = item as Part; return 'table' in what ? seenTable(limits, what.table) && !mentions(here, limits, what.table, what) : what.is === 'number' ? figures(here, limits, { ask: what.ask } as Card, false) : what.is === 'press' && what.does.way === 'row' ? seenTable(limits, what.does.table) && !mentions(here, limits, what.does.table, what.does) : true }
  if (of === 'site') return (item as Site).kind === 'mine' ? openMine(here, limits, item as Site) : touches((item as Site).table)
  if (sight === 'all') return true
  if (of === 'bill') {
    const linked = billCustomer(here, item as Bill)
    if (linked) return assigned(here, who.id, linked.row, linked.rule)
    if ((item as Bill).unled) return false
  }
  // What somebody owed before the book began is theirs where they wrote it down, or where the customer is.
  if (of === 'openingDebt') { const debt = item as Kinds['openingDebt'], row = here.one('row', debt.row); return own(debt.by) || (!!row && ownRow(here, who, row)) }
  const ownCustom = gatheredRoleOwn(of, item, roleCtx)
  if (ownCustom !== undefined) return ownCustom
  switch (of) {
    case 'thread': return ownTalk(here, limit, item as Thread)
    case 'turn': return ownTalk(here, limit, here.one('thread', (item as Turn).thread))
    case 'visit': {
      const visit = item as Visit, thread = here.one('thread', visit.thread)
      return ownTalk(here, limit, thread) || (!assignedTalk(here, thread) && ours(visit.who))
    }
    case 'call': {
      const { by, to } = item as Call, row = here.one('row', to), thread = here.one('thread', to)
      if (row && here.one('table', row.table)?.assignment) return ownRow(here, who, row)
      if (assignedTalk(here, thread)) return ownTalk(here, limit, thread)
      return ours(by) || ownTalk(here, limit, thread) || (!!row && ownRow(here, who, row))
    }
    case 'order': {
      const { by, whose, row: whom, unled } = item as Order, row = here.one('row', whom)
      // An order stays with its writer too. A former seller in 'whose'
      // must not keep the customer's orders after a handover.
      if (row && here.one('table', row.table)?.assignment) return own(by) || (!!follows(here, row, 'orders') && ownRow(here, who, row))
      // The customer was erased: nobody can be asked any more whose they were.
      if (unled) return own(by)
      return ours(by) || ours(whose) || (!!row && ownRow(here, who, row))
    }
    case 'past': { const doc = here.one('doc', (item as Past).doc); return !!doc && lets(here, limit, limits, 'doc', doc, sees) }
    case 'job': return own((item as Job).by) || own((item as Job).agent)
    default: return true
  }
}
function ofCustomer(here: World, of: Kind, item: Any, sees: Sees): boolean {
  if (of === 'transit') {
    const { order, bill, opening } = item as Kinds['transit'], there = ([['order', order], ['bill', bill], ['openingDebt', opening]] as const).flatMap(([kind, id]) => (id ? [[kind, here.one(kind, id)] as const] : []))
    return there.length > 0 && there.every(([kind, one]) => !!one && sees(kind, one))
  }
  const id = (item as Bill | Kinds['openingDebt']).row ?? (of === 'bill' ? here.one('order', (item as Bill).order)?.row : undefined), row = here.one('row', id)
  // What a supplier owes us is filed under a customer as well, and tells who they are and how we stand with them.
  return !row || (!onlySupplier(here, row.id) && sees('row', row))
}
/** What customers find on their own page is nothing these roles hide. Its address would open it to whoever has it. */
const openMine = (here: World, limits: Limit[], site: Site | undefined) => (!site?.table || openTable(here, limits, site.table)) && (site?.bills === false || whole(limits, 'bills'))
function assignedTalk(here: World, thread: Thread | undefined) {
  const row = here.one('row', thread?.row)
  return row && here.one('table', row.table)?.assignment ? row : undefined
}
function ownTalk(here: World, { who }: Limit, thread: Thread | undefined): boolean {
  if (!thread) return false
  const desk = here.one('desk', thread.desk)
  if (desk?.lead === who.id || desk?.knows.includes(who.id)) return true
  const row = here.one('row', thread.row)
  if (row && here.one('table', row.table)?.assignment) return ownRow(here, who, row)
  return near(here, who, thread.whose) || (!!row && ownRow(here, who, row))
}
/** A figure is worked out from what somebody sees. A goal or alarm keeps the figure itself, so it is for those who see all of it. */
function figures(here: World, limits: Limit[], { ask }: { ask: Card['ask'] }, kept_: boolean): boolean {
  if (ask.of === 'table') return !!ask.table && seenTable(limits, ask.table) && (!kept_ || openTable(here, limits, ask.table)) && !mentions(here, limits, ask.table, ask)
  if (ask.of === 'stock') {
    const stocked = here.all('table').filter((one) => one.stock)
    if (!stocked.length) return true
    const ok = stocked.some((one) => seenTable(limits, one.id) && (!kept_ || openTable(here, limits, one.id)))
    if (!ok) return false
    if (ask.figure === 'value') return stocked.every((one) => !one.stock?.cost || seesCell(here, limits, one.id, one.stock.cost))
    return true
  }
  const part = ({ money: 'bills', payments: 'bills', orders: 'orders', lines: 'orders', buyers: 'orders', hours: 'hours', customers: 'customers', checks: 'checks', agents: 'jobs' } as const)[ask.of]
  return kept_ ? whole(limits, part) : limits.every((one) => partOf(one, part) !== 'none')
}
/** Does it speak of a column they do not see? Field ids stand in it whole, as a value or as a name. */
function mentions(here: World, limits: Limit[], table: string, thing: unknown): boolean {
  const hidden = blind(here, limits, table)
  if (!hidden) return true
  const look = (one: unknown): boolean => (typeof one === 'string' ? hidden.has(one) : Array.isArray(one) ? one.some(look) : !!one && typeof one === 'object' && Object.entries(one).some(([key, value]) => hidden.has(key) || look(value)))
  return hidden.size > 0 && look(thing)
}
/** A part of the business that is closed to them altogether. */
export const shutTo = (limits: Limit[], of: Kind): boolean => { const part = PART[of]; return !!part && part !== 'rows' && limits.some((one) => partOf(one, part) === 'none') }
/** What a role shows of somebody else that nobody saw before without being above them: whoever keeps the books needs all of it. */
export const RAISED: ReadonlySet<RolePart | 'rows' | null> = new Set<RolePart>(['bills', 'wages', 'hours'])
export const raises = (limits: Limit[], me: Person, of: Kind): boolean => { const part = PART[of]; return !me.agent && me.access !== 'guest' && limits.length > 0 && !shutFrom(limits, of) && RAISED.has(part) && whole(limits, part as RolePart) }

// ---- what is cut out of what is seen

const without = <T,>(all: Record<string, T>, hidden: Set<string>): Record<string, T> => Object.fromEntries(Object.entries(all).filter(([key]) => !hidden.has(key)))
const clean = (tests: Test[], hidden: Set<string>) => tests.filter((one) => !hidden.has(one.field))
const cutView = (view: View, hidden: Set<string>): View => {
  const out: View = { ...view, tests: clean(view.tests, hidden), sort: view.sort.filter((one) => !hidden.has(one.field)), hidden: view.hidden.filter((id) => !hidden.has(id)), ...(view.order ? { order: view.order.filter((id) => !hidden.has(id)) } : {}), ...(view.within ? { within: view.within.filter((id) => !hidden.has(id)) } : {}), ...(view.widths ? { widths: without(view.widths, hidden) } : {}), ...(view.tints ? { tints: view.tints.flatMap((one) => (one.tests.some((test) => hidden.has(test.field)) ? [] : [one])) } : {}) }
  for (const key of ['group', 'date', 'until', 'cover', 'figure'] as const) if (hidden.has(out[key] ?? '')) delete out[key]
  return out
}
const cutLabels = ({ price, code, ...labels }: Chosen, hidden: Set<string>): Chosen => ({ ...labels, lines: labels.lines.filter((id) => !hidden.has(id)), ...(price && !hidden.has(price) ? { price } : {}), ...(code && !hidden.has(code) ? { code } : {}) })
/** A shelf without the columns they do not see. Without its number it is none. */
function cutStock(here: World, limits: Limit[], stock: Partial<Stock>, hidden: Set<string>, all?: Stock): Partial<Stock> | undefined {
  if (hidden.has(all?.field ?? stock.field ?? '')) return undefined
  return Object.fromEntries(Object.entries(stock).flatMap(([key, value]) => (typeof value === 'string' && hidden.has(value) ? [] : [[key, key === 'moves' ? (value as Stock['moves']).filter((one) => seenTable(limits, one.table) && !mentions(here, limits, one.table, one)) : value]])))
}
export const PART_HIDDEN = { en: 'Part of this is not for you.', vi: 'Một phần nội dung không dành cho bạn.' }
export const hiddenWords = (here: World) => PART_HIDDEN[here.one('house', 'house')?.lang === 'vi' ? 'vi' : 'en']
/** `some` of an item, as their roles let them know it. `item` is the whole of it. */
export function cut<T>(here: World, limits: Limit[], of: Kind, item: Any, some: T, sees: Sees): T {
  if (free(limits)) return some
  if (of === 'row') {
    const row = item as Row, { values, ...rest } = some as Partial<Row>, hidden = blind(here, limits, row.table, row), table = here.one('table', row.table)
    // A price that waits says whose it is, under which of their codes, and what it costs.
    if ((rest.priceWait || rest.priceWaitFrom || rest.priceWaitDismissed) && (hiddenSupplier(limits) || noCost(here, limits, row))) {
      const { priceWait: _wait, priceWaitFrom: _from, priceWaitDismissed: _gone, ...safe } = some as Partial<Row>
      return cut(here, limits, of, item, safe as T, sees)
    }
    // The undo payload contains both customers' original and combined values.
    if (!rest.joined && hidden?.size === 0) return some
    if (rest.joined) {
      // Of what is shown, not of the page as it stands: in a request the two are not one yet, and a yes to less than was asked is none.
      const survivor = here.one('row', rest.joined.to)
      if (!survivor || !sees('row', survivor) || hidden?.size || blind(here, limits, survivor.table, survivor)?.size) delete rest.joined
    }
    if (hidden?.size === 0) return { ...rest, ...(values ? { values } : {}) } as T
    const count = table?.stock?.field, left: Partial<Row> = rest
    // How many there are is told by what came and went too, and a day by whom it was said to.
    if (!hidden || (count && hidden.has(count))) { delete left.slips; delete left.coming; delete left.lots; delete left.make }
    if (!hidden || table?.fields.some((one) => one.type === 'date' && hidden.has(one.id))) delete left.told
    if (left.deals) { const seen = left.deals.filter((one) => hidden && !hidden.has(one.field)); if (seen.length) left.deals = seen; else delete left.deals }
    return { ...left, ...(values ? { values: hidden ? without(values, hidden) : {} } : {}) } as T
  }
  // Whose page they come from, and whom goods went back to.
  if (of === 'buyer' && hiddenSupplier(limits)) { const { seller: _seller, ...safe } = some as Partial<Kinds['buyer']>; return safe as T }
  if (of === 'order') {
    const order = some as Partial<Order>
    if (Array.isArray(order.lines) && order.lines.some((line) => line.cost !== undefined && (noSupplierPrices(here, limits) || noCost(here, limits, here.one('row', line.stock))))) {
      return { ...order, lines: order.lines.map((line) => (line.cost !== undefined && (noSupplierPrices(here, limits) || noCost(here, limits, here.one('row', line.stock))) ? (({ cost: _, ...rest }) => rest)(line) : line)) } as T
    }
  }
  if (of === 'slip' && (item as StoreSlip).why === 'back' && hiddenSupplier(limits)) { const { who: _who, ...safe } = some as Partial<StoreSlip>; return safe as T }
  if (of === 'productProposal' && hiddenSupplier(limits)) {
    const { supplierRow, supplierName, supplierCode, ...safe } = some as Partial<Kinds['productProposal']>
    return safe as T
  }
  if (of === 'bill' && hiddenSupplier(limits)) {
    const bill = item as Bill
    if (bill.way === 'out') {
      const { who: _who, row: _row, address: _address, email: _mail, buyerFixes: _fixes, ...rest } = some as Partial<Bill>
      if (noSupplierPrices(here, limits)) {
        const { off: _off, promo: _promo, ...plain } = rest
        return { ...plain, amountHidden: true, ...(rest.lines ? { lines: [] } : {}) } as T
      }
      return rest as T
    }
  }
  // Set against what we owed them, or held for us by a supplier: they are told that it is off the debt, or on its way, and not that.
  if (of === 'payment' && (item as Payment).offset && shutTo(limits, 'offset')) { const { offset: _offset, ...safe } = some as Partial<Payment>; return { ...safe, instead: 'three' } as T }
  if (of === 'transit' && (item as Kinds['transit']).collector && hiddenSupplier(limits)) { const { collector: _whose, holder: _holder, code: _code, ...safe } = some as Partial<Kinds['transit']>; return safe as T }
  if (of === 'buy') {
    const buy = noPrices(here, limits, item as Buy) ? cheapless(some as Partial<Buy>) : toldPrices(limits) && noSupplierDebt(here, limits) ? debtless(some as Partial<Buy>) : some as Partial<Buy>
    if (!hiddenSupplier(limits)) return buy as T
    const { from: _from, who: _who, sells: _sells, ...rest } = buy
    return { ...rest, ...(rest.lines ? { lines: rest.lines.map(({ supplierCode, ...line }) => line) } : {}) } as T
  }
  if (of === 'make' && noMakeCost(here, limits, item as Make)) return costlessMake(some as Partial<Make>) as T
  if (of === 'invoice' && noSupplierPrices(here, limits)) return sumless(some as Partial<Invoice>) as T
  if (of === 'supply' && noSupplierPrices(here, limits)) return supplierListOf(some as Partial<Supply>, !noSupplierListPrices(here, limits)) as T
  if (isGoods(of)) {
    const { cents, total, who, ...left } = some as Partial<Trip & Batch>, order = here.one('order', (item as Trip).order), names = who === undefined || (order ? sees('order', order) : limits.every((one) => partOf(one, 'customers') !== 'none')), hideCost = noCost(here, limits, here.one('row', (item as Trip).row))
    const noNames = hiddenSupplier(limits)
    if (of === 'batch' && noNames) delete left.from
    if (of === 'trip' && noNames && left.ahead) left.ahead = { ...left.ahead, supplier: '' }
    if (hideCost) delete left.receipt
    return { ...left, ...(cents === undefined || hideCost ? {} : { cents }), ...(total === undefined || hideCost ? {} : { total }), ...(who !== undefined && names && !(noNames && !order) ? { who } : {}) } as T
  }
  if (of === 'table') {
    const hidden = blind(here, limits, item.id) ?? NO, { fields, views, stock, labels } = some as Partial<Table>
    if (!hidden.size && !stock) return some
    const shelf = stock && cutStock(here, limits, stock, hidden, (item as Table).stock), out = { ...some, ...(fields ? { fields: fields.filter((one) => !hidden.has(one.id)) } : {}), ...(views ? { views: views.map((one) => cutView(one, hidden)) } : {}), ...(shelf ? { stock: shelf } : {}), ...(labels && hidden.size ? { labels: cutLabels(labels, hidden) } : {}) } as T & Partial<Table>
    if (stock && !shelf) delete out.stock
    const rule = (item as Table).assignment
    if (rule && hidden.has(rule.field)) delete out.assignment
    return out
  }
  if (of === 'deed') {
    const part = some as Partial<Deed>, all = item as Deed, covers = all.changes.some((one) => !same(shownStep(here, limits, one, sees), one))
    if (!covers) return some
    const { told, why: _why, called: _called, ...rest } = part
    return { ...rest, ...(told === undefined ? {} : { told: '' }), ...(part.changes ? { changes: part.changes.flatMap((one) => shownStep(here, limits, one, sees) ?? []) } : {}) } as T
  }
  if (of === 'thread') { const page = (some as Partial<Thread>).page; if (!page || openMine(here, limits, here.all('site').find((one) => one.kind === 'mine'))) return some; const { key: _key, ...left } = page; return { ...some, page: { ...left, key: '', on: false } } }
  if (of === 'message') { const { carries } = item as Message; if (carries && 'as' in (some as object)) { const on = here.one(carries.of, carries.id); if (!on || !sees(carries.of, on) || (carries.of === 'row' && blind(here, limits, (on as Row).table, on as Row)?.size !== 0)) { const { as: _as, ...left } = some as Partial<Message>; return hush(here, limits, item, left as T) } } }
  return of === 'message' || of === 'notice' ? hush(here, limits, item as Message, some) : some
}
/** One edit inside a deed. Nothing when it is about something they do not see. */
function shownStep(here: World, limits: Limit[], one: Change, sees: Sees): Change | null {
  const item = (here.one(one.of, one.item) ?? one.now ?? one.was) as Any
  if (!sees(one.of, item)) return null
  const part = (side: Change['now']) => side && cut(here, limits, one.of, item, side, sees)
  return { ...one, was: part(one.was), now: part(one.now) }
}
/** What a rule wrote with a value from a column they do not see. */
function hush<T>(here: World, limits: Limit[], item: Message | Notice | Any, some: T): T {
  // What is said of a purchase, or of a bill we pay, says whose it is.
  const on = (item as Notice).on, paper = on && 'to' in item && (on.of === 'buy' || on.of === 'bill') ? here.one(on.of, on.id) : undefined
  if (paper && 'words' in (some as object) && (on!.of === 'buy' || (paper as Bill).way === 'out') && hiddenSupplier(limits)) return { ...some, words: hiddenWords(here) }
  // Where its words came from is written on it (`roles/hides.ts`); this is for what was said before that was so.
  if ((item as Notice).took || !(item as Notice).via || (item as Notice).via === 'paper') return some
  const rule = here.one('rule', (item as Notice).via), table = rule && 'table' in rule.when ? here.one('table', rule.when.table) : undefined
  if (!('words' in (some as object)) || (rule && !('table' in rule.when))) return some
  const instead = { ...some, words: hiddenWords(here) }
  if (!rule || !table) return instead
  const hidden = blind(here, limits, table.id), names = new Set(table.fields.filter((one) => hidden?.has(one.id)).map((one) => fold(one.name)))
  const says = rule.then.some((act) => 'words' in act && [...act.words.matchAll(/\{([^}]+)\}/g)].some(([, name]) => names.has(fold(name!.trim())) || name!.includes('.')))
  return says && names.size ? instead : some
}

// ---- what is done

export type Does = 'add' | 'change' | 'drop'
export type No = { why: 'part' | 'rows' | 'column' | 'unseen' | 'build' | 'answer' | 'agent' | 'cuts'; does?: Does; name?: string }
const ME: Partial<Record<Kind, readonly string[]>> = { ...GATHERED_ROLE_ME }
const moved = (was: object, now: object) => [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((key) => !same((was as Record<string, unknown>)[key], (now as Record<string, unknown>)[key]))
const does = (was: Any | null, now: Any | null): Does => { const gone = (one: Any) => !!(one as { bin?: number }).bin; return !was ? 'add' : !now || (gone(now) && !gone(was)) ? 'drop' : 'change' }
// Include column removal: a deleted private field also loses its readers.
export function changesReaders(was: Table | null, now: Table | null) {
  const readers = (t: Table | null) => Object.fromEntries((t?.fields ?? []).filter(f => f.seenBy !== undefined).map(f => [f.id, f.seenBy]))
  const rule = was?.assignment
  if (rule && !now?.fields.some(f => f.id === rule.field && f.type === 'person')) return true
  return !same(was?.assignment, now?.assignment) || !same(readers(was), readers(now))
}
/** All of this could go through on their yes: their roles show them every word of it, and let them write it. */
export function carriesAll(here: World, me: Person, step: readonly Pick<Change, 'of' | 'item' | 'was' | 'now'>[]): boolean {
  const limits = limitsOf(here, me), yes = () => true
  return free(limits) || step.every(({ of, item, was, now }) => !stopped(here, me, limits, of, was as Any | null, now as Any | null, yes) && [was, now].every((side) => !side || same(cut(here, limits, of, (here.one(of, item) ?? side) as Any, side, yes), side)))
}
/** Why their roles do not let them do this; nothing when they do. */
export function stopped(here: World, me: Person, limits: Limit[], of: Kind, was: Any | null, now: Any | null, sees: Sees): No | undefined {
  // Even unrestricted staff must post a root remark on an existing project.
  // The server and the editor both ask whether this person may change that row.
  if (of === 'remark') {
    const before = was as Kinds['remark'] | null, after = now as Kinds['remark'] | null
    if (before?.health !== undefined || after?.health !== undefined) {
      const update = (after ?? before)!, parent = update.on?.of === 'row' && here.one('row', update.on.id)
      if (me.access === 'guest' || me.left || me.talent || update.by !== me.id || (before && after)
        || !parent || parent.table !== 'projects' || parent.bin || parent.erased || !here.one('table', parent.table) || !sees('row', parent)
        || update.under !== undefined || !update.health || !PROJECT_HEALTH.includes(update.health)
        || typeof update.at !== 'number' || !Number.isFinite(new Date(update.at).getTime())
        || typeof update.words !== 'string' || !update.words.trim()) return { why: 'unseen' }
      return stopped(here, me, limits, 'row', parent, parent, sees)
    }
  }
  if (of === 'table' && !isOwner(me) && changesReaders(was as Table | null, now as Table | null)) return { why: 'build' }
  const row = of === 'row' && now ? now as Row : undefined
  const rule = row && here.one('table', row.table)?.assignment
  const prior = (was as Row | null)?.values
  const moving = rule && row && !same(prior?.[rule.field], row.values[rule.field])
  const to = moving ? assignee(here, row.values[rule.field]) : undefined
  if (moving) {
    const value = row.values[rule.field], ids = sellers(here, value, rule.teamScoped)
    if (!ids || (Array.isArray(value) && (ids.length !== value.length || new Set(ids).size !== ids.length)) || (!ids.length && !!value && !Array.isArray(value))) return { why: 'unseen' }
  }
  if (free(limits)) return
  const act = does(was, now), one = (was ?? now)!, part = of === 'payment' && (one as Payment).order ? 'orders' : PART[of]
  // Some actions (own hours, file uploads and edits during an order)
  // normally bypass role checks. An explicit denial still applies.
  const target = of === 'row' ? 'tables.' + (one as Row).table : part
  if (target && limits.some(limit => limit.withheld?.includes(target + '.' + act))) {
    return of === 'row' ? { why: 'rows', does: act, name: here.one('table', (one as Row).table)?.name } : { why: 'part', does: act, name: target }
  }
  if (of === 'job' && !was && !within(here, limits, me, here.one('person', (now as Job).agent))) return { why: 'agent' }
  // Whoever says yes says it to all that is in it.
  if (of === 'deed') return was && (was as Deed).state !== (now as Deed | null)?.state && !same(cut(here, limits, 'deed', was, was, sees), was) ? { why: 'answer' } : !was && (now as Deed).changes.some((each) => mentioned(here, limits, each)) ? { why: 'unseen' } : undefined
  // What an order keeps, takes and brings back moves with the order: whoever may bring that one further may do it.
  if (of === 'row' && was && now) { const slips = slipsOnly(was as Row, now as Row); if (slips.length && slips.every((id) => forOrder(here, limits, id, sees))) return }
  if (of === 'row') {
    const row = one as Row, name = here.one('table', row.table)?.name
    const changed = was && now ? moved((was as Row).values, (now as Row).values) : now ? Object.keys((now as Row).values).filter((key) => (now as Row).values[key] !== undefined && (now as Row).values[key] !== null && (now as Row).values[key] !== '') : [], hidden = blind(here, limits, row.table, row)
    // A price for some days is as much theirs to change as the price itself.
    changed.push(...dealFields(was as Row | null, now as Row | null))
    if (act !== 'drop' && changed.some((id) => !hidden || hidden.has(id))) return { why: 'unseen' }
    // A self-claim only needs 'own'. It cannot carry an unrelated edit.
    const justAssignment = moving && act === 'change' && changed.length === 1 && moved(was!, now!).every(k => ['values','by','at'].includes(k))
    for (const limit of limits) {
      const may = limit.roles.map((role) => ({ role, lot: tableLot(role, row.table) })).filter(({ role, lot }) => {
        if (lot.sees === 'none' || (act !== 'add' && !reads(here, limit, role, row))) return false
        if (!moving) return lot[act]
        if (lot.sees === 'own') {
          const from = assignee(here, prior?.[rule.field])
          if (from === undefined ? to !== limit.who.id : !rule.reassign) return false
        }
        return justAssignment || lot[act]
      })
      if (!may.length) return { why: 'rows', does: act, name }
      const fields = here.one('table', row.table)?.fields ?? [], shut = act === 'drop' ? undefined : changed.map((id) => fields.find((field) => field.id === id)).find((field) => field && may.every(({ lot, role }) => columnIn(lot, field, role.id) !== 'free'))
      if (shut) return { why: 'column', name: shut.name }
    }
    return
  }
  // To send a paper out is for whoever may change what stands on it.
  if (of === 'letter') { const { on } = one as Letter, named = PART[on.of] as RolePart; return here.one(on.of, on.id) && limits.some(({ roles }) => !roles.some((role) => lotOf(role, named).sees !== 'none' && lotOf(role, named).change)) ? { why: 'part', does: 'change', name: named } : undefined }
  if (of === 'trip' && (one as Trip).do !== 'cost' && forOrder(here, limits, (one as Trip).order, sees)) return
  // Whoever may change some of our things may say which of them a supplier's line is, and bring that supplier's list in.
  if (of === 'supply' || of === 'pair' || of === 'invoice') { const tables = goodsTables(here); return limits.some(({ roles }) => tables.length && !tables.some((table) => roles.some((role) => tableLot(role, table.id).change))) ? { why: 'rows', does: 'change', name: tables[0]!.name } : undefined }
  // Whoever may change the things may buy them. What they cost is only for whoever sees that, and is not to be guessed at.
  if (of === 'buy') {
    if ([was, now].some((one) => one && forSale(one as Buy)) && !buysForSales(here, limits)) return { why: 'rows', does: 'change', name: goodsTables(here)[0]?.name }
    const buyLines = [...((was as Buy | null)?.lines ?? []), ...((now as Buy | null)?.lines ?? [])], told = toldPrices(limits)
    // Who is told the prices writes them. That it was paid is said by whoever sees what things cost.
    if (told && now && noSupplierPrices(here, limits) && !same(settledIn(was as Buy | null), settledIn(now as Buy))) return { why: 'rows', does: 'change', name: goodsTables(here)[0]?.name }
    if (!buyLines.length) {
      if (now && !told && noSupplierPrices(here, limits) && !same(moneyIn(was as Buy | null), moneyIn(now as Buy))) return { why: 'rows', does: 'change', name: goodsTables(here)[0]?.name }
      return
    }
    for (const id of new Set(buyLines.map((line) => line.stock))) {
      const row = here.one('row', id), name = row && here.one('table', row.table)?.name; if (!row) continue
      if (limits.some((limit) => !limit.roles.some((role) => tableLot(role, row.table).change && reads(here, limit, role, row)))) return { why: 'rows', does: 'change', name }
      if (now && !told && noCost(here, limits, row) && !same(moneyIn(was as Buy | null), moneyIn(now as Buy))) return { why: 'rows', does: 'change', name }
    }
    return
  }
  // Whoever may change the things may send them out, count them and carry them.
  if (of === 'slip') {
    for (const id of new Set([...((was as StoreSlip | null)?.lines ?? []), ...((now as StoreSlip | null)?.lines ?? [])].map((line) => line.row))) {
      const row = here.one('row', id); if (row && limits.some((limit) => !limit.roles.some((role) => tableLot(role, row.table).change && reads(here, limit, role, row)))) return { why: 'rows', does: 'change', name: here.one('table', row.table)?.name }
    }
    return
  }
  if (of === 'make') {
    const make = (now ?? was) as Make, row = here.one('row', make.row), name = row && here.one('table', row.table)?.name
    if (!row || limits.some((limit) => !limit.roles.some((role) => tableLot(role, row.table).change && reads(here, limit, role, row)))) return { why: 'rows', does: 'change', name }
    if (now && noMakeCost(here, limits, now as Make) && !same(makeMoney(was as Make | null), makeMoney(now as Make))) return { why: 'rows', does: 'change', name }
    return
  }
  if (isGoods(of)) {
    const row = here.one('row', (one as Trip).row), name = row && here.one('table', row.table)?.name
    if (!row || limits.some((limit) => !limit.roles.some((role) => tableLot(role, row.table).change && reads(here, limit, role, row)))) return { why: 'rows', does: 'change', name }
    return (one as Trip).do === 'cost' && noCost(here, limits, row) ? { why: 'rows', does: 'change', name } : undefined
  }
  if (of === 'table') return ownViewsOnly(me, was as Table | null, now as Table | null) || ((limits.every(({ roles }) => roles.some((role) => role.builds)) || (!me.agent && limits.every(({ roles }) => roles.some((role) => role.deputy && tableLot(role, (now ?? was)!.id).change)) && addsToGoods(was as Table | null, now as Table | null))) && !hidesIn(here, limits, was as Table | null, now as Table | null)) ? undefined : { why: 'build' }
  // Hours are clocked and days off asked for by everybody; a file is sent in a talk.
  if (!part || part === 'hours' || part === 'rows' || (of === 'file' && act === 'add')) return
  if (was && now && moved(was, now).every((key) => ME[of]?.includes(key))) return
  if (of === 'order' && act !== 'drop' && !limits.every(({ roles }) => roles.some((role) => role.cuts)) && cutsAt(here, was as Order | null, now as Order | null, now && (now as Order).row ? (good, at) => (good ? priceFor(here, (now as Order).row, good, at) : undefined) : undefined)) return { why: 'cuts' }
  if (of === 'order' && was && now && !limits.every(({ roles }) => roles.some((role) => lotOf(role, 'orders').change && stepsOn(role, was as Order, now as Order)))) return { why: 'part', does: 'change', name: 'orders' }
  if (of === 'account' && was && now && fixesAccount(limits) && ACCOUNT.some((key) => (was as Kinds['account'])[key] !== undefined && !same((was as Kinds['account'])[key], (now as Kinds['account'])[key]))) return { why: 'part', does: 'change', name: 'bills' }
  if (takesOwed(here, limits, of, was, now, sees)) return
  const parts: RolePart[] = isChase(of, was, now) ? [part, 'bills', 'owed'] : [part]
  if (limits.some(({ roles }) => !roles.some((role) => parts.some((each) => { const lot = lotOf(role, each); return lot.sees !== 'none' && lot[act] })))) return { why: 'part', does: act, name: part }
}
/** Whoever is shown what customers owe, and may add to it, takes the money in: a payment, what came for an old debt, or that it is on its way. The invoice
 *  that is covered by it says so (`money/server.ts` counts that it is). Money that goes back, and what an invoice says, stay with the bills. */
function takesOwed(here: World, limits: Limit[], of: Kind, was: Any | null, now: Any | null, sees: Sees): boolean {
  const may = (act: Does) => limits.every(({ roles }) => roles.some((role) => (['owed', 'bills'] as const).some((part) => { const lot = lotOf(role, part); return lot.sees === 'all' && !!lot[act] })))
  if (!now || !showsOwed(limits)) return false
  if (of === 'payment') { const pay = now as Payment, bill = here.one('bill', pay.bill); return !was && pay.dir === 'in' && !pay.offset && !pay.instead && !!bill && bill.way === 'in' && sees('bill', bill) && may('add') }
  if (of === 'transit') return !(now as Kinds['transit']).collector && ofCustomer(here, of, now, sees) && may(was ? 'change' : 'add')
  if (!was) return false
  const keys = moved(was, now)
  if (of === 'bill') return (was as Bill).way === 'in' && (was as Bill).state === 'sent' && (now as Bill).state === 'paid' && keys.every((key) => key === 'state' || key === 'paid') && may('add')
  if (of === 'openingDebt') return keys.every((key) => key === 'paid') && ((now as Kinds['openingDebt']).paid ?? []).slice((was as Kinds['openingDebt']).paid?.length ?? 0).every((pay) => !pay.turns) && may('add')
  return false
}
/** What came of an order with what this role may do to one. Whoever hands it over also says which pieces go along, and changes nothing else of it. */
const HANDS: readonly string[] = ['ready', 'over'], loose = (order: Order) => order.lines.map(({ pieces: _, ...line }) => line)
const stepsOn = (role: Role, was: Order, now: Order) => role.onOrders === 'hands' ? moved({ ...was, channel: salesChannelOf(was), seller: sellerOf(was) }, { ...now, channel: salesChannelOf(now), seller: sellerOf(now) }).every((key) => key === 'state' || key === 'steps' || key === 'lines') && same(loose(was), loose(now)) && (was.state === now.state || (HANDS.includes(now.state) && ['confirmed', 'ready'].includes(was.state)))
  : role.onOrders !== 'keeps' || now.state !== 'cancelled' || was.state === 'cancelled'
/** They may call an order off. */
export const callsOff = (limits: Limit[]): boolean => limits.every(({ roles }) => roles.some((role) => lotOf(role, 'orders').change && !role.onOrders))
const ACCOUNT = ['number', 'bankBin', 'opens', 'currency'] as const
/** A purchase that an order waits for, and that has not come yet. */
export const forSale = (buy: Pick<Buy, 'state' | 'order'>): boolean => buy.state === 'draft' && !!buy.order
const buysGoods = (here: World, role: Role) => goodsTables(here).some((table) => tableLot(role, table.id).change)
const saleBuyer = (here: World, roles: readonly Role[]) => !roles.some((role) => role.noSaleBuys) || roles.some((role) => !role.noSaleBuys && buysGoods(here, role))
/** They may confirm, take in and change those. A role that says no keeps them from it, unless another of theirs buys without saying so. */
export const buysForSales = (here: World, limits: Limit[]): boolean => limits.every(({ roles }) => saleBuyer(here, roles))
/** The number and opening sum of an account stay as they are for them. */
export const fixesAccount = (limits: Limit[]): boolean => !limits.every(({ roles }) => roles.some((role) => lotOf(role, 'bills').change && !role.keepsAccounts))
const ownViewsOnly = (me: Person, was: Table | null, now: Table | null) => !!was && !!now && moved(was, now).every((key) => ['views', 'at', 'by'].includes(key)) && [...was.views, ...now.views].every((one) => one.own === me.id || same(was.views.find((each) => each.id === one.id), now.views.find((each) => each.id === one.id)))
/** Things for sale get a new group, or a plain column that says something of them, and everything that was there stays as it was: no name, no order, no price, nobody's view. A deputy may, without the right to build. */
const PLAIN: readonly string[] = ['text', 'long', 'number', 'choice'], TELLS: readonly string[] = ['id', 'name', 'type', 'options', 'help']
const addsToGoods = (was: Table | null, now: Table | null) => !!was?.sell && !!now && moved(was, now).every((key) => ['fields', 'at', 'by'].includes(key)) && now.fields.length >= was.fields.length && now.fields.every((field, n) => {
  const had = was.fields[n]
  if (!had) return !!field.name.trim() && !was.fields.some((one) => one.id === field.id) && PLAIN.includes(field.type) && Object.entries(field).every(([key, value]) => value === undefined || TELLS.includes(key))
  return same(had, field) || (had.type === 'choice' && field.type === 'choice' && same({ ...had, options: [] }, { ...field, options: [] }) && same(had.options ?? [], (field.options ?? []).slice(0, had.options?.length ?? 0)))
})
/** They set for everybody how the labels of a table look: whoever may build it and sees all of its columns. */
export const setsLabels = (here: World, me: Person | undefined, table: string): boolean => !!me && me.access !== 'guest' && limitsOf(here, me).every(({ roles }) => roles.some((role) => role.builds) && roles.every((role) => { const lot = tableLot(role, table); return lot.money !== 'hidden' && !Object.values(lot.columns ?? {}).includes('hidden') }))
/** It takes away or rewrites something with a column in it that they do not see. */
function hidesIn(here: World, limits: Limit[], was: Table | null, now: Table | null): boolean {
  const hidden = was ? blind(here, limits, was.id) : NO
  if (!hidden) return true
  if (!hidden.size || !was) return false
  return !now || [...hidden].some((id) => !same(was.fields.find((one) => one.id === id), now.fields.find((one) => one.id === id))) || was.views.some((one) => !same(cutView(one, hidden), one) && !same(one, now.views.find((each) => each.id === one.id))) || !same(was.stock, now.stock) || (!!was.labels && !same(cutLabels(was.labels, hidden), was.labels) && !same(was.labels, now.labels))
}
/** An edit that names a column they do not see. Asked before anything is compared: "is it 40?" would be an answer too. */
export function mentioned(here: World, limits: Limit[], { of, item, was, now }: Pick<Change, 'of' | 'item' | 'was' | 'now'>): boolean {
  if (free(limits) || (of !== 'row' && of !== 'table')) return false
  if (of === 'table') { const hidden = blind(here, limits, item) ?? NO; return hidden.size > 0 && [was, now].some((side) => ((side as Partial<Table> | null)?.fields ?? []).some((one) => hidden.has(one.id))) }
  const stood = here.one('row', item) ?? ((now ?? was) as Row), hidden = blind(here, limits, stood.table, stood)
  return [was, now].some((side) => Object.keys((side as Partial<Row> | null)?.values ?? {}).some((key) => !hidden || hidden.has(key)))
}

// ---- who gives what

const RANK = { none: 0, own: 1, all: 2 }, OPEN: Record<Column, number> = { hidden: 0, read: 1, free: 2 }
const holdsLot = (mine_: Lot, theirs: Lot) => theirs.sees === 'none' || (RANK[mine_.sees] >= RANK[theirs.sees] && (['add', 'change', 'drop'] as const).every((act) => !theirs[act] || !!mine_[act]))
/** Does one role of this limit hold all that the other role does? */
const covers = (here: World, limits: Limit[], { roles }: Limit, other: Role): boolean => {
  const fields = here.all('table').map((one) => [one.id, one.fields] as const), ids = new Set([...fields.map(([id]) => id), ...Object.keys(other.tables)]), of = new Map(fields)
  const table = (a: Role, z: Role, id: string) => { const x = tableLot(a, id), y = tableLot(z, id); return holdsLot(x, y) && (y.sees === 'none' || ((of.get(id) ?? []).every((field) => OPEN[columnIn(x, field, a.id)] >= OPEN[columnIn(y, field, z.id)]) && OPEN[x.money ?? 'free'] >= OPEN[y.money ?? 'free'])) }
  const caps = here.one('house', 'house')?.till?.selling?.caps ?? {}
  if (other.cuts && (caps[other.id] ?? 0) > Math.max(0, ...roles.map(r => r.cuts ? caps[r.id] ?? 0 : 0))) return false
  if (here.all('gate').some(g => g.approveBy?.includes(other.id) && !roles.some(r => g.approveBy!.includes(r.id)))) return false
  if (!other.hideSuppliers && (hiddenSupplier(limits) || roles.every(r => r.hideSuppliers))) return false
  if (other.deputy && !roles.some(r => r.deputy)) return false
  if (other.supplierPrices === true && noSupplierListPrices(here, limits)) return false
  return other.opens.every((id) => roles.some((role) => role.opens.includes(id))) && PARTS.every((part) => roles.some((role) => holdsLot(lotOf(role, part), lotOf(other, part)) || (part === 'owed' && holdsLot(lotOf(role, 'bills'), lotOf(other, part))))) && [...ids].every((id) => roles.some((role) => table(role, other, id)))
    && (!other.rest || roles.some((role) => !!role.rest && holdsLot(role.rest, other.rest!) && OPEN[role.rest.money ?? 'free'] >= OPEN[other.rest!.money ?? 'free'])) && (!other.builds || roles.some((role) => role.builds)) && (!other.gives || roles.some((role) => role.gives)) && (!other.cuts || roles.some((role) => role.cuts)) && (!other.passes || roles.some((role) => role.passes)) && (!lotOf(other, 'orders').change || other.onOrders === 'hands' || roles.some((role) => lotOf(role, 'orders').change && (!role.onOrders || role.onOrders === other.onOrders))) && (!lotOf(other, 'bills').change || !!other.keepsAccounts || roles.some((role) => lotOf(role, 'bills').change && !role.keepsAccounts)) && (!!other.noSaleBuys || !buysGoods(here, other) || saleBuyer(here, roles))
}
/** An agent that knows no more than they do. One that works for somebody else could be asked for what is not for them. */
export const within = (here: World, limits: Limit[], me: Person, agent: Person | undefined): boolean => !!agent && (agent.boss === me.id || (limitsOf(here, agent).length > 0 && limitsOf(here, agent).some(({ roles }) => roles.length > 0 && roles.every((role) => limits.every((limit) => covers(here, limits, limit, role))))))
/** May they give this person these roles in place of the ones they had? An owner may. Whoever may give roles gives them to people under
 *  them, never more than they hold themselves, and never takes the last one away: without a role somebody sees everything but what things cost. */
export function mayGive(here: World, me: Person, was: Person, roles: string[]): boolean {
  if (isOwner(me)) return true
  const limits = limitsOf(here, me)
  if (me.agent || was.id === me.id || isOwner(was) || !roles.length || !limits.length || !limits.every((one) => one.roles.some((role) => role.gives)) || !isAbove(here, me.id, was.id)) return false
  // An approval cannot be passed on, even by a deputy who holds it.
  if (roles.some(id => !was.roles?.includes(id) && (here.one('role', id)?.deputy || here.all('gate').some(g => g.approveBy?.includes(id))))) return false
  // Check the whole resulting combination, including pre-existing rights.
  return [...new Set([...(was.roles ?? []), ...roles])].every((id) => { const role = here.one('role', id); return !!role && limits.every((limit) => covers(here, limits, limit, role)) })
}
const LOTS = new Set(['all', 'own', 'none']), COLUMNS = new Set(['hidden', 'read', 'free'])
/** A role that says something nobody knows would be read as less, or as more, than was meant. */
export function sound(role: Role): boolean {
  const lot = (one: Lot | undefined) => !!one && LOTS.has(one.sees) && (one.sees !== 'none' || !(one.add || one.change || one.drop)), table = (one: TableLotLike) => lot(one) && (one.money === undefined || COLUMNS.has(one.money)) && Object.values(one.columns ?? {}).every((each) => COLUMNS.has(each))
  return (role.hideSuppliers === undefined || typeof role.hideSuppliers === 'boolean') && (role.deputy === undefined || typeof role.deputy === 'boolean') && (role.noSaleBuys === undefined || typeof role.noSaleBuys === 'boolean') && (role.supplierPrices === undefined || typeof role.supplierPrices === 'boolean') && !!role.name?.trim() && Array.isArray(role.opens) && role.opens.every((one) => typeof one === 'string') && !!role.parts && Object.entries(role.parts).every(([part, one]) => PARTS.includes(part as RolePart) && lot(one) && (one.sees !== 'own' || OWN.has(part as RolePart))) && !!role.tables && Object.values(role.tables).every(table) && (role.rest === undefined || table(role.rest))
}
type TableLotLike = Lot & { money?: Column; columns?: Record<string, Column> }
// ---- when it changes

/** Does this edit change what somebody's roles show them of other things? Then they are sent all of it anew. */
export function turns(here: World, me: Person | undefined, { of, item, was, now }: { of: Kind; item: string; was: unknown; now: unknown }): boolean {
  if (!me) return false
  if (of === 'person') {
    const a = was as Person | null, b = now as Person | null
    if (!same(a?.exception, b?.exception) || (a?.email !== b?.email && exceptions(here.all('person')).size)) return true
  }
  if (of === 'role') return principals(here, me).some(p => !isOwner(p) && (!p.roles?.length || p.roles.includes(item)))
  if ((of === 'buy' || of === 'supply' || of === 'order') && hiddenSupplier(limitsOf(here, me))) {
    const field = of === 'buy' ? 'from' : of === 'order' ? 'row' : 'seller'
    if ([was, now].some(s => s && typeof s === 'object' && field in s && (of !== 'order' || supplierRow(here, (s as Order).row ?? '')))) return true
  }
  if (of === 'person' && principals(here, me).some(p => p.id === item) &&
      (!was || !now || ['roles','access','boss','agent'].some(key => key in (was as object) || key in (now as object)))) return true
  const limits = limitsOf(here, me)
  if (teamRestricted(here, limits)) {
    if (of === 'house' && !same((was as House | null)?.teams, (now as House | null)?.teams)) return true
    if (of === 'person' && !same((was as Person | null)?.team, (now as Person | null)?.team)) return true
    if (of === 'row' && (!was || !now || (was as Row).bin !== (now as Row).bin)) return true
    const fields = { order: ['row'], bill: ['row', 'order'], thread: ['row'], message: ['under', 'carries'] }[of as 'order']
    if (fields && (!was || !now || fields.some(key => key in (was as object) || key in (now as object)))) return true
  }
  if (!limits.length && of === 'table' && !isOwner(me)) return [was, now].some(side => (side as Partial<Table> | null)?.fields?.some(f => f.seenBy !== undefined))
  if (!limits.length) return false
  // Whoever leads a team sees more when somebody comes into it, and less when they lead it no more.
  if (of === 'house') { const led = (part: unknown) => ((part as Partial<House> | null)?.teams ?? []).filter((one) => limits.some(({ who }) => who.id === one.lead)).map((one) => `${one.id} ${one.name}`); return !same(led(was), led(now)) }
  if (of === 'person') return !!was && !!now && !same((was as Person).team, (now as Person).team) && (item === me.id || !!here.one('house', 'house')?.teams?.some((one) => limits.some(({ who }) => who.id === one.lead)))
  if (of === 'doc') return !!was && !!now && !whole(limits, 'docs') && ['only', 'pen', 'with', 'parent', 'keeper', 'by', 'must', 'way'].some((key) => key in (was as object) || key in (now as object))
  if (of === 'site') return true
  if (of === 'table') return !was || !now || ['fields', 'stock', 'name', 'assignment'].some((key) => key in (was as object) || key in (now as object))
  const turned = { thread: ['whose', 'row'], order: ['whose', 'row'], list: ['who'] }[of as 'thread'], part = { thread: 'customers', order: 'orders', list: 'checks' }[of as 'thread'] as RolePart
  if (turned) return !!was && !!now && !whole(limits, part) && turned.some((key) => key in (was as object) || key in (now as object))
  if ((of === 'message' || of === 'turn') && !was) return !!(now as Message).files?.length
  if (of !== 'row') return false
  const row = here.one('row', item) ?? ((now ?? was) as Row | null)
  // Erased for good, so nobody can say any more what hung on it.
  if (!row) return true
  const fields = here.one('table', row.table)?.fields ?? [], keys = new Set([was, now].flatMap((side) => Object.keys((side as Partial<Row> | null)?.values ?? {})))
  const rule = here.one('table', row.table)?.assignment
  if (rule && keys.has(rule.field) && (rule.teamScoped || !whole(limits, 'orders') || !whole(limits, 'bills') || !whole(limits, 'customers'))) return true
  return fields.some((field) => keys.has(field.id) && (field.type === 'file' || field.type === 'picture' || (field.type === 'person' && !!was && limits.some(({ roles }) => best(roles.map((role) => tableLot(role, row.table))) === 'own'))))
}
export const makesOwn = (here: World, me: Person | undefined, table: string): boolean => limitsOf(here, me).some(({ roles }) => best(roles.map((role) => tableLot(role, table))) === 'own')
