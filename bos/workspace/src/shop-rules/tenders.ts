import { instant } from "./time.ts"
import { currency, ensure, identifier, minor } from "./money.ts"

export type Tender = {
  source: string
  source_id: string
  method: "cash" | "card" | "bank_transfer" | "cod" | "trade_in"
  capturedAt: string
  currency: string
  amountMinor: bigint
}
export type BankLine = { amountMinor: bigint; currency: string }
export type Capture = Tender & { changeMinor: bigint; appliedMinor: bigint }

export function settlement(totalMinor: bigint, captures: Capture[], creditedMinor = 0n) {
  ensure(minor(creditedMinor) <= minor(totalMinor), "excess credit")
  const paidMinor = captures.reduce((sum, p) => sum + minor(p.appliedMinor), 0n)
  const changeMinor = captures.reduce((sum, p) => sum + minor(p.changeMinor), 0n)
  const due = totalMinor - creditedMinor - paidMinor
  const cashMinor = captures.reduce((sum, p) => p.method === "cash" ? sum + p.appliedMinor : sum, 0n)
  return { cashMinor, paidMinor, changeMinor, balanceMinor: due > 0n ? due : 0n, refundMinor: due < 0n ? -due : 0n }
}

export function capturePayment(
  balanceMinor: bigint, code: string, captures: Capture[], tender: Tender, bankLine?: BankLine | null,
): Capture[] {
  const { source, source_id, method, amountMinor } = tender
  identifier(source)
  identifier(source_id)
  minor(amountMinor, 1n)
  ensure(currency(code) === tender.currency, "currency mismatch")
  ensure(["cash", "card", "bank_transfer", "cod", "trade_in"].includes(method), "invalid tender method")
  const previous = captures.find(p => p.source === source && p.source_id === source_id)
  if (previous) {
    ensure(previous.method === method && previous.amountMinor === amountMinor && previous.currency === code,
      "payment key conflict")
    return captures
  }
  ensure(minor(balanceMinor) > 0n, "already settled")
  const changeMinor = amountMinor > balanceMinor ? amountMinor - balanceMinor : 0n
  ensure(!changeMinor || method === "cash", "only cash can produce change")
  if (method === "bank_transfer")
    ensure(source === "bank" && bankLine?.currency === code && bankLine.amountMinor === amountMinor,
      "confirmed bank line required")
  const capturedAt = tender.capturedAt
  instant(capturedAt)
  return [...captures, { capturedAt, source, source_id, method, currency: code, amountMinor, changeMinor,
    appliedMinor: amountMinor - changeMinor }]
}

export function splitTenders(totalMinor: bigint, code: string, tenders: Tender[], bankLines?: ReadonlyMap<string, BankLine>) {
  currency(code)
  let captures: Capture[] = []
  let balance = minor(totalMinor)
  for (const tender of tenders) {
    const next = capturePayment(balance, code, captures, tender, bankLines?.get(tender.source_id))
    if (next !== captures) balance -= next.at(-1)!.appliedMinor
    captures = next
  }
  return { captures, ...settlement(totalMinor, captures) }
}
