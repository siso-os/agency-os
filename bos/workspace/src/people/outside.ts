// origin: siso build. Owed outside-account closeouts written in the same step as leaving: closed only when the other side
// confirms, kept pending on errors or timeouts, never called without an explicit yes first, escalated by name after three
// failed attempts, and cancelled if the person comes back before the call lands.
import type { Box } from '../base/box.ts'
import { newId, type OutsideClose } from '../base/model.ts'

export const OUTSIDE_UNSWEPT_MS = 15 * 60_000
export const OUTSIDE_STUCK_MS = 12 * 3_600_000
export const MAX_OUTSIDE_ATTEMPTS = 3

export type OutsideReply =
  | { ok: true; outcome: 'closed' | 'already' | 'not-found' }
  | { ok: false; error: string }

export type OutsideSender = (req: { stayId: string; close: OutsideClose }) => Promise<OutsideReply>

/** Close an owed outside closeout only on explicit confirmation from the other side. */
export function settleOutsideClose(row: OutsideClose, reply: OutsideReply, now = Date.now()): OutsideClose {
  if (row.state !== 'pending') return row
  if (reply.ok) {
    return { ...row, state: 'closed', outcome: reply.outcome, attempts: row.attempts + 1, lastAt: now, closedAt: now }
  }
  return { ...row, state: 'pending', attempts: row.attempts + 1, lastAt: now, lastError: reply.error.slice(0, 200) }
}

/** Queue one pending closeout per service account in the caller's transaction/step. Deduplicates already-pending services. */
export function queueOutsideCloseouts(existing: readonly OutsideClose[] | undefined, items: readonly { id: string; service: string }[], now = Date.now()): OutsideClose[] {
  const out = [...(existing ?? [])]
  const pending = new Set(out.filter((one) => one.state === 'pending').map((one) => one.service))
  for (const item of items) {
    if (pending.has(item.service)) continue
    pending.add(item.service)
    out.push({ id: item.id, service: item.service, state: 'pending', attempts: 0, createdAt: now })
  }
  return out
}

/** Record an explicit person's yes before an outside service account may be ended. */
export function approveOutsideClose(box: Box, who: string, closeId: string, now = Date.now()): boolean {
  for (const stay of box.all('stay')) {
    const list = stay.outside ?? []
    const idx = list.findIndex((one) => one.id === closeId && one.state === 'pending')
    if (idx < 0) continue
    const next = list.map((one, i) => (i === idx ? { ...one, approved: { by: who, at: now } } : one))
    box.patch('stay', stay.id, { outside: next, at: now })
    return true
  }
  return false
}

/** Cancel still-pending closeouts when somebody returns before the outside system was called. */
export function cancelPendingCloseouts(existing: readonly OutsideClose[] | undefined, now = Date.now()): OutsideClose[] {
  return (existing ?? []).map((one) => (one.state === 'pending' ? { ...one, state: 'cancelled', outcome: 'cancelled', closedAt: now } : one))
}

/** Whether a purge is safe for this person: no outside account may remain pending. */
export const purgeSafeOutside = (existing: readonly OutsideClose[] | undefined): boolean =>
  !(existing ?? []).some((one) => one.state === 'pending')

/** Ask an owner by name once a closeout has failed three times, and stop automatic retries. */
export function escalatePendingOutside(box: Box, now = Date.now()): number {
  const owner = box.all('person').find((one) => one.access === 'owner' && !one.agent && !one.left)
  if (!owner) return 0
  const vi = box.one('house', 'house')?.lang === 'vi'
  let count = 0
  for (const stay of box.all('stay')) {
    const list = stay.outside ?? []
    if (!list.some((one) => one.state === 'pending' && one.attempts >= MAX_OUTSIDE_ATTEMPTS && !one.escalatedAt)) continue
    const who = box.one('person', stay.id)?.name ?? stay.id
    const next = list.map((one) => {
      if (one.state !== 'pending' || one.attempts < MAX_OUTSIDE_ATTEMPTS || one.escalatedAt) return one
      count++
      const why = one.lastError ? ` (${one.lastError})` : ''
      const words = vi
        ? `${owner.name}, việc đóng tài khoản ${one.service} cho ${who} đã lỗi ${one.attempts} lần${why}. Hãy tự đóng hoặc kiểm tra lại.`
        : `${owner.name}, closing ${one.service} for ${who} failed ${one.attempts} times${why}. Please close it by hand or check it.`
      box.put('notice', { id: newId(), to: owner.id, by: owner.id, at: now, words })
      return { ...one, escalatedAt: now, escalateTo: owner.id }
    })
    box.patch('stay', stay.id, { outside: next, at: now })
  }
  return count
}

/** Sweep approved pending outside closeouts: never calls without an explicit yes, retries failures, escalates at attempt 3. */
export async function sweepOutsideCloseouts(
  box: Box,
  send?: OutsideSender,
  now = Date.now(),
): Promise<{ closed: number; retried: number; escalated: number; skippedUnapproved: number }> {
  let closed = 0, retried = 0, skippedUnapproved = 0
  for (const stay of box.all('stay')) {
    const list = stay.outside ?? []
    if (!list.some((one) => one.state === 'pending')) continue
    let changed = false
    const next: OutsideClose[] = []
    for (const one of list) {
      if (one.state !== 'pending' || one.attempts >= MAX_OUTSIDE_ATTEMPTS || one.escalatedAt) { next.push(one); continue }
      if (!one.approved) { skippedUnapproved++; next.push(one); continue }
      if (!send) { next.push(one); continue }
      let reply: OutsideReply
      try { reply = await send({ stayId: stay.id, close: one }) }
      catch (err) { reply = { ok: false, error: err instanceof Error ? err.message : String(err) } }
      const updated = settleOutsideClose(one, reply, now)
      changed = true
      if (updated.state === 'closed') closed++
      else retried++
      next.push(updated)
    }
    if (changed) box.patch('stay', stay.id, { outside: next, at: now })
  }
  const escalated = escalatePendingOutside(box, now)
  return { closed, retried, escalated, skippedUnapproved }
}

/** Health summary so stuck or unswept closeouts are never silent. */
export function outsideHealth(box: Pick<Box, 'all'>, now = Date.now()): { pending: number; stuck: number; unswept: number } {
  let pending = 0, stuck = 0, unswept = 0
  for (const stay of box.all('stay')) {
    for (const one of stay.outside ?? []) {
      if (one.state !== 'pending') continue
      pending++
      if (now - one.createdAt > OUTSIDE_STUCK_MS) stuck++
      if (now - (one.lastAt ?? one.createdAt) > OUTSIDE_UNSWEPT_MS) unswept++
    }
  }
  return { pending, stuck, unswept }
}
