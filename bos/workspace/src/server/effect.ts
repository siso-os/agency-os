// origin: siso build. A committed intent owns its capacity until the provider settles it.
// A crash after claim may mean the provider accepted it. Only reconciliation can say so.
import { createHash } from 'node:crypto'
import type { World } from '../base/line.ts'
import type { Change, Payment, Turn } from '../base/model.ts'
import { leashOf } from '../hands/may.ts'
import { limitsOf, stopped } from '../roles/rights.ts'
import { mustGo, type Holds } from './hold.ts'
import { sees } from './sight.ts'
import type { Run } from './sql.ts'

export const fingerprint = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export function active(box: World, by: string): boolean {
  if (!by || by === 'server') return true // scheduled house notices
  const person = box.one('person', by)
  return !!person && !person.left && person.access !== 'guest' && !(person.agent && (person.off || box.one('house', 'house')?.still))
}
export function authority(box: World, by: string) {
  const person = box.one('person', by)
  return person && [person.access, person.may, person.boss, limitsOf(box, person)]
}
export interface Intent { id: string; digest: string; actor: string; expires: number }
export function bind(run: Run, one: Intent, state: 'staged' | 'ready' = 'ready') {
  return [...run('INSERT INTO effect(id,digest,actor,expires,state) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING id', one.id, one.digest, one.actor, one.expires, state)].length === 1
}
export function claim(run: Run, holds: Holds | undefined, box: World, one: Intent, now: number) {
  mustGo(holds)
  return active(box, one.actor) && [...run("UPDATE effect SET state='unknown' WHERE id=? AND digest=? AND actor=? AND expires=? AND expires>? AND state='ready' RETURNING id", one.id, one.digest, one.actor, one.expires, now)].length === 1
}
export function finish(run: Run, id: string, state: 'ready' | 'confirmed' | 'failed') {
  run("UPDATE effect SET state=? WHERE id=? AND state='unknown'", state, id)
}
/** No await between the final live check and entering the transport. */
export function transport<T>(holds: Holds | undefined, current: () => boolean, call: () => T): T {
  mustGo(holds)
  if (!current()) throw new Error('The outbound approval is no longer current')
  return call()
}

// The post room constructs headers asynchronously. Pin the actual message and
// recipient in the approval transaction, before that work can observe later edits.
export function mailRevision(box: World, turn: Turn) {
  const thread = box.one('thread', turn.thread)
  if (turn.way !== 'out' || turn.state !== 'sending' || thread?.wire !== 'email') return
  const once = 'inbox/' + turn.id + '.' + (turn.tries ?? 0)
  const dest = thread.who.handle?.trim().toLowerCase()
  return { id: 'turn/' + once, once, dest, actor: turn.by, expires: turn.at + 86_400_000,
    digest: fingerprint([turn.thread, turn.words, turn.files, turn.to, turn.via, turn.tries, turn.at, dest, thread.subject, thread.line, authority(box, turn.by)]) }
}
export function reserveMail(run: Run, box: World, changes: Change[]) {
  for (const { of, now, was } of changes) {
    if (of !== 'turn' || !now) continue
    const turn = now as Turn, before = was as Turn | null
    if (before?.state === 'sending' && before.tries === turn.tries) continue
    const staged = mailRevision(box, turn)
    if (staged) bind(run, staged, 'staged')
  }
}

export interface Allocation extends Intent { capture: string; refund: string; amount: number; currency: string; state: string }
export const allocations = (run: Run, id: string) => [...run('SELECT * FROM effect WHERE refund=? ORDER BY capture', id)] as unknown as Allocation[]
function revision(box: World, refund: Payment, paid: Payment, actor: string, amount: number) {
  return fingerprint([refund, paid, amount, box.one('order', refund.order), box.one('bill', refund.bill), authority(box, actor), authority(box, refund.by),
    box.all('gate').filter(gate => gate.on === 'refund' && !gate.off).sort((a, b) => a.id.localeCompare(b.id))])
}
export class RefundConflict extends Error {}
/** Run inside the same transaction as the approval and payment. No partial reservation. */
export function reserveRefund(run: Run, box: World, refund: Payment, actor: string, expires: number) {
  if (refund.dir !== 'back' || refund.way !== 'card' || refund.turns || refund.key?.startsWith('stripe-')) return
  const paid = box.all('payment').filter(p => p.dir === 'in' && p.key?.startsWith('stripe/') && ((refund.order && p.order === refund.order) || (refund.bill && p.bill === refund.bill)))
  if (!paid.length) return // a card terminal outside Stripe
  let left = refund.amount
  if (!Number.isSafeInteger(left) || left <= 0 || !actor || !active(box, actor) || box.one('person', actor)?.agent) throw new RefundConflict()
  for (const p of paid) {
    if (p.currency !== refund.currency || !Number.isSafeInteger(p.amount)) continue
    const capture = p.key!.slice(7)
    const used = Number([...run('SELECT sum(amount) AS total FROM effect WHERE capture=?', capture)][0]?.total ?? 0)
    const amount = Math.min(left, p.amount - used)
    if (amount <= 0) continue
    const id = 'refund-' + refund.id + '-' + capture
    run('INSERT INTO effect(id,digest,actor,expires,refund,capture,amount,currency) VALUES(?,?,?,?,?,?,?,?)',
      id, revision(box, refund, p, actor, amount), actor, expires, refund.id, capture, amount, refund.currency)
    left -= amount
    if (!left) return
  }
  throw new RefundConflict()
}
export function currentRefund(box: World, refund: Payment, part: Allocation, now: number) {
  const paid = box.all('payment').find(p => p.key === 'stripe/' + part.capture && p.dir === 'in')
  const user = box.one('person', refund.by), actor = box.one('person', part.actor)
  return !!paid && !!actor && !actor.agent && !!user && active(box, user.id) && active(box, actor.id)
    && (!user.agent || leashOf(user, 'money', box.one('house', 'house')?.agentMay) !== 'never') && part.expires > now
    && part.amount > 0 && part.amount <= paid.amount && paid.currency === part.currency
    && fingerprint(box.one('payment', refund.id) ?? null) === fingerprint(refund)
    && revision(box, refund, paid, part.actor, part.amount) === part.digest
    && !stopped(box, user, limitsOf(box, user), 'payment', null, refund, (of, item) => sees(box, user.id, of, item as never))
}
export function confirmRefund(run: Run, part: Allocation, result: { id: string; paymentIntentId?: string; amount: number; currency: string; metadata: Record<string, string>; status: string }) {
  if (!result.id || result.status !== 'succeeded' || result.paymentIntentId !== part.capture || result.metadata.payment !== part.refund || result.currency !== part.currency || result.amount !== part.amount) return false
  const changed = [...run("UPDATE effect SET state='confirmed',ref=? WHERE id=? AND state='unknown' RETURNING id", result.id, part.id)]
  if (changed.length) run('INSERT INTO refund_posting(effect,currency,debit,credit) VALUES(?,?,?,?)', part.id, part.currency, part.amount, part.amount)
  return changed.length === 1
}
