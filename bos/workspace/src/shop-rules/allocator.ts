const bases = ["value", "quantity", "weight", "volume"] as const
const kinds = ["freight", "customs_duty", "insurance", "brokerage", "handling", "import_vat"] as const
export type Basis = typeof bases[number]
export type ChargeKind = typeof kinds[number]
export type Charge = Readonly<{ kind: ChargeKind; amountMinor: bigint; basis: Basis }>
export type ReceiptLine = Readonly<{
  lineId: string
  valueMinor: bigint
  quantity: bigint
  weight?: bigint
  volume?: bigint
}>
export type AllocationOptions = Readonly<{ capitalizeImportVat?: boolean }>
export type Allocation = Readonly<{
  lines: readonly Readonly<{ lineId: string; allocatedMinor: bigint }>[]
  capitalizedMinor: bigint
  excludedChargesMinor: bigint
}>

function positive(n: bigint | undefined): bigint {
  if (typeof n !== "bigint" || n <= 0n) throw Error("INVALID_LINE_MEASURE")
  return n
}

function sum(values: readonly bigint[]) {
  return values.reduce((a, b) => a + b, 0n)
}

// Round each invoice separately. The residual is always smaller than the number of lots.
function apportion(lines: readonly ReceiptLine[], { basis, amountMinor }: Charge): bigint[] {
  const measures = lines.map(line => positive(basis === "value" ? line.valueMinor : line[basis]))
  const denominator = sum(measures)
  const products = measures.map(n => n * amountMinor)
  const shares = products.map(n => n / denominator)
  const order = products.map((n, i) => ({ i, id: lines[i]!.lineId, remainder: n % denominator }))
  order.sort((a, b) => {
    if (a.remainder !== b.remainder) return a.remainder > b.remainder ? -1 : 1
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
  const residual = amountMinor - sum(shares)
  for (let i = 0; i < residual; i++) shares[order[i]!.i]! += 1n
  if (sum(shares) !== amountMinor) throw Error("ALLOCATION_IMBALANCE")
  return shares
}

export function allocateLandedCost(
  lines: readonly ReceiptLine[], charges: readonly Charge[], options: AllocationOptions = {},
): Allocation {
  if (!lines.length) throw Error("EMPTY_RECEIPT")
  const ids = new Set<string>()
  for (const line of lines) {
    if (!line.lineId.trim() || ids.has(line.lineId)) throw Error("INVALID_LINE_ID")
    ids.add(line.lineId)
    positive(line.valueMinor)
    positive(line.quantity)
    if (line.weight !== undefined) positive(line.weight)
    if (line.volume !== undefined) positive(line.volume)
  }
  const totals = lines.map(() => 0n)
  let excludedChargesMinor = 0n
  let invoiced = 0n
  for (const charge of charges) {
    if (!kinds.includes(charge.kind) || !bases.includes(charge.basis) ||
        typeof charge.amountMinor !== "bigint" || charge.amountMinor < 0n) throw Error("INVALID_CHARGE")
    invoiced += charge.amountMinor
    if (charge.kind === "import_vat" && options.capitalizeImportVat !== true) {
      excludedChargesMinor += charge.amountMinor
      continue
    }
    apportion(lines, charge).forEach((share, i) => { totals[i]! += share })
  }
  const capitalizedMinor = sum(totals)
  if (capitalizedMinor + excludedChargesMinor !== invoiced) throw Error("ALLOCATION_IMBALANCE")
  return Object.freeze({
    lines: Object.freeze(lines.map(({ lineId }, i) => Object.freeze({ lineId, allocatedMinor: totals[i]! }))),
    capitalizedMinor, excludedChargesMinor,
  })
}
