import { currency, ensure, identifier, minor } from "./money.ts"
import { FloorRefusal } from "./invoicing.ts"
import { authorize, type Access } from "./policy.ts"
import { instant } from "./time.ts"

/** `netPriceMinor` is the whole line after its discount and before tax. An unknown landed cost is null. */
export type MarginLine = {
  lineId: string; sku: string; currency: string; quantity: bigint; netPriceMinor: bigint; landedUnitMinor: bigint | null
}
export type MarginShort = MarginLine & { minAllowedPriceMinor: bigint | null; shortMinor: bigint | null }
export type MarginOverride = { access: Access | null; reason: string; at: string }
export type MarginAudit = MarginShort & { sale: string; floorBps: bigint; actor: string; reason: string; at: string }

export class MarginRefusal extends FloorRefusal {
  readonly lines: readonly MarginShort[]
  constructor(message: string, lines: readonly MarginShort[]) {
    super(message)
    this.lines = lines
  }
}

/** Landed cost plus `floorBps` of that cost, rounded up on each unit so no line slips under by a fraction. */
export function minAllowedPrice(landedUnitMinor: bigint, floorBps: bigint, quantity = 1n) {
  const margin = (minor(landedUnitMinor) * minor(floorBps) + 9999n) / 10000n
  return minor((landedUnitMinor + margin) * minor(quantity, 1n))
}

/** Returns the audit rows to save with the sale: none when every line clears the floor.
 * A manager may waive the margin, never the landed cost itself. */
export function enforceMarginFloor(sale: string, lines: readonly MarginLine[], floorBps: bigint,
                                   override?: MarginOverride): MarginAudit[] {
  identifier(sale)
  minor(floorBps)
  ensure(lines.length > 0 && new Set(lines.map(l => identifier(l.lineId))).size === lines.length, "distinct lines required")
  const below: MarginShort[] = [], fatal: MarginShort[] = []
  for (const line of lines) {
    identifier(line.sku)
    currency(line.currency)
    minor(line.quantity, 1n)
    minor(line.netPriceMinor)
    if (line.landedUnitMinor === null) {
      fatal.push({ ...line, minAllowedPriceMinor: null, shortMinor: null })
      continue
    }
    const minAllowedPriceMinor = minAllowedPrice(line.landedUnitMinor, floorBps, line.quantity)
    if (line.netPriceMinor >= minAllowedPriceMinor) continue
    const row = { ...line, minAllowedPriceMinor, shortMinor: minAllowedPriceMinor - line.netPriceMinor }
    below.push(row)
    if (line.netPriceMinor < line.landedUnitMinor * line.quantity) fatal.push(row)
  }
  if (fatal.length) throw new MarginRefusal("unknown landed cost or below it", fatal)
  if (!below.length) return []
  if (!override) throw new MarginRefusal("below margin floor", below)
  const actor = authorize(override.access, "override"), reason = override.reason.trim()
  ensure(reason.length >= 3 && reason.length <= 500, "reason required")
  instant(override.at)
  return below.map(row => ({ ...row, sale, floorBps, actor, reason, at: override.at }))
}
