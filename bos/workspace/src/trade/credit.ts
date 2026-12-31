// Trade orders wait as drafts. Their invoice and order are one debt, however many times the desk is refreshed.
import { isOwner, type World } from '../base/line.ts'
import { same } from '../base/merge.ts'
import type { Change, Order } from '../base/model.ts'
import { after, creditOf } from '../debts/limit.ts'
import { stopSays } from '../order-rules/say.ts'
import { worthOf } from '../order-rules/order.ts'
import { tillOf } from '../order-rules/pay.ts'

export interface Balance { owes: number; limit: number; held: boolean }
export interface Consent { override: boolean; reason: string }
export const submitted = (order: Order) => order.from === 'trade' && !order.quote && order.state === 'draft'
export const blocking = (here: World) => here.one('house', 'house')?.creditLimitMode !== 'warn'

export function balanceAfter(here: World, row: string | undefined, currency: string, increase: number): Balance | undefined {
  const before = creditOf(here, row, currency)
  if (!before) return
  const owes = before.owes + increase
  return { owes, limit: before.limit, held: owes > before.limit && blocking(here) }
}

export function pendingBalance(here: World, order: Order) {
  if (!submitted(order)) return
  return balanceAfter(here, order.row, order.currency, Math.max(0, worthOf(order) - tillOf(here).order(order).paid))
}

export function atSubmit(here: World, order: Order): Order {
  const balance = pendingBalance(here, order)
  return balance ? { ...order, overLimitAtSubmit: balance.owes > balance.limit } : order
}

export function approvedBy(here: World, who: string, consent?: Consent) {
  if (consent?.override === true && typeof consent.reason === 'string' && consent.reason.trim() && isOwner(here.one('person', who))) {
    return { override: true as const, by: who, at: Date.now(), reason: consent.reason.trim() }
  }
}

/** The writer supplies only consent and a reason. The server supplies the signer and clock. */
export function signCredit(here: World, who: string, was: Order | null, now: Order): Order {
  if (was?.creditOverride || !now.creditOverride) return now
  const signed = approvedBy(here, who, now.creditOverride)
  return signed ? { ...now, creditOverride: signed } : now
}

export function wrongCredit(here: World, changes: Change[]) {
  const vi = here.one('house', 'house')?.lang === 'vi'
  const fixed = vi ? 'Không thể sửa duyệt hạn mức.' : 'Credit approval cannot be changed.'
  for (const change of changes) {
    if (change.of !== 'order') continue
    const was = change.was as Order | null, now = change.now as Order | null
    if (was?.creditOverride && !same(was.creditOverride, now?.creditOverride)) return fixed
    if (!now) continue
    if ((!was && now.overLimitAtSubmit !== undefined && !now.saw) || (was && was.overLimitAtSubmit !== now.overLimitAtSubmit)) return fixed
    const confirm = was && submitted(was) && now.state === 'confirmed'
    const approval = now.creditOverride
    if (approval && !was?.creditOverride && (!confirm || approval.by !== change.by || !approvedBy(here, change.by, approval))) return fixed
    if (!confirm || !blocking(here)) continue
    // Project the whole transaction, including any payment, without counting the linked invoice twice.
    const next = after(here, changes), credit = creditOf(next, now.row, now.currency)
    if (credit && credit.owes > credit.limit && (!approval || was?.creditOverride)) {
      return stopSays('creditLimit', vi ? 'vi' : 'en')
    }
  }
}
