// origin: siso build. Roles to start from, made from the tables a business has: what stands on a shelf, who its customers are, what things cost.
import type { Box } from '../base/box.ts'
import { daysField, limitField } from '../base/credit.ts'
import { fold } from '../base/fold.ts'
import { same } from '../base/merge.ts'
import { newId, type Column, type Field, type Lot, type Role, type RolePart, type Table, type TableLot } from '../base/model.ts'
import { columnIn, isAmount } from './rights.ts'
import { FULL, OWNLY, PARTS, READ, tableLot } from './things.ts'

export type Draft = Omit<Role, 'id' | 'by' | 'at' | 'order'>
export const READY = ['accounts', 'sales', 'warehouse', 'desk', 'manager', 'books'] as const
export type ReadyId = (typeof READY)[number]
const NAMES: Record<ReadyId, [en: string, vi: string, icon: string]> = { accounts: ['Accounts', 'Kế toán', 'Calculator'], sales: ['Sales', 'Bán hàng', 'Handshake'], warehouse: ['Warehouse', 'Kho', 'Warehouse'], desk: ['Front desk', 'Lễ tân', 'BellRing'], manager: ['Manager', 'Quản lý', 'Compass'], books: ['Outside bookkeeper', 'Kế toán ngoài', 'BookOpen'] }
/** What a customer pays, where the table says so: the price, the one before it, and what it costs in another place. */
const soldAt = ({ sell }: Table) => new Set(sell ? [sell.price, sell.was, ...(sell.channels ?? []).map((one) => one.field)] : [])
/** The numbers the workspace itself reads, so it knows what they are: what is left, when to order, a weight, how many went, how much somebody may owe and how long, and in a
 *  diary how long it takes and for how many. Without them a till would ask for the wrong day, and a booking would have the wrong length. */
function known(table: Table, all: readonly Table[]) {
  const { stock, sell, views } = table, moves = all.flatMap((one) => one.stock?.moves ?? []).filter((move) => move.table === table.id), diary = views.some((one) => one.kind === 'diary') ? table.fields.filter((one) => one.type === 'number') : []
  return new Set([stock?.field, stock?.low, stock?.full, stock?.pack, stock?.least, stock?.m3, stock?.kg, sell?.weighed, sell?.tax, limitField(table)?.id, daysField(table)?.id, ...moves.map((one) => one.count), ...views.map((one) => one.until), ...diary.map((one) => one.id)])
}
/** What may be a cost, a wage or a profit: an amount nothing calls a price, or a number nothing explains (a list brought in has "Cost" as a plain number). It goes by what
 *  the column is and never by its name, which differs from language to language: "luong" is a wage and, in "so luong", how many. */
const hides = (table: Table, all: readonly Table[]) => { const sold = soldAt(table), told = known(table, all); return table.fields.filter((one) => one.id === table.stock?.cost || (!sold.has(one.id) && !told.has(one.id) && (isAmount(one) || one.type === 'number' || one.type === 'percent'))) }
const WORK: Lot = { sees: 'all', add: true, change: true }, ALL_PAGES = ['inbox', 'calls', 'outside', 'shop', 'stores', 'orders', 'till', 'customers', 'buying', 'supply', 'docs', 'tables', 'screens', 'numbers', 'calendar', 'boards', 'talk', 'checks', 'training', 'quests', 'coach', 'rota', 'time', 'pay', 'daily', 'ways', 'paper', 'story', 'agents', 'rules', 'money', 'debts', 'cash', 'bank', 'profit', 'files', 'wins', 'begin',
  // An agency's pages. Each is off until a business asks for it, so no other business gains one. Revenue share is money the owner and the books keep.
  'reach', 'shows', 'studio', 'talent', 'cover', 'retainer', 'bespoke', 'repeats', 'hiring', 'accounts', 'partners', 'claims', 'targets', 'post-views', 'client-drive', 'room-automations']
