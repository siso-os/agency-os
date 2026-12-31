import type { Lot } from "./receipt.ts"
import { ensure, minor } from "./money.ts"

// Difference of cumulative half-up shares. Never multiply the display unit cost.
// The supplier refunds goods only. Returned import charges move to expense.
export function returnCost(lot: Lot, before: bigint, quantity: bigint) {
  const after = minor(before) + minor(quantity, 1n)
  ensure(after <= lot.quantity, "excess return")
  function portion(total: bigint) {
    const at = (n: bigint) => (total * n + lot.quantity / 2n) / lot.quantity
    return at(after) - at(before)
  }
  const cost = portion(lot.totalCostMinor), credit = portion(lot.valueMinor)
  return { cost, credit, expense: cost - credit }
}

// A new allocation changes the outstanding stock and expense, never earlier return documents.
export function costCorrection(lot: Lot, returned: bigint, revisedCharges: bigint) {
  ensure(minor(returned) <= lot.quantity, "excess return")
  const change = minor(revisedCharges) - lot.allocatedMinor
  const gone = (total: bigint) => (total * returned + lot.quantity / 2n) / lot.quantity
  const expense = gone(lot.totalCostMinor + change) - gone(lot.totalCostMinor)
  return { inventory: change - expense, expense, payable: -change }
}
