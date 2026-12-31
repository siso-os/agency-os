// origin: siso build. Whose table the customers are. There is no second list of people: a customer is a row of the table the orders point at, and
// before there are any, of the first table with an email in it that nothing is bought from.
import type { Box } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { newId, type Field, type Row, type Table } from '../base/model.ts'
import { isOwner } from '../base/line.ts'
import { acquired, assigned, sources } from './intake.ts'
import { contactIndex } from './identity.ts'
import { teamOf } from '../base/teams.ts'
import { stockOf } from '../stock/stock.ts'

type Here = Pick<Box, 'all' | 'one'>
/** The tables somebody can be a customer in, the one most orders point at first. */
export function peopleTables(box: Here): Table[] {
  const tables = box.all('table'), marked = tables.filter((one) => one.use === 'customers')
  const from = marked.length ? new Set<string>() : new Set(tables.flatMap((one) => { const field = one.fields.find((each) => each.id === stockOf(one)?.from); return field?.type === 'link' && field.to ? [field.to] : [] }))
  const all = marked.length ? marked : tables.filter((one) => !from.has(one.id) && one.fields.some((field) => field.type === 'email' || field.type === 'phone'))
  if (all.length < 2) return all
  const many = new Map<string, number>()
  for (const { row } of box.all('order')) { const at = row && box.one('row', row)?.table; if (at) many.set(at, (many.get(at) ?? 0) + 1) }
  return all.sort((a, z) => (many.get(z.id) ?? 0) - (many.get(a.id) ?? 0) || a.order - z.order)
}
/** Whoever looks after a customer: the people named on their page. */
export const keepersOf = ({ table, row }: { table: Table; row: Row }): string[] => row.intake?.seller && !table.fields.some(field => field.type === 'person') ? [row.intake.seller] : table.fields.flatMap((one) => { const value = one.type === 'person' ? row.values[one.id] : undefined; return (Array.isArray(value) ? value : value ? [value] : []).map(String) })
/** How many customers the people of each team look after, by the team. */
export function teamKeeps(box: Box): Map<string, number> {
  const out = new Map<string, number>(), tables = new Map(peopleTables(box).map((one) => [one.id, one]))
  for (const row of box.all('row')) { const table = tables.get(row.table); if (!table || row.bin) continue; for (const id of new Set(keepersOf({ table, row }).map((who) => teamOf(box, who)?.id))) if (id) out.set(id, (out.get(id) ?? 0) + 1) }
  return out
}
export interface Buyer { id: string; name: string; phone: string; email: string; row: Row }
const said = (table: Table, row: Row, type: 'phone' | 'email') => { const field = table.fields.find((one) => one.type === type); return field ? String(row.values[field.id] ?? '') : '' }
export const buyerOf = (box: Box, table: Table, row: Row): Buyer => ({ id: row.id, name: rowName(box, row.id), phone: said(table, row, 'phone'), email: said(table, row, 'email'), row })
export function buyersOf(box: Box): Buyer[] {
  const tables = new Map(peopleTables(box).map((one) => [one.id, one]))
  return tables.size ? box.all('row').flatMap((row) => { const table = tables.get(row.table); if (!table || row.bin) return []; const one = buyerOf(box, table, row); return one.name ? [one] : [] }) : []
}
/** Whose number this is already. One line is one customer: a second page for them would have half of what they owe. `table`: in that one only, for
 *  a firm and the person who answers there may well share a line. */
export function whoHas(box: Box, phone: string | undefined, { but, table }: { but?: string; table?: string } = {}): Buyer | undefined {
  if (!phone) return
  const ids = contactIndex(box).find('phone', phone).filter(id => id !== but && (!table || box.one('row', id)?.table === table))
  if (ids.length !== 1 && !table && !but) return
  return buyersOf(box).find(one => one.id === ids[0])
}
// A pasted chat can identify several people. Only a single unambiguous match may fill the order.
export function fromChat(box: Box, phone?: string, email?: string) {
  const index = contactIndex(box)
  const ids = new Set([...index.find('phone', phone ?? ''), ...index.find('email', email ?? '')])
  return ids.size === 1 ? buyersOf(box).find(one => ids.has(one.id)) : undefined
}
/** Somebody new, from what was typed of them: digits are a phone, an @ is an email, the rest is the name. Nothing: there is no table for them. */
export function addBuyer(box: Box, { name, phone, email, source }: { name: string; phone?: string; email?: string; source?: string }, id = newId()): Row | undefined {
  const table = peopleTables(box)[0], head = table?.fields.find((one) => one.type === 'text')
  if (!table || !head || !name.trim()) return
  const me = box.one('person', box.me), seller = me && !isOwner(me) && !me.agent ? box.me : undefined
  if ((seller && !source) || (source && !sources(box).includes(source))) return
  const put = (type: 'phone' | 'email', value?: string) => { const field = table.fields.find((one) => one.type === type); return field && value?.trim() ? { [field.id]: value.trim() } : {} }, now = Date.now()
  return box.put('row', { id, table: table.id, order: Math.max(0, ...box.all('row').filter((one) => one.table === table.id).map((one) => one.order)) + 1, by: box.me, at: now, made: now, intake: { source, seller }, ...(source ? { came: acquired(box, source, now) } : {}), values: { ...(seller ? assigned(table, seller) : {}), [head.id]: name.trim(), ...put('phone', phone), ...put('email', email) } } as Row)
}
/** What a page of one of them starts with, by what each field is. `rest`: everything else, which their page keeps shut. */
export interface Face { name?: Field; phone?: Field; email?: Field; /** The first choice: what kind of customer. */ kind?: Field; person?: Field; address?: Field; note?: Field; rest: Field[] }
export function faceOf(table: Table): Face {
  const at = (test: (one: Field) => boolean, but: (Field | undefined)[] = []) => table.fields.find((one) => test(one) && !but.includes(one)), name = table.fields[0], phone = at((one) => one.type === 'phone'), email = at((one) => one.type === 'email'), kind = at((one) => one.type === 'choice')
  const rule = table.assignment, person = at(one => one.type === 'person' && (!rule || one.id === rule.field))
  const address = at((one) => ['text', 'long'].includes(one.type) && /address|địa chỉ/i.test(one.name), [name]) ?? at((one) => one.type === 'text' && /\b(town|city|place)\b|nơi ở|thành phố/i.test(one.name), [name]), note = at((one) => ['long', 'text'].includes(one.type) && /\bnotes?\b|ghi chú/i.test(one.name), [name, address])
  const taken = [name, phone, kind, person, address, note]
  return { ...(name ? { name } : {}), ...(phone ? { phone } : {}), ...(email ? { email } : {}), ...(kind ? { kind } : {}), ...(person ? { person } : {}), ...(address ? { address } : {}), ...(note ? { note } : {}), rest: table.fields.filter((one) => !taken.includes(one) && one.type !== 'picture') }
}
export const kindOf = (table: Table, row: Row) => { const field = table.fields.find((one) => one.type === 'choice'); return field?.options?.find((one) => one.id === row.values[field.id]) }

export { contactIndex, keyValue } from './identity.ts'

export { checkEntry } from './intake.ts'
