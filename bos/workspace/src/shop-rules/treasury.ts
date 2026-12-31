import { currency, ensure, identifier, label, minor, signedMinor } from "./money.ts"
import { day } from "./time.ts"

export type Bill = { id: string; party: string; side: "AR" | "AP"; issued: string; currency: string; amount: bigint }
export type Statement = {
  source: "BANK" | "COD"; sourceId: string; booked: string; account: string
  currency: string; reference: string; amount: bigint
}
export type Payment = Pick<Statement, "account" | "booked" | "currency" | "reference" | "amount"> &
  { invoice: string; source?: string }
export type Reconciliation = { payments: Payment[]; matched: Statement[] }

function due(bill: Bill, payments: Payment[], asOf?: string) {
  return minor(bill.amount, 1n) - payments.reduce((sum, p) =>
    p.invoice === bill.id && p.currency === bill.currency && (!asOf || day(p.booked) <= asOf) ? sum + p.amount : sum, 0n)
}

export function dailyBalances(bills: Bill[], payments: Payment[], code: string, asOf: string, reported: ReadonlyMap<string, bigint>) {
  day(asOf)
  currency(code)
  const actual = new Map<string, bigint>()
  for (const b of bills) if (b.side === "AR" && b.currency === code && day(b.issued) <= asOf)
    actual.set(b.party, (actual.get(b.party) ?? 0n) + due(b, payments, asOf))
  return [...new Set([...actual.keys(), ...reported.keys()])].sort()
    .map(party => ({ party, actual: actual.get(party) ?? 0n, reported: signedMinor(reported.get(party) ?? 0n) }))
    .filter(r => r.actual !== r.reported)
}

// Null means human review. Caller serializes this transition with all other changes to outstanding balances.
export function match(state: Reconciliation, bills: Bill[], line: Statement, toleranceDays?: number): Reconciliation | null {
  identifier(line.sourceId)
  label(line.account)
  label(line.reference)
  currency(line.currency)
  day(line.booked)
  ensure(["BANK", "COD"].includes(line.source) && signedMinor(line.amount), "invalid statement")
  const key = line.source + ":" + line.sourceId
  const prior = state.matched.find(p => p.source === line.source && p.sourceId === line.sourceId)
  if (prior) {
    ensure(prior.amount === line.amount && prior.account === line.account && prior.currency === line.currency &&
      prior.reference === line.reference && prior.booked === line.booked, "statement conflict")
    return state
  }
  const matched = [...state.matched, { ...line }]
  const same = (p: Payment) => p.account === line.account && p.currency === line.currency
  const exact = (p: Payment) => p.reference === line.reference && p.booked === line.booked
  if (line.source === "BANK" && line.reference.includes(",")) {
    const ids = line.reference.split(",").map(s => s.trim())
    if (new Set(ids).size !== ids.length || ids.some(id => !/^[A-Za-z0-9._:/-]+$/.test(id)) ||
        state.payments.some(p => same(p) && exact(p))) return null
    const rows = bills.filter(b => ids.includes(b.id) && b.side === "AR" && day(b.issued) <= line.booked && b.currency === line.currency)
    if (rows.length !== ids.length || new Set(rows.map(b => b.id)).size !== ids.length ||
        rows.some(b => b.party !== rows[0]!.party)) return null
    const split = rows.map(b => ({ ...line, invoice: b.id, amount: due(b, state.payments), source: key }))
    if (split.some(p => p.amount <= 0n) || split.reduce((n, p) => n + p.amount, 0n) !== line.amount) return null
    return { matched, payments: [...state.payments, ...split] }
  }
  const days = toleranceDays ?? 0
  ensure(Number.isSafeInteger(days) && days >= 0 && days <= 31, "invalid matching window")
  const candidates = state.payments.filter(p => !p.source && same(p) && p.amount === line.amount &&
    Math.abs(Date.parse(day(p.booked)) - Date.parse(line.booked)) <= days * 86400000)
  const normalize = (s: string) => s.toUpperCase().replace(/[\s-]/g, "")
  let found = candidates.filter(exact)
  if (!found.length && toleranceDays !== undefined && normalize(line.reference))
    found = candidates.filter(p => normalize(p.reference) === normalize(line.reference))
  if (found.length !== 1) return null
  return { matched, payments: state.payments.map(p => p === found[0] ? { ...p, source: key } : p) }
}
