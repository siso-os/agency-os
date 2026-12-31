// origin: siso build. Between what is kept (plain numbers, one record a claim) and the rules (`rules.ts`, whole amounts as bigint). The page and the
// server both come through here, so a claim moves on only the way the rules move it.
import { isAbove, isOwner } from '../base/line.ts'
import type { Person } from '../base/model.ts'
import type { ClaimRecord } from './kinds.ts'
import { ClaimError, type ClaimActor, type ClaimErrorCode, type ClaimsState, type SaleClaim } from './model.ts'
import { amendSubmittedClaim, approveSaleClaim, recordClaimPayout, rejectSaleClaim, submitSaleClaim } from './rules.ts'

const whole = (amount: number) => { if (!Number.isSafeInteger(amount)) throw new ClaimError('INVALID_MONEY', 'amount must be a whole number of the smallest unit'); return BigInt(amount) }

export const claimOf = (one: ClaimRecord): SaleClaim => ({
  id: one.id, staffId: one.by, externalChannel: one.channel, externalSaleRef: one.ref, saleAtMs: one.soldAt, amountMinor: whole(one.amount), currency: one.currency, description: one.words,
  proofs: one.proofs.map((each) => ({ id: each.file, filename: each.name, mimeType: each.type, byteLength: each.size, sha256: each.sha, storageRef: each.file })),
  status: one.state, submittedAtMs: one.at, updatedAtMs: one.changed,
  ...(one.yes ? { approvedAtMs: one.yes.at, approvedBy: one.yes.by, ...(one.yes.note ? { approvalNote: one.yes.note } : {}) } : {}),
  ...(one.no ? { rejectedAtMs: one.no.at, rejectedBy: one.no.by, rejectionReason: one.no.why } : {}),
  ...(one.paid ? { paidAtMs: one.paid.at, paidBy: one.paid.by, payoutReference: one.paid.ref, ...(one.paid.note ? { payoutNote: one.paid.note } : {}) } : {}),
})

export function recordOf(one: SaleClaim): ClaimRecord {
  const amount = Number(one.amountMinor); if (!Number.isSafeInteger(amount)) throw new ClaimError('INVALID_MONEY', 'amount is too large to keep exactly')
  return {
    id: one.id, channel: one.externalChannel, ref: one.externalSaleRef, soldAt: one.saleAtMs, amount, currency: one.currency, words: one.description,
    proofs: one.proofs.map((each) => ({ file: each.id, name: each.filename, type: each.mimeType, size: each.byteLength, sha: each.sha256 })),
    state: one.status, changed: one.updatedAtMs, by: one.staffId, at: one.submittedAtMs,
    ...(one.approvedBy !== undefined && one.approvedAtMs !== undefined ? { yes: { by: one.approvedBy, at: one.approvedAtMs, ...(one.approvalNote ? { note: one.approvalNote } : {}) } } : {}),
    ...(one.rejectedBy !== undefined && one.rejectedAtMs !== undefined ? { no: { by: one.rejectedBy, at: one.rejectedAtMs, why: one.rejectionReason ?? '' } } : {}),
    ...(one.paidBy !== undefined && one.paidAtMs !== undefined ? { paid: { by: one.paidBy, at: one.paidAtMs, ref: one.payoutReference ?? '', ...(one.payoutNote ? { note: one.payoutNote } : {}) } } : {}),
  }
}

export const stateOf = (all: readonly ClaimRecord[]): ClaimsState => ({ claims: Object.fromEntries(all.map((one) => [one.id, claimOf(one)])), audit: [] })

/** Who somebody is to this claim: an owner, whoever pays wages out, whoever leads the person who claims, or staff. */
export const actorOf = (here: Parameters<typeof isAbove>[0], me: Person, staff: string, pays: boolean): ClaimActor => ({ id: me.id, role: isOwner(me) ? 'owner' : pays ? 'finance' : isAbove(here, me.id, staff) ? 'manager' : 'staff' })

/** What the rules make of `was` when somebody asks for `now`. Throws a `ClaimError` where they do not allow it. The caller holds the answer against `now`. */
export function moved(all: readonly ClaimRecord[], was: ClaimRecord | null, now: ClaimRecord, actor: ClaimActor): ClaimRecord {
  const state = stateOf(all), asked = claimOf(now), claimId = now.id, nowMs = now.changed
  const next = !was ? submitSaleClaim(state, { ...asked, actor, nowMs })
    : now.state === 'paid' ? recordClaimPayout(state, { claimId, actor, nowMs, paidAmountMinor: asked.amountMinor, paidCurrency: asked.currency, payoutReference: now.paid?.ref ?? '', ...(now.paid?.note ? { note: now.paid.note } : {}) })
      : now.state === 'approved' ? approveSaleClaim(state, { claimId, actor, nowMs, ...(now.yes?.note ? { note: now.yes.note } : {}) })
        : now.state === 'rejected' ? rejectSaleClaim(state, { claimId, actor, nowMs, reason: now.no?.why ?? '' })
          : amendSubmittedClaim(state, { claimId, actor, nowMs, amountMinor: asked.amountMinor, currency: asked.currency, description: asked.description, proofs: asked.proofs })
  return recordOf(next.claims[claimId]!)
}

/** The app's one-word reasons (`base/kind.ts`) for what the rules refuse. */
export const WHY = {
  INVALID_INPUT: 'unfilled', INVALID_CLOCK: 'fixed', INVALID_MONEY: 'unfilled', INVALID_CURRENCY: 'unfilled', PROOF_REQUIRED: 'unfilled', INVALID_PROOF_MIME: 'unfilled', PROOF_TOO_LARGE: 'unfilled', INVALID_PROOF_METADATA: 'unfilled',
  DUPLICATE_CLAIM_ID: 'said', DUPLICATE_EXTERNAL_SALE: 'said', CLAIM_NOT_FOUND: 'gone', UNAUTHORIZED_ACTOR: 'role', SELF_APPROVAL_FORBIDDEN: 'own', SELF_PAYOUT_FORBIDDEN: 'own', INVALID_STATE_TRANSITION: 'step', PAYOUT_REQUIRES_APPROVAL: 'step',
  ALREADY_PAID: 'said', DUPLICATE_PAYOUT_REFERENCE: 'said', PAYOUT_MISMATCH: 'fixed', POST_APPROVAL_MUTATION_FORBIDDEN: 'fixed', REASON_REQUIRED: 'unpicked',
} as const satisfies Record<ClaimErrorCode, string>

/** The sales somebody said yes to, paid out or not: what other pages may count as really sold. */
export const agreedClaims = (all: readonly ClaimRecord[]): ClaimRecord[] => all.filter((one) => one.state === 'approved' || one.state === 'paid')
