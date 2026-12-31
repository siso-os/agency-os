import { currency, ensure, identifier, minor } from "./money.ts"
import { authorize, type Access } from "./policy.ts"
import { instant } from "./time.ts"

// The widest cost move a bulk import may post by itself. A shop may choose a tighter limit, never a looser one.
export const MAX_SWING_BPS = 3000n

export type CostRow = { sku: string; currency: string; unitCostMinor: bigint; qty?: bigint }
export type Costs = ReadonlyMap<string, { currency: string; unitCostMinor: bigint }>
export type HoldReason = "price-swing" | "no-reference" | "currency-changed"
export type ImportLine = CostRow & {
  status: "ready" | "held_for_review" | "released" | "rejected" | "applied"
  referenceMinor: bigint | null
  /** Signed change in basis points, rounded away from zero so a held row never reads as being on the limit. */
  deltaBps: bigint | null
  hold?: HoldReason; checker?: string; reason?: string; decidedAt?: string
}
export type CostImport = { id: string; maker: string; at: string; maxSwingBps: bigint; lines: readonly ImportLine[] }

function assess(row: CostRow, costs: Costs, limit: bigint) {
  const active = costs.get(row.sku)
  if (!active) return { referenceMinor: null, deltaBps: null, hold: "no-reference" as const }
  const referenceMinor = minor(active.unitCostMinor)
  if (active.currency !== row.currency) return { referenceMinor, deltaBps: null, hold: "currency-changed" as const }
  const delta = row.unitCostMinor - referenceMinor, size = delta < 0n ? -delta : delta
  if (!size) return { referenceMinor, deltaBps: 0n }
  // Nothing can be measured against a free or unpriced item.
  if (!referenceMinor) return { referenceMinor, deltaBps: null, hold: "no-reference" as const }
  const bps = (size * 10000n + referenceMinor - 1n) / referenceMinor
  const result = { referenceMinor, deltaBps: delta < 0n ? -bps : bps }
  // Compare the products, not the rounded basis points.
  return size * 10000n > limit * referenceMinor ? { ...result, hold: "price-swing" as const } : result
}

/** Compare each row with the active cost. This step changes no cost and no stock. */
export function stageCostImport(request: { id: string; maker: string; at: string; rows: readonly CostRow[] },
                                costs: Costs, maxSwingBps = MAX_SWING_BPS): CostImport {
  const { id, maker, at, rows } = request
  identifier(id)
  identifier(maker)
  instant(at)
  ensure(minor(maxSwingBps) <= MAX_SWING_BPS, "swing limit too wide")
  ensure(rows.length > 0, "rows required")
  const seen = new Set<string>()
  const lines = rows.map((row): ImportLine => {
    const { sku, unitCostMinor, qty } = row
    ensure(!seen.has(identifier(sku)), "duplicate SKU in import")
    seen.add(sku)
    const clean = { sku, currency: currency(row.currency), unitCostMinor: minor(unitCostMinor),
      ...(qty === undefined ? {} : { qty: minor(qty, 1n) }) }
    const found = assess(clean, costs, maxSwingBps)
    return { ...clean, ...found, status: found.hold ? "held_for_review" : "ready" }
  })
  return { id, maker, at, maxSwingBps, lines }
}

/** A manager other than the importer releases or rejects one held row and says why. */
export function reviewHeldCost(batch: CostImport, access: Access | null,
                               decision: { sku: string; release: boolean; reason: string; at: string }): CostImport {
  const checker = authorize(access, "approvePurchase")
  ensure(checker !== batch.maker, "self approval")
  const reason = decision.reason.trim()
  ensure(reason.length >= 3 && reason.length <= 500, "reason required")
  ensure(instant(decision.at) >= instant(batch.at), "decision before import")
  const held = batch.lines.find(l => l.sku === decision.sku)
  ensure(held?.status === "held_for_review", "not held for review")
  return { ...batch, lines: batch.lines.map((l): ImportLine => l !== held ? l :
    { ...l, status: decision.release ? "released" : "rejected", checker, reason, decidedAt: decision.at }) }
}

/** Publish `costs` and `batch` together. Post stock only for the `applied` rows: held rows are not among them. */
export function applyCostImport(batch: CostImport, costs: Costs) {
  const next = new Map(costs), applied: ImportLine[] = []
  const lines = batch.lines.map((line): ImportLine => {
    if (line.status !== "ready" && line.status !== "released") return line
    const now = assess(line, costs, batch.maxSwingBps)
    // The decision was about this reference. Another cost since then needs a new import.
    ensure(now.referenceMinor === line.referenceMinor && now.hold === line.hold, "stale reference cost")
    ensure(line.status === "released" ? line.checker && line.checker !== batch.maker : !now.hold, "unreviewed cost")
    next.set(line.sku, { currency: line.currency, unitCostMinor: line.unitCostMinor })
    const done = { ...line, status: "applied" as const }
    applied.push(done)
    return done
  })
  return { costs: next, batch: { ...batch, lines }, applied }
}
