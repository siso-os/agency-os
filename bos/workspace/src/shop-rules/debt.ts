import { currency, ensure, identifier, label, minor, OrderError, signedMinor } from "./money.ts"
import { day } from "./time.ts"

export type DebtAccount = { side: "AR" | "AP"; party: string; currency: string }
/** Posted once and never edited. A reversal names the payment or credit note it undoes. Cancel an invoice by credit note. */
export type DebtEvent = Readonly<DebtAccount & { id: string; day: string; amountMinor: bigint } & (
  | { kind: "invoice" | "payment" | "credit"; target?: undefined }
  | { kind: "reversal"; target: string }
)>
export type DebtBalance = DebtAccount & {
  invoicedMinor: bigint; paidMinor: bigint; creditedMinor: bigint; reversedMinor: bigint; balanceMinor: bigint
}
export type CachedDebt = Readonly<DebtAccount & { balanceMinor: bigint }>
export type DebtDrift = DebtAccount & { recomputedMinor: bigint; cachedMinor: bigint | null; driftMinor: bigint }

export class DebtDriftError extends OrderError {
  readonly drift: readonly DebtDrift[]
  constructor(drift: readonly DebtDrift[]) {
    super("cached debt differs from posted events")
    this.drift = drift
  }
}

function account({ side, party, currency: code }: DebtAccount) {
  ensure(side === "AR" || side === "AP", "invalid debt side")
  return [side, label(party), currency(code)].join("\n")
}

/** Balances come only from events: invoiced - paid - credited + reversed. A negative balance is money held for the party. */
export function deriveDebts(events: readonly DebtEvent[], asOf?: string): DebtBalance[] {
  if (asOf !== undefined) day(asOf)
  const byId = new Map<string, DebtEvent>(), undone = new Map<string, bigint>()
  for (const e of events) {
    ensure(!byId.has(identifier(e.id)), "duplicate debt event")
    byId.set(e.id, e)
  }
  const accounts = new Map<string, DebtBalance>()
  for (const e of events) {
    const key = account(e), amount = minor(e.amountMinor, 1n)
    day(e.day)
    ensure(["invoice", "payment", "credit", "reversal"].includes(e.kind), "invalid debt event")
    if (e.kind === "reversal") {
      const target = byId.get(e.target), total = (undone.get(e.target) ?? 0n) + amount
      ensure(target && (target.kind === "payment" || target.kind === "credit") && account(target) === key &&
        target.day <= e.day && total <= target.amountMinor, "invalid reversal")
      undone.set(e.target, total)
    } else ensure(e.target === undefined, "invalid debt event")
    if (asOf !== undefined && e.day > asOf) continue
    const row = accounts.get(key) ?? { side: e.side, party: e.party, currency: e.currency,
      invoicedMinor: 0n, paidMinor: 0n, creditedMinor: 0n, reversedMinor: 0n, balanceMinor: 0n }
    if (e.kind === "invoice") row.invoicedMinor += amount
    else if (e.kind === "payment") row.paidMinor += amount
    else if (e.kind === "credit") row.creditedMinor += amount
    else row.reversedMinor += amount
    accounts.set(key, row)
  }
  return [...accounts].sort(([a], [b]) => a < b ? -1 : 1).map(([, row]) => ({ ...row,
    balanceMinor: signedMinor(row.invoicedMinor - row.paidMinor - row.creditedMinor + row.reversedMinor) }))
}

/** Returns the recomputed balances, or throws with every account whose saved balance is off by even one minor unit.
 * An account with a balance and no saved row, or a saved balance and no events, is drift too. */
export function verifyDebtConservation(events: readonly DebtEvent[], cached: readonly CachedDebt[], asOf?: string) {
  const balances = deriveDebts(events, asOf)
  const actual = new Map(balances.map(row => [account(row), row])), saved = new Map<string, CachedDebt>()
  for (const row of cached) {
    ensure(!saved.has(account(row)), "duplicate cached balance")
    signedMinor(row.balanceMinor)
    saved.set(account(row), row)
  }
  const drift: DebtDrift[] = []
  for (const key of [...new Set([...actual.keys(), ...saved.keys()])].sort()) {
    const { side, party, currency: code } = (actual.get(key) ?? saved.get(key))!
    const recomputedMinor = actual.get(key)?.balanceMinor ?? 0n, cachedMinor = saved.get(key)?.balanceMinor ?? null
    const driftMinor = (cachedMinor ?? 0n) - recomputedMinor
    if (driftMinor) drift.push({ side, party, currency: code, recomputedMinor, cachedMinor, driftMinor })
  }
  if (drift.length) throw new DebtDriftError(drift)
  return balances
}
