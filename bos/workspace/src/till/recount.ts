// origin: siso build. A drawer that was closed, added up once more from each entry in it, in whole coins and by another hand than the one that closed
// it (`pos-hardware/shift-recon.ts`). What it should have held is fixed when it is closed. A sale that was made without a connection and came in
// afterwards changes the book and not that figure: here it is said, and nobody has to find it at the end of the month.
import { closePosShift, openPosShift, recordShiftMovement, type ShiftMovementType } from '../pos-hardware/index.ts'
import type { Drawer, Payment } from '../base/model.ts'

export interface Recount { /** What the book says now that it should have held. */ expected: number; /** So much more than when it was closed, or less. */ moved: number; /** Entries that were counted. */ many: number }
const stamp = (at: number) => new Date(at).toISOString()
/** Nothing: it is still open, or in a money this cannot count. */
export function recount(drawer: Drawer, payments: readonly Payment[]): Recount | undefined {
  const { closed, currency } = drawer
  if (!closed || (currency !== 'VND' && currency !== 'USD')) return undefined
  let shift = openPosShift({ shiftId: drawer.id, tillId: drawer.till, cashierId: drawer.by, currency, openingFloatMinor: BigInt(drawer.float), openedAtIso: stamp(drawer.at) })
  const put = (movementId: string, type: ShiftMovementType, amount: number, at: number) => { if (amount > 0) shift = recordShiftMovement(shift, { movementId, type, amountMinor: BigInt(amount), atIso: stamp(at) }).state }
  for (const one of drawer.moves) put(`move/${one.id}`, one.dir === 'in' ? 'cash_topup' : 'cash_payout', one.amount, one.at)
  for (const one of payments) { const back = one.dir === 'back', cash = one.way === 'cash'; put(`pay/${one.id}`, cash ? (back ? 'cash_refund' : 'cash_sale') : back ? 'non_cash_refund' : 'non_cash_sale', one.amount + (one.round ?? 0), one.at) }
  // The count itself was made at the till; only what should have been there is asked for here.
  const { expectedCashDrawerMinor } = closePosShift(shift, { countedDenominations: [], closedAtIso: stamp(closed.at), varianceToleranceMinor: 10n ** 18n }), expected = Number(expectedCashDrawerMinor)
  return { expected, moved: expected - closed.expected, many: shift.movements.length }
}
