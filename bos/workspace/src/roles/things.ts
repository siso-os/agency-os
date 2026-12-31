// origin: siso build. What a role speaks of. Every kind is a part of one of these, or for nobody's role to say (`null`): what somebody said in a
// room is for the people in it, whatever their roles. A new kind does not compile until it stands here.
import { GATHERED_ALWAYS, GATHERED_PAGE_PART, GATHERED_PART } from '../base/gather.ts'
import type { Kind, Lot, RolePart, Role, TableLot } from '../base/model.ts'

export const PARTS: RolePart[] = ['customers', 'orders', 'days', 'plan', 'hours', 'wages', 'owed', 'bills', 'docs', 'files', 'checks', 'numbers', 'screens', 'boards', 'jobs', 'outside', 'marketing']
export const PART: Record<Kind, RolePart | 'rows' | null> = {
  table: 'rows', row: 'rows',
  job: 'jobs', outlet: 'marketing', pitch: 'marketing', advert: 'marketing', copy: 'marketing', route: 'marketing',
  house: null, person: null, remark: null, room: null, message: null, notice: null, deed: null, later: null, snag: null, gate: null, role: null, letter: null, stay: null, login: null, hatch: null, department: null,
  ...GATHERED_PART,
}
/** What customers owe us, and nothing of what we owe: the invoices to them, their old debts and the money that is on its way ("owed"). All of these are a part of
 *  "bills" too, with the bills of suppliers, the bank and the books, so whoever has those needs no more. This one is for whoever sells, and asks for the money. */
export const owedOf = (of: Kind, item: unknown): boolean => (of === 'bill' ? (item as { way?: string }).way === 'in' : of === 'openingDebt' || of === 'transit')
/** Those of which "their own" says something. */
export const OWN = new Set<RolePart>(['customers', 'orders', 'docs', 'days', 'hours', 'wages', 'bills', 'files', 'checks', 'jobs'])
/** The page each stands on: opening the page and seeing what is on it are one switch. Wages have none. */
export const PAGE: Partial<Record<string, RolePart>> = { cash: 'bills', agents: 'jobs', posts: 'marketing', adverts: 'marketing', words: 'marketing', shop: 'outside', ...GATHERED_PAGE_PART }
/** Pages everybody has: their own, and the ones that say what is wrong or what waits. */
export const ALWAYS = new Set(['home', 'day', 'people', 'yes', 'problems', 'settings', 'print', ...GATHERED_ALWAYS])

export const NONE: Lot = { sees: 'none' }, FULL: Lot = { sees: 'all', add: true, change: true, drop: true }, READ: Lot = { sees: 'all' }, OWNLY: Lot = { sees: 'own', add: true, change: true }
export const lotOf = (role: Role, part: RolePart): Lot => role.parts[part] ?? NONE
export const tableLot = (role: Role, table: string): TableLot => role.tables[table] ?? role.rest ?? NONE
