import type { Receipt } from "./receipt.ts"
import { currency, InvalidInput, label, units } from "./money.ts"

export type CostFloor = { sku: string; currency: string; buy_minor: bigint; landed_minor: bigint; floor_minor: bigint }

// Receipt values are already converted to the posting currency. Round up per unit so
// a residual minor unit on a lot cannot lower the minimum sale price.
export function receiptFloor(receipt: Receipt, lineId: string, sku: string,
                             postingCurrency: string, minimumMarginMinor: bigint): CostFloor {
  if (receipt.status !== "posted" || typeof minimumMarginMinor !== "bigint") throw new InvalidInput()
  const lot = receipt.snapshot.lots.find(item => item.lineId === lineId)
  if (!lot) throw new InvalidInput()
  const perUnit = (amount: bigint) => units((amount + lot.quantity - 1n) / lot.quantity)
  const landed_minor = perUnit(receipt.margin(lineId, 0n).effectiveCostMinor)
  return {
    sku: label(sku), currency: currency(postingCurrency), buy_minor: perUnit(lot.valueMinor),
    landed_minor, floor_minor: units(landed_minor + units(minimumMarginMinor)),
  }
}
