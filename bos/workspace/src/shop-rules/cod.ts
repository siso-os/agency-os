import { ensure, identifier, minor } from "./money.ts"

export function codDue(goods: bigint, deposit: bigint, delivery: bigint) {
  ensure(minor(deposit) <= minor(goods), "excess deposit")
  return minor(goods - deposit + minor(delivery))
}

type Collection = { reference: string; collected: bigint; fee: bigint; remitted: bigint }
export function reconcileCod(rows: readonly Collection[], expected: ReadonlyMap<string, bigint>) {
  const seen = new Set<string>()
  const lines = rows.map(row => {
    ensure(!seen.has(identifier(row.reference)), "duplicate remittance")
    seen.add(row.reference)
    const due = minor(expected.get(row.reference))
    const difference = minor(row.remitted) + minor(row.fee) - due
    return { ...row, difference, shortfall: due - minor(row.collected) }
  })
  const exceptions = lines.filter(l => l.difference || l.shortfall || !l.remitted)
  return { exceptions, statements: exceptions.length ? [] : lines, fees: lines.reduce((n, l) => n + l.fee, 0n) }
}
