// origin: siso build. Create or rename a customer straight from a chat order, with normalized phone deduplication
// and atomic linking onto the draft chat order and inbox thread.
import type { Box } from '../base/box.ts'
import type { Change, Order, Person, Row, Table, Thread } from '../base/model.ts'
import { newId } from '../base/model.ts'

export type Here = Pick<Box, 'one' | 'all'>
export type ChatCustomerStop = 'action' | 'name' | 'table' | 'gone' | 'duplicate' | 'order_locked'

const clean = (v: unknown) => (typeof v === 'string' ? v.normalize('NFC').trim() : '')

/** Normalizes phone numbers for duplicate detection (strips punctuation/spaces; normalizes +84/84 prefix to leading 0). */
export function normalizePhone(raw: string): string {
  const digits = clean(raw).replace(/\D+/g, '')
  if (!digits) return ''
  if (digits.startsWith('84') && digits.length >= 10 && digits.length <= 11) return `0${digits.slice(2)}`
  return digits
}

function findCustomerTable(here: Here, tableId?: string): Table | undefined {
  if (tableId) return here.one('table', clean(tableId))
  const tables = here.all('table')
  return (
    tables.find((t) => !t.sell && !t.stock && t.fields.some((f) => f.type === 'phone')) ??
    tables.find((t) => t.fields.some((f) => f.type === 'phone')) ??
    tables.find((t) => !t.sell && !t.stock) ??
    tables[0]
  )
}

function nameFieldOf(table: Table): string {
  return table.fields.find((f) => f.type === 'text')?.id ?? table.fields[0]?.id ?? 'name'
}

export interface ChatCustomerCreateInput {
  id?: string
  tableId?: string
  name: string
  phone?: string
  email?: string
  place?: string
  orderId?: string
  threadId?: string
}

export interface ChatCustomerRenameInput {
  rowId: string
  name: string
  orderId?: string
  threadId?: string
}

/** Plan creating a new customer straight from a chat order, refusing duplicate normalized phones and linking order/thread atomically. */
export function planChatCustomerCreate(
  here: Here,
  me: Person,
  input: ChatCustomerCreateInput,
  now = Date.now(),
): { ok: true; row: Row; changes: Change[] } | { ok: false; stop: ChatCustomerStop; existingRow?: string } {
  const name = clean(input.name)
  if (!name || name.length > 160) return { ok: false, stop: 'name' }
  const table = findCustomerTable(here, input.tableId)
  if (!table) return { ok: false, stop: 'table' }

  const phoneRaw = clean(input.phone)
  const phoneNorm = normalizePhone(phoneRaw)
  const phoneField = table.fields.find((f) => f.type === 'phone')?.id

  if (phoneNorm) {
    for (const r of here.all('row')) {
      if (r.table !== table.id || r.bin) continue
      const existing = phoneField ? r.values[phoneField] : undefined
      if (typeof existing === 'string' && normalizePhone(existing) === phoneNorm) {
        return { ok: false, stop: 'duplicate', existingRow: r.id }
      }
    }
    const ck = here.all('contactKey').find((k) => k.kind === 'phone' && normalizePhone(k.value) === phoneNorm)
    if (ck) {
      const target = here.one('row', ck.row)
      if (target && !target.bin) return { ok: false, stop: 'duplicate', existingRow: target.id }
    }
  }

  let order: Order | undefined
  if (clean(input.orderId)) {
    order = here.one('order', clean(input.orderId))
    if (!order) return { ok: false, stop: 'gone' }
    if (order.state !== 'draft') return { ok: false, stop: 'order_locked' }
  }
  let thread: Thread | undefined
  if (clean(input.threadId)) {
    thread = here.one('thread', clean(input.threadId))
    if (!thread) return { ok: false, stop: 'gone' }
  }

  const values: Record<string, unknown> = { [nameFieldOf(table)]: name }
  if (phoneRaw && phoneField) values[phoneField] = phoneRaw
  const emailField = table.fields.find((f) => f.type === 'email')?.id
  if (clean(input.email) && emailField) values[emailField] = clean(input.email)
  const placeField = table.fields.find(
    (f) => f.type === 'text' && f.id !== nameFieldOf(table) && /address|place|dia chi|địa chỉ/i.test(`${f.id} ${f.name}`),
  )?.id
  if (clean(input.place) && placeField) values[placeField] = clean(input.place)

  const rowId = clean(input.id) || newId()
  const maxOrder = here.all('row').filter((r) => r.table === table.id).reduce((n, r) => Math.max(n, r.order), 0)
  const row: Row = { id: rowId, table: table.id, order: maxOrder + 1, values, by: me.id, at: now, made: now }

  const changes: Change[] = [{ id: newId(), of: 'row', item: row.id, was: null, now: row, by: me.id, at: now }]
  if (order) {
    const nextOrder: Order = { ...order, row: row.id, who: name, ...(clean(input.place) && !order.place ? { place: clean(input.place) } : {}) }
    changes.push({ id: newId(), of: 'order', item: order.id, was: order, now: nextOrder, by: me.id, at: now })
  }
  if (thread) {
    const nextThread: Thread = { ...thread, row: row.id, who: { ...thread.who, name } }
    changes.push({ id: newId(), of: 'thread', item: thread.id, was: thread, now: nextThread, by: me.id, at: now })
  }

  return { ok: true, row, changes }
}

/** Plan renaming an existing customer straight from a chat order and syncing the draft order & inbox thread atomically. */
export function planChatCustomerRename(
  here: Here,
  me: Person,
  input: ChatCustomerRenameInput,
  now = Date.now(),
): { ok: true; row: Row; changes: Change[] } | { ok: false; stop: ChatCustomerStop } {
  const row = here.one('row', clean(input.rowId))
  if (!row || row.bin) return { ok: false, stop: 'gone' }
  const table = here.one('table', row.table)
  if (!table) return { ok: false, stop: 'table' }
  const name = clean(input.name)
  if (!name || name.length > 160) return { ok: false, stop: 'name' }

  let order: Order | undefined
  if (clean(input.orderId)) {
    order = here.one('order', clean(input.orderId))
    if (!order) return { ok: false, stop: 'gone' }
    if (order.state !== 'draft') return { ok: false, stop: 'order_locked' }
  }
  let thread: Thread | undefined
  if (clean(input.threadId)) {
    thread = here.one('thread', clean(input.threadId))
    if (!thread) return { ok: false, stop: 'gone' }
  }

  const nextRow: Row = {
    ...row,
    values: { ...row.values, [nameFieldOf(table)]: name },
    at: now,
  }
  const changes: Change[] = [{ id: newId(), of: 'row', item: row.id, was: row, now: nextRow, by: me.id, at: now }]
  if (order) {
    const nextOrder: Order = { ...order, row: row.id, who: name }
    changes.push({ id: newId(), of: 'order', item: order.id, was: order, now: nextOrder, by: me.id, at: now })
  }
  if (thread) {
    const nextThread: Thread = { ...thread, row: row.id, who: { ...thread.who, name } }
    changes.push({ id: newId(), of: 'thread', item: thread.id, was: thread, now: nextThread, by: me.id, at: now })
  }

  return { ok: true, row: nextRow, changes }
}
