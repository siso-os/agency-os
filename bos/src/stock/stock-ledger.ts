// origin: siso build (kit2-papers). Pure stock-ledger conservation, transfer state, count drift and barcode checks.

export interface StockMove {
  /** Base transfer/move id; transfers create `<id>-out` and `<id>-in`. */
  id: string
  sku: string
  branch: string
  /** Signed delta in whole integer units (negative = out, positive = in). */
  delta: number
}

export interface TransferInput {
  id: string
  sku: string
  fromBranch: string
  toBranch: string
  qty: number
}

/** Running on-hand balance for a branch+SKU across append-only moves. */
export function branchOnHand(moves: readonly StockMove[], branch: string, sku: string): number {
  let sum = 0
  for (const move of moves) {
    if (move.branch === branch && move.sku === sku) sum += move.delta
  }
  return sum
}

/** Global sum across all branches for a SKU (or all SKUs when omitted). */
export function totalStock(moves: readonly StockMove[], sku?: string): number {
  let sum = 0
  for (const move of moves) {
    if (!sku || move.sku === sku) sum += move.delta
  }
  return sum
}

/**
 * Records a stock transfer as paired `-out` and `-in` ledger entries.
 * Refuses same-branch moves, zero/invalid/non-integer qtys, over-on-hand qty, and duplicate transfer IDs.
 */
export function recordTransfer(moves: readonly StockMove[], input: TransferInput): StockMove[] {
  const { id, sku, fromBranch, toBranch, qty } = input
  if (!id || !id.trim()) throw new RangeError('transfer.id: required')
  if (fromBranch === toBranch) throw new RangeError('transfer: cannot transfer to the same branch')
  if (typeof qty !== 'number' || !Number.isFinite(qty) || !Number.isInteger(qty) || !Number.isSafeInteger(qty) || qty <= 0) {
    throw new RangeError(`transfer.qty: expected a positive safe integer, got ${String(qty)}`)
  }
  const outId = `${id}-out`
  const inId = `${id}-in`
  if (moves.some((m) => m.id === id || m.id === outId || m.id === inId)) {
    throw new RangeError(`transfer.id: duplicate transfer '${id}'`)
  }
  const available = branchOnHand(moves, fromBranch, sku)
  if (qty > available) {
    throw new RangeError(`transfer.qty: ${qty} exceeds on-hand ${available} at ${fromBranch}`)
  }
  return [
    ...moves,
    { id: outId, sku, branch: fromBranch, delta: -qty },
    { id: inId, sku, branch: toBranch, delta: qty },
  ]
}

export type TransferState = 'draft' | 'in-transit' | 'received'

/** Exact delta applied by a transfer in each state so company total (origin + transit + destination) never changes. */
export function transferEffect(state: TransferState, qty: number): { origin: number; inTransit: number; destination: number } {
  if (typeof qty !== 'number' || !Number.isFinite(qty) || !Number.isInteger(qty) || qty < 0) {
    throw new RangeError(`transfer.qty: expected a non-negative integer, got ${String(qty)}`)
  }
  if (state === 'draft') return { origin: 0, inTransit: 0, destination: 0 }
  if (state === 'in-transit') return { origin: -qty, inTransit: qty, destination: 0 }
  return { origin: -qty, inTransit: 0, destination: qty }
}

/** Clamps negative stock to 0 for valuation so oversold SKUs never appear as negative assets. */
export function stockValuation(qty: number, unitCost: number): number {
  if (!Number.isFinite(qty) || !Number.isFinite(unitCost) || !Number.isInteger(unitCost) || unitCost < 0) {
    throw new RangeError('stockValuation: expected finite qty and non-negative integer unitCost')
  }
  return qty <= 0 ? 0 : qty * unitCost
}

/** Refuses merging away an oversold SKU so shortfall history is never lost. */
export function canMergeSku(sourceOnHand: number): boolean {
  return sourceOnHand >= 0
}

/** Covers any negative shortfall first when receiving stock; returns how many units fill shortfall vs free stock. */
export function applyReceiptToShortfall(onHand: number, received: number): { coveredShortfall: number; addedFree: number; finalOnHand: number } {
  if (!Number.isInteger(onHand) || !Number.isInteger(received) || received < 0) {
    throw new RangeError('applyReceiptToShortfall: expected integer onHand and non-negative integer received')
  }
  const shortfall = onHand < 0 ? -onHand : 0
  const coveredShortfall = Math.min(shortfall, received)
  const addedFree = received - coveredShortfall
  return { coveredShortfall, addedFree, finalOnHand: onHand + received }
}

/** Re-snapshots live stock when completing a draft count, warning if stock moved since count start. */
export function reconcileStockCount(input: { snapshotAtStart: number; liveSystemQty: number; countedQty: number }) {
  const { snapshotAtStart, liveSystemQty, countedQty } = input
  const driftDelta = liveSystemQty - snapshotAtStart
  return {
    variance: countedQty - liveSystemQty,
    hasDrift: driftDelta !== 0,
    driftDelta,
    finalQty: countedQty,
  }
}

export interface VariantBarcode {
  variantId: string
  gtin?: string | null
}

/** Flags duplicate GTIN/barcodes shared across variants and omits clashing codes from public feeds. */
export function findDuplicateBarcodes(variants: readonly VariantBarcode[]): {
  clashes: { gtin: string; variantIds: string[] }[]
  publicGtins: Record<string, string>
} {
  const byGtin = new Map<string, string[]>()
  for (const variant of variants) {
    const code = variant.gtin?.trim()
    if (!code) continue
    const list = byGtin.get(code) ?? []
    list.push(variant.variantId)
    byGtin.set(code, list)
  }
  const clashes: { gtin: string; variantIds: string[] }[] = []
  const publicGtins: Record<string, string> = {}
  for (const [gtin, variantIds] of byGtin) {
    if (variantIds.length > 1) {
      clashes.push({ gtin, variantIds })
    } else {
      publicGtins[variantIds[0]!] = gtin
    }
  }
  return { clashes, publicGtins }
}
