export class OrderError extends Error {}

export function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new OrderError(message)
}

export function identifier(value: unknown): string {
  ensure(typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(value), "invalid identifier")
  return value
}

const currencies = new Set<string>(Intl.supportedValuesOf("currency"))

export function currency(code: unknown): string {
  ensure(typeof code === "string" && currencies.has(code), "invalid ISO 4217 currency")
  return code
}

export function minor(value: unknown, minimum = 0n): bigint {
  ensure(typeof value === "bigint" && value >= minimum && value < 2n ** 63n, "invalid minor units or quantity")
  return value
}

// Largest remainders, with input order breaking equal ties.
export function allocateDiscount(discount: bigint, weights: bigint[]): bigint[] {
  const total = weights.reduce((sum, weight) => sum + minor(weight), 0n)
  ensure(minor(discount) <= total, "discount exceeds subtotal")
  if (!total) return weights.map(() => 0n)
  const shares = weights.map(weight => weight * discount / total)
  const rank = weights.map((weight, index) => ({ index, remainder: weight * discount % total }))
  rank.sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1)
  let left = discount - shares.reduce((sum, n) => sum + n, 0n)
  for (const { index } of rank) {
    if (!left) break
    shares[index] = shares[index]! + 1n
    left--
  }
  return shares
}

export class InvalidInput extends Error {}

export function label(value: unknown): string {
  if (typeof value !== "string" || !value || value.trim() !== value || value.length > 160 ||
      /[\x00-\x1f]/.test(value)) throw new InvalidInput()
  return value
}

export function units(value: unknown, minimum = 0n): bigint {
  if (typeof value === "string" && /^(0|[1-9][0-9]{0,18})$/.test(value)) value = BigInt(value)
  if (typeof value !== "bigint" || value < minimum || value > 9223372036854775807n)
    throw new InvalidInput()
  return value
}

export function signedMinor(value: unknown) {
  return minor(value, -(2n ** 63n))
}

// SQLite STRICT columns. Read money with bigint enabled and validate the stored timestamp on import.
export function checkColumns(columns: readonly { name: string; type: string; kind: "money" | "instant" }[]) {
  for (const column of columns) {
    const type = column.kind === "money" ? "INTEGER" : "TEXT"
    ensure(column.type.toUpperCase() === type, "invalid storage for " + label(column.name))
  }
}

export function inclusiveVat(gross: bigint, basisPoints: bigint) {
  const divisor = 10000n + minor(basisPoints)
  const absolute = signedMinor(gross) < 0n ? -gross : gross
  const net = (absolute * 10000n + divisor / 2n) / divisor
  return gross < 0n ? net - absolute : absolute - net
}
