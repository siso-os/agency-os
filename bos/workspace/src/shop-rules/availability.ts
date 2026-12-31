import { ensure, identifier, minor, OrderError } from "./money.ts"
import { available, type Condition, type Layers, type Place } from "./layers.ts"
import { instant } from "./time.ts"

export type StockPosition = Place & { onHand: bigint; reserved: bigint; damagedHold: bigint }
export type StockShort = StockPosition & { requested: bigint; available: bigint; short: bigint }

export class StockShortage extends OrderError {
  readonly shortages: readonly StockShort[]
  constructor(shortages: readonly StockShort[]) {
    super("insufficient available stock")
    this.shortages = shortages
  }
}

/** Signed on purpose: a negative answer means the shelf is already promised beyond what is there. */
export function availableToSell(position: StockPosition) {
  return minor(position.onHand) - minor(position.reserved) - minor(position.damagedHold)
}

/** Read one position from the stock snapshot. Display and opened units count only when asked for by condition.
 * Damaged pieces still on the shelf come from the host. Pieces posted as `damage` have already left `onHand`. */
export function stockPosition(state: Layers, place: Place & { condition?: Condition }, at: string,
                              damagedHold = 0n): StockPosition {
  const { sku, warehouse, condition } = place, now = instant(at)
  let onHand = 0n, free = 0n
  for (const l of state.layers) if (l.sku === sku && l.condition === condition) {
    onHand += l.balances.get(warehouse) ?? 0n
    free += available(state, l, warehouse, now)
  }
  return { sku, warehouse, onHand, reserved: onHand - free, damagedHold: minor(damagedHold) }
}

/** Refuses the whole sale or quote with every shortage. Lines for the same goods and place count together. */
export function requireAvailable(positions: readonly StockPosition[], wanted: readonly (Place & { qty: bigint })[]) {
  const key = (p: Place) => JSON.stringify([identifier(p.sku), identifier(p.warehouse)])
  const known = new Map<string, StockPosition>(), asked = new Map<string, Place & { qty: bigint }>()
  for (const p of positions) {
    ensure(!known.has(key(p)), "duplicate stock position")
    known.set(key(p), p)
  }
  ensure(wanted.length > 0, "items required")
  for (const { sku, warehouse, qty } of wanted) {
    const id = key({ sku, warehouse })
    asked.set(id, { sku, warehouse, qty: minor(qty, 1n) + (asked.get(id)?.qty ?? 0n) })
  }
  const shortages: StockShort[] = []
  for (const [id, { sku, warehouse, qty }] of asked) {
    const p = known.get(id) ?? { sku, warehouse, onHand: 0n, reserved: 0n, damagedHold: 0n }
    const free = availableToSell(p)
    if (qty > free) shortages.push({ sku, warehouse, onHand: p.onHand, reserved: p.reserved,
      damagedHold: p.damagedHold, requested: qty, available: free, short: qty - free })
  }
  if (shortages.length) throw new StockShortage(shortages)
}
