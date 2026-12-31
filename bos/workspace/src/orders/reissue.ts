// origin: siso build. Strict cancelled-order re-issue rules: only from cancelled, once per cancelled order, locked to original
// customer, refuses binned products, requires explicit payment mode and never copies old payments.
import type { Box } from '../base/box.ts'
import type { Change, Order, OrderLine, Person } from '../base/model.ts'
import { newId } from '../base/model.ts'
import { nextNumber } from '../order-rules/api.ts'

export type Here = Pick<Box, 'one' | 'all'>
export type ReissuePayMode = 'cash' | 'transfer' | 'card' | 'cod' | 'credit'
export type ReissueStop =
  | 'gone'
  | 'not_cancelled'
  | 'already_reissued'
  | 'customer'
  | 'pay_mode'
  | 'reason'
  | 'lines'
  | 'binned'

const PAY_MODES = new Set<ReissuePayMode>(['cash', 'transfer', 'card', 'cod', 'credit'])
const clean = (value: unknown) => (typeof value === 'string' ? value.normalize('NFC').trim() : '')

export interface ReissueInput {
  id?: string
  source: string
  payMode: string
  reason: string
  row?: string
  who?: string
  lines?: OrderLine[]
  channel?: string
  subSource?: string
  seller?: string
  note?: string
}

/** Plan a replacement order from a cancelled order. Never copies old payments; stamps bidirectional link atomically. */
export function planReissueOrder(
  here: Here,
  me: Person,
  input: ReissueInput,
  now = Date.now(),
): { ok: true; order: Order; changes: Change[] } | { ok: false; stop: ReissueStop } {
  const source = here.one('order', clean(input.source))
  if (!source) return { ok: false, stop: 'gone' }
  if (source.state !== 'cancelled') return { ok: false, stop: 'not_cancelled' }
  if (source.reissuedTo || here.all('order').some((one) => one.reissuedFrom === source.id)) {
    return { ok: false, stop: 'already_reissued' }
  }

  const payMode = clean(input.payMode) as ReissuePayMode
  if (!PAY_MODES.has(payMode)) return { ok: false, stop: 'pay_mode' }
  const reason = clean(input.reason)
  if (!reason || reason.length > 500) return { ok: false, stop: 'reason' }

  // Customer is locked to the cancelled order: cannot swap to a different buyer.
  if (input.row !== undefined && clean(input.row) !== (source.row ?? '')) return { ok: false, stop: 'customer' }
  if (input.who !== undefined && clean(input.who) !== source.who) return { ok: false, stop: 'customer' }

  const lines = (input.lines && input.lines.length ? input.lines : source.lines).map((line) => ({
    ...line,
    id: newId(),
  }))
  if (!lines.length) return { ok: false, stop: 'lines' }
  for (const line of lines) {
    if (!clean(line.words) || !Number.isFinite(line.count) || line.count <= 0 || !Number.isInteger(line.price) || line.price < 0) {
      return { ok: false, stop: 'lines' }
    }
    if (line.stock) {
      const product = here.one('row', line.stock)
      if (!product || product.bin) return { ok: false, stop: 'binned' }
    }
  }

  const newOrderId = clean(input.id) || newId()
  const number = nextNumber(here.all('order'))
  const origin = here.one('house', 'house')?.lang === 'vi' ? `Lập lại từ đơn ${source.number} · ${reason}` : `Re-issued from ${source.number}: ${reason}`
  const noteParts = [clean(input.note), origin].filter(Boolean)
  const fresh: Order = {
    id: newOrderId,
    number,
    who: source.who,
    ...(source.row ? { row: source.row } : {}),
    lines,
    ...(source.off ? { off: source.off } : {}),
    ...(source.taxIn !== undefined ? { taxIn: source.taxIn } : {}),
    currency: source.currency,
    state: 'draft',
    steps: [],
    ...(source.place ? { place: source.place } : {}),
    ...(source.from ? { from: source.from } : {}),
    ...(clean(input.channel) || source.channel ? { channel: clean(input.channel) || source.channel } : {}),
    ...(clean(input.subSource) || source.subSource ? { subSource: clean(input.subSource) || source.subSource } : {}),
    seller: clean(input.seller) || source.seller || source.whose || me.id,
    note: noteParts.join('\n'),
    reissuedFrom: source.id,
    reissuePayMode: payMode,
    by: me.id,
    at: now,
  }
  const updatedSource: Order = { ...source, reissuedTo: newOrderId }
  return {
    ok: true,
    order: fresh,
    changes: [
      { id: newId(), of: 'order', item: fresh.id, was: null, now: fresh, by: me.id, at: now },
      { id: newId(), of: 'order', item: source.id, was: source, now: updatedSource, by: me.id, at: now },
    ],
  }
}

/** Server-side immutability guard for re-issue linkage on Order records. */
export function wrongReissue(here: Here, was: Order | null, now: Order): 'fixed' | undefined {
  if (!was) {
    if (!now.reissuedFrom) return now.reissuedTo ? 'fixed' : undefined
    const source = here.one('order', now.reissuedFrom)
    if (!source || source.state !== 'cancelled') return 'fixed'
    if (source.reissuedTo && source.reissuedTo !== now.id) return 'fixed'
    if (here.all('order').some((one) => one.id !== now.id && one.reissuedFrom === source.id)) return 'fixed'
    if (now.who !== source.who || (now.row ?? '') !== (source.row ?? '')) return 'fixed'
    if (!now.reissuePayMode || !PAY_MODES.has(now.reissuePayMode)) return 'fixed'
    return undefined
  }
  if (was.reissuedFrom !== now.reissuedFrom) return 'fixed'
  if (was.reissuePayMode !== now.reissuePayMode) return 'fixed'
  if (was.reissuedTo && was.reissuedTo !== now.reissuedTo) return 'fixed'
  if (!was.reissuedTo && now.reissuedTo && was.state !== 'cancelled') return 'fixed'
  return undefined
}