const without = (lot: Lot, table: Table, all: readonly Table[]): TableLot => { const inner = hides(table, all); return { ...lot, ...(inner.length ? { columns: Object.fromEntries(inner.map((one) => [one.id, 'hidden' as Column])) } : {}) } }
export function draftOf(box: Pick<Box, 'all'>, id: ReadyId, vi: boolean): Draft {
  const all = box.all('table'), [en, viet, icon] = NAMES[id], each = (make: (table: Table) => TableLot | null) => Object.fromEntries(all.flatMap((one) => { const lot = make(one); return lot ? [[one.id, lot]] : [] })), base = { name: vi ? viet : en, icon }
  const shelves = all.filter((one) => one.stock), moved = new Set(shelves.flatMap((one) => one.stock!.moves.map((move) => move.table))), onShelf = all.filter((one) => one.stock || moved.has(one.id))
  // Whoever takes goods in says whose they are.
  const sellers = new Set(shelves.flatMap((one) => { const from = one.fields.find((field) => field.id === one.stock!.from); return from?.to ? [from.to] : [] }))
  switch (id) {
    case 'accounts': return { ...base, opens: ['orders', 'buying', 'supply', 'money', 'debts', 'cash', 'bank', 'profit', 'time', 'pay', 'daily', 'ways', 'tables', 'docs', 'files', 'numbers', 'calendar', 'talk', 'checks', 'training', 'quests', 'coach', 'flow'], parts: { orders: READ, bills: FULL, wages: FULL, hours: FULL, docs: READ, files: WORK, numbers: FULL, days: WORK, checks: OWNLY }, tables: {}, rest: READ }
    // Where nobody's name can stand on a row, "their own" would be nothing.
    case 'sales': return { ...base, opens: ['orders', 'inbox', 'calls', 'tables', 'docs', 'files', 'calendar', 'talk', 'checks', 'training', 'quests', 'coach', 'flow', 'time', 'pay', 'daily', 'ways'], parts: { orders: OWNLY, customers: OWNLY, docs: READ, files: OWNLY, days: OWNLY, hours: OWNLY, checks: OWNLY }, tables: each((one) => without(one.fields.some((field) => field.type === 'person') ? OWNLY : READ, one, all)), rest: { ...READ, money: 'hidden' } }
    // Goods, what takes from them, and who they come from. Any other table is not opened, and the role says so: whose it is, only the owner knows.
    case 'warehouse': return { ...base, opens: ['orders', 'buying', 'supply', 'tables', 'files', 'docs', 'checks', 'training', 'quests', 'coach', 'flow', 'talk', 'time', 'pay', 'daily', 'ways', 'rota', 'calendar'], parts: { orders: { sees: 'all', change: true }, docs: READ, files: OWNLY, checks: OWNLY, hours: OWNLY, plan: READ, days: OWNLY }, tables: each((one) => (onShelf.includes(one) ? { ...WORK, money: 'hidden' } : sellers.has(one.id) || one.sell ? { ...READ, money: 'hidden' } : null)) }
    case 'desk': return { ...base, opens: ['orders', 'till', 'customers', 'inbox', 'calls', 'calendar', 'rota', 'tables', 'docs', 'files', 'checks', 'training', 'quests', 'coach', 'flow', 'talk', 'time', 'pay', 'daily', 'ways', 'outside', 'shop'], parts: { orders: WORK, customers: WORK, days: WORK, plan: READ, docs: READ, files: WORK, checks: OWNLY, hours: OWNLY, outside: READ }, tables: each((one) => without(WORK, one, all)), rest: { ...READ, money: 'hidden' } }
    case 'manager': return { ...base, opens: ALL_PAGES, parts: { ...(Object.fromEntries(PARTS.map((part) => [part, FULL])) as Record<RolePart, Lot>), wages: { sees: 'own' } }, tables: {}, rest: FULL, builds: true, gives: true, cuts: true }
    case 'books': return { ...base, opens: ['money', 'debts', 'cash', 'bank', 'files', 'tables'], parts: { bills: READ, files: READ }, tables: each((one) => (one.fields.some(isAmount) ? READ : null)) }
  }
}
export const addRole = (box: Box, draft: Draft): Role => box.put('role', { ...draft, id: newId(), order: Math.max(0, ...box.all('role').map((one) => one.order)) + 1, by: box.me, at: Date.now() })
/** Those that are not there yet, by their name. */
export function readyRoles(box: Pick<Box, 'all'>, vi: boolean): Draft[] { const had = new Set(box.all('role').map((one) => fold(one.name))); return READY.map((id) => draftOf(box, id, vi)).filter((one) => !had.has(fold(one.name))) }
/** A role somebody makes starts without what things cost: whoever makes it opens that by hand. */
export const costsHidden = (box: Pick<Box, 'all'>): Role['tables'] => Object.fromEntries(box.all('table').flatMap((one) => (one.stock?.cost ? [[one.id, { sees: 'none', columns: { [one.stock.cost]: 'hidden' } } satisfies TableLot]] : [])))
/** What a role sees beyond a new one of its kind: "Khách hàng" has the word for goods in it, so a storekeeper may hold the customers because of their name alone.
 *  Nothing is taken away by itself; the owner is shown it until they change it or keep it. */
export function beyond(box: Pick<Box, 'all'>, role: Role): { table: Table; fields?: Field[] }[] {
  if (role.kept) return []
  const id = (['sales', 'warehouse', 'desk'] as const).find((one) => NAMES[one].slice(0, 2).some((name) => fold(name) === fold(role.name)) || same(draftOf(box, one, false).parts, role.parts)); if (!id) return []
  const now: Role = { ...role, rest: undefined, ...draftOf(box, id, false) }
  return box.all('table').flatMap((table) => {
    if (tableLot(role, table.id).sees === 'none') return []
    if (tableLot(now, table.id).sees === 'none') return [{ table }]
    const fields = table.fields.filter((one) => columnIn(tableLot(role, table.id), one) !== 'hidden' && columnIn(tableLot(now, table.id), one) === 'hidden')
    return fields.length ? [{ table, fields }] : []
  })
}
/** What an owner opens themselves, on a role there was nothing to say about, is their own choice: it is kept, and nobody asks about it. */
export const chosen = (box: Pick<Box, 'all'>, role: Role, part: Partial<Role>): Partial<Role> => (!beyond(box, role).length && beyond(box, { ...role, ...part }).length ? { ...part, kept: true } : part)
