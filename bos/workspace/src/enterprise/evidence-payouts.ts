// Staff say what they sold elsewhere, or what has to be put right, and show it. Somebody else looks at the same picture and
// says yes. Only then is it money to pay.
import { clock, idOf, must, sameId } from './refusal.ts'

export type Evidence = Readonly<{ uri: string; sha256: string }>
type Said = Readonly<{
  id: string; kind: 'sale' | 'adjustment'
  /** Who gets the money, and who wrote this down: often one person. Neither may approve it. */
  staff: string; by: string
  amountMinor: bigint; currency: string; note: string
  evidence: readonly Evidence[]; at: number
}>
type Decision = Readonly<{ by: string; at: number; saw: readonly string[] }>
export type Claim = Said & Readonly<
  | { state: 'declared' }
  | { state: 'refused'; refused: Readonly<{ by: string; at: number; why: string }> }
  | { state: 'payable'; approved: Decision }
  | { state: 'paid'; approved: Decision; paid: Readonly<{ at: number; receipt: string }> }
>

const DIGEST = /^[0-9a-f]{64}$/
/** The house's own store or a web address; nothing that runs or points into the machine. */
const KEPT_AT = /^(?:https:\/\/[^\s/@]+\/\S+|files\/[A-Za-z0-9_-]{1,80})$/

function checkSaid(claim: Said): void {
  idOf(claim.id, 'claim'); idOf(claim.staff, 'staff'); idOf(claim.by, 'by'); clock(claim.at)
  must(claim.kind === 'sale' || claim.kind === 'adjustment', 'BAD_KIND', 'A claim is a sale or an adjustment')
  must(typeof claim.amountMinor === 'bigint' && claim.amountMinor !== 0n && (claim.kind === 'adjustment' || claim.amountMinor > 0n), 'BAD_MONEY', 'A sale is more than nothing, in whole minor units')
  must(/^[A-Z]{3}$/.test(claim.currency), 'BAD_MONEY', 'Say the currency by its three letters')
  must(claim.kind === 'sale' || claim.note.trim(), 'NO_REASON', 'An adjustment says why')
  must(Array.isArray(claim.evidence) && claim.evidence.length > 0, 'NO_EVIDENCE', 'Add a picture or a paper that shows it')
  for (const one of claim.evidence) must(KEPT_AT.test(one.uri) && DIGEST.test(one.sha256), 'BAD_EVIDENCE', 'The evidence needs its place and its SHA-256')
  must(new Set(claim.evidence.map(one => one.sha256)).size === claim.evidence.length, 'BAD_EVIDENCE', 'The same picture is in it twice')
}

/** `others`: the claims already there. A picture that already stands for another claim is not taken again, unless that one was refused. */
export function declare(input: Omit<Said, 'note'> & { note?: string }, others: readonly Claim[] = []): Claim {
  const claim: Claim = { ...input, note: input.note ?? '', evidence: Object.freeze(input.evidence.map(one => Object.freeze({ uri: one.uri, sha256: one.sha256 }))), state: 'declared' }
  checkSaid(claim)
  must(!others.some(one => one.id === claim.id), 'DUPLICATE_CLAIM', 'This claim is already there')
  const used = new Set(others.filter(one => one.state !== 'refused').flatMap(one => one.evidence.map(e => e.sha256)))
  must(!claim.evidence.some(one => used.has(one.sha256)), 'EVIDENCE_REUSED', 'This picture already stands for another claim')
  return Object.freeze(claim)
}

function otherPerson(claim: Said, by: string): void {
  idOf(by, 'by')
  must(!sameId(by, claim.by) && !sameId(by, claim.staff), 'SELF_APPROVAL', 'Somebody other than who wrote it and who is paid has to say yes')
}
const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && new Set(a).size === a.length && a.every(one => b.includes(one))

/** `saw`: the SHA-256 of each file as the approver's page read it just now. A picture that was swapped has another one. */
export function approve(claim: Claim, decision: Decision): Claim {
  must(claim.state === 'declared', 'NOT_OPEN', `This claim is ${claim.state} already`)
  checkSaid(claim); otherPerson(claim, decision.by)
  must(clock(decision.at) >= claim.at, 'BAD_CLOCK', 'Approved before it was written')
  must(sameSet(decision.saw, claim.evidence.map(one => one.sha256)), 'EVIDENCE_CHANGED', 'What you looked at is not what was handed in')
  return Object.freeze({ ...claim, state: 'payable', approved: Object.freeze({ by: decision.by, at: decision.at, saw: Object.freeze([...decision.saw]) }) })
}

export function refuse(claim: Claim, decision: { by: string; at: number; why: string }): Claim {
  must(claim.state === 'declared', 'NOT_OPEN', `This claim is ${claim.state} already`)
  otherPerson(claim, decision.by); clock(decision.at)
  must(decision.why.trim(), 'NO_REASON', 'Say why, so they can put it right')
  return Object.freeze({ ...claim, state: 'refused', refused: Object.freeze({ by: decision.by, at: decision.at, why: decision.why }) })
}

/** The last look before money moves. It does not trust the word `payable` in a row: every rule is held against it again. */
export function assertPayable(claim: Claim): asserts claim is Extract<Claim, { state: 'payable' }> {
  must(claim.state === 'payable' && claim.approved, 'NOT_PAYABLE', `This claim is ${claim.state}, not approved`)
  checkSaid(claim); otherPerson(claim, claim.approved.by)
  must(sameSet(claim.approved.saw, claim.evidence.map(one => one.sha256)), 'EVIDENCE_CHANGED', 'The evidence is not what was approved')
}

export function paid(claim: Claim, by: { at: number; receipt: string }): Claim {
  assertPayable(claim)
  must(by.receipt.trim(), 'NO_RECEIPT', 'A payment needs its receipt')
  return Object.freeze({ ...claim, state: 'paid', paid: Object.freeze({ at: clock(by.at), receipt: by.receipt }) })
}

/** What each person is owed, by currency. Money of two currencies is never one number. */
export function payableTotals(claims: readonly Claim[]): Map<string, Map<string, bigint>> {
  const owed = new Map<string, Map<string, bigint>>()
  for (const claim of claims) {
    if (claim.state !== 'payable') continue
    assertPayable(claim)
    const mine = owed.get(claim.staff) ?? new Map<string, bigint>()
    owed.set(claim.staff, mine.set(claim.currency, (mine.get(claim.currency) ?? 0n) + claim.amountMinor))
  }
  return owed
}
