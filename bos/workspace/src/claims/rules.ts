// Pure state-machine transitions and audit log for staff external-sale claims.
import {
  ClaimError,
  DEFAULT_CLAIM_POLICY,
  type AmendSubmittedClaimInput,
  type ApproveSaleClaimInput,
  type ClaimAuditEntry,
  type ClaimCurrencySummary,
  type ClaimPolicy,
  type ClaimsState,
  type RecordClaimPayoutInput,
  type RejectSaleClaimInput,
  type SaleClaim,
  type SubmitSaleClaimInput,
} from './model.ts'
import {
  assertActor,
  assertCleanText,
  assertClockMs,
  assertCurrency,
  assertIdentifier,
  assertPositiveMinor,
  validateProofAttachments,
} from './validation.ts'

export function emptyClaimsState(): ClaimsState {
  return Object.freeze({
    claims: Object.freeze({}),
    audit: Object.freeze([]),
  })
}

function appendAudit(
  state: ClaimsState,
  entry: Omit<ClaimAuditEntry, 'seq'>,
): readonly ClaimAuditEntry[] {
  const next: ClaimAuditEntry = Object.freeze({
    seq: state.audit.length + 1,
    ...entry,
  })
  return Object.freeze([...state.audit, next])
}

function requireClaim(state: ClaimsState, claimId: string): SaleClaim {
  const claim = state.claims[claimId]
  if (!claim) {
    throw new ClaimError('CLAIM_NOT_FOUND', `claim "${claimId}" does not exist`)
  }
  return claim
}

/**
 * Staff submits an external-sale claim with required picture proof metadata and integer money.
 * Enters state `submitted` (not payable until explicitly approved by another authorized actor).
 */
export function submitSaleClaim(
  state: ClaimsState,
  input: SubmitSaleClaimInput,
  policy: ClaimPolicy = DEFAULT_CLAIM_POLICY,
): ClaimsState {
  const id = assertIdentifier(input.id, 'id')
  if (state.claims[id] !== undefined) {
    throw new ClaimError('DUPLICATE_CLAIM_ID', `claim "${id}" already exists`)
  }

  const actor = assertActor(input.actor)
  const nowMs = assertClockMs(input.nowMs, 'nowMs')
  const saleAtMs = assertClockMs(input.saleAtMs, 'saleAtMs')
  if (saleAtMs > nowMs) {
    throw new ClaimError('INVALID_CLOCK', 'saleAtMs cannot be in the future relative to nowMs')
  }

  const externalChannel = assertCleanText(input.externalChannel, 'externalChannel', 80)
  const externalSaleRef = assertCleanText(input.externalSaleRef, 'externalSaleRef', 128)
  const amountMinor = assertPositiveMinor(input.amountMinor, 'amountMinor')
  const currency = assertCurrency(input.currency, 'currency')
  const description = assertCleanText(input.description, 'description', 500)
  const proofs = validateProofAttachments(input.proofs, policy)

  // Block duplicate active claims for the same external sale (rejected claims allow corrected resubmission).
  const dup = Object.values(state.claims).find(
    (existing) =>
      existing.status !== 'rejected' &&
      existing.externalChannel.toLowerCase() === externalChannel.toLowerCase() &&
      existing.externalSaleRef === externalSaleRef,
  )
  if (dup) {
    throw new ClaimError(
      'DUPLICATE_EXTERNAL_SALE',
      `external sale "${externalChannel}:${externalSaleRef}" already has active claim "${dup.id}"`,
    )
  }

  const claim: SaleClaim = Object.freeze({
    id,
    staffId: actor.id,
    externalChannel,
    externalSaleRef,
    saleAtMs,
    amountMinor,
    currency,
    description,
    proofs,
    status: 'submitted',
    submittedAtMs: nowMs,
    updatedAtMs: nowMs,
  })

  return Object.freeze({
    claims: Object.freeze({ ...state.claims, [id]: claim }),
    audit: appendAudit(state, {
      claimId: id,
      action: 'submitted',
      atMs: nowMs,
      actorId: actor.id,
      actorRole: actor.role,
      fromStatus: null,
      toStatus: 'submitted',
    }),
  })
}

/**
 * Allows the submitting staff member to amend a claim ONLY while it is still `submitted`.
 * Strictly refuses any mutation once a claim has been approved, rejected, or paid.
 */
export function amendSubmittedClaim(
  state: ClaimsState,
  input: AmendSubmittedClaimInput,
  policy: ClaimPolicy = DEFAULT_CLAIM_POLICY,
): ClaimsState {
  const claim = requireClaim(state, input.claimId)
  const actor = assertActor(input.actor)
  const nowMs = assertClockMs(input.nowMs, 'nowMs')

  if (claim.status !== 'submitted') {
    throw new ClaimError(
      'POST_APPROVAL_MUTATION_FORBIDDEN',
      `claim "${claim.id}" is "${claim.status}" and cannot be mutated after decision`,
    )
  }
  if (actor.id !== claim.staffId) {
    throw new ClaimError(
      'UNAUTHORIZED_ACTOR',
      `only submitting staff member "${claim.staffId}" may amend claim "${claim.id}"`,
    )
  }

  const nextAmountMinor =
    input.amountMinor !== undefined ? assertPositiveMinor(input.amountMinor, 'amountMinor') : claim.amountMinor
  const nextCurrency =
    input.currency !== undefined ? assertCurrency(input.currency, 'currency') : claim.currency
  const nextDescription =
    input.description !== undefined ? assertCleanText(input.description, 'description', 500) : claim.description
  const nextProofs =
    input.proofs !== undefined ? validateProofAttachments(input.proofs, policy) : claim.proofs

  const updated: SaleClaim = Object.freeze({
    ...claim,
    amountMinor: nextAmountMinor,
    currency: nextCurrency,
    description: nextDescription,
    proofs: nextProofs,
    updatedAtMs: nowMs,
  })

  return Object.freeze({
    claims: Object.freeze({ ...state.claims, [claim.id]: updated }),
    audit: appendAudit(state, {
      claimId: claim.id,
      action: 'amended',
      atMs: nowMs,
      actorId: actor.id,
      actorRole: actor.role,
      fromStatus: 'submitted',
      toStatus: 'submitted',
      ...(input.note ? { note: assertCleanText(input.note, 'note', 300) } : {}),
    }),
  })
}

/**
 * Transitions `submitted -> approved`.
 * Refuses self-approval, non-approver roles, and any non-`submitted` state.
 */
export function approveSaleClaim(
  state: ClaimsState,
  input: ApproveSaleClaimInput,
  policy: ClaimPolicy = DEFAULT_CLAIM_POLICY,
): ClaimsState {
  const claim = requireClaim(state, input.claimId)
  const actor = assertActor(input.actor)
  const nowMs = assertClockMs(input.nowMs, 'nowMs')

  if (!policy.approvalRoles.includes(actor.role)) {
    throw new ClaimError(
      'UNAUTHORIZED_ACTOR',
      `role "${actor.role}" is not permitted to approve external-sale claims`,
    )
  }
  if (actor.id === claim.staffId) {
    throw new ClaimError(
      'SELF_APPROVAL_FORBIDDEN',
      `actor "${actor.id}" cannot approve their own claim "${claim.id}"`,
    )
  }
  if (claim.status !== 'submitted') {
    throw new ClaimError(
      'INVALID_STATE_TRANSITION',
      `cannot approve claim "${claim.id}" from state "${claim.status}"`,
    )
  }
  if (nowMs < claim.submittedAtMs) {
    throw new ClaimError('INVALID_CLOCK', 'approval timestamp cannot precede submittedAtMs')
  }

  const approvalNote = input.note !== undefined ? assertCleanText(input.note, 'note', 300) : undefined
  const updated: SaleClaim = Object.freeze({
    ...claim,
    status: 'approved',
    updatedAtMs: nowMs,
    approvedAtMs: nowMs,
    approvedBy: actor.id,
    ...(approvalNote !== undefined ? { approvalNote } : {}),
  })

  return Object.freeze({
    claims: Object.freeze({ ...state.claims, [claim.id]: updated }),
    audit: appendAudit(state, {
      claimId: claim.id,
      action: 'approved',
      atMs: nowMs,
      actorId: actor.id,
      actorRole: actor.role,
      fromStatus: 'submitted',
      toStatus: 'approved',
      ...(approvalNote !== undefined ? { note: approvalNote } : {}),
    }),
  })
}

/**
 * Transitions `submitted -> rejected`.
 * Requires a non-empty reason and an authorized approver role.
 */
export function rejectSaleClaim(
  state: ClaimsState,
  input: RejectSaleClaimInput,
  policy: ClaimPolicy = DEFAULT_CLAIM_POLICY,
): ClaimsState {
  const claim = requireClaim(state, input.claimId)
  const actor = assertActor(input.actor)
  const nowMs = assertClockMs(input.nowMs, 'nowMs')

  if (!policy.approvalRoles.includes(actor.role)) {
    throw new ClaimError(
      'UNAUTHORIZED_ACTOR',
      `role "${actor.role}" is not permitted to reject external-sale claims`,
    )
  }
  if (typeof input.reason !== 'string' || input.reason.trim().length === 0) {
    throw new ClaimError('REASON_REQUIRED', 'a non-empty rejection reason is required')
  }
  const reason = assertCleanText(input.reason, 'reason', 500)

  if (claim.status !== 'submitted') {
    throw new ClaimError(
      'INVALID_STATE_TRANSITION',
      `cannot reject claim "${claim.id}" from state "${claim.status}"`,
    )
  }
  if (nowMs < claim.submittedAtMs) {
    throw new ClaimError('INVALID_CLOCK', 'rejection timestamp cannot precede submittedAtMs')
  }

  const updated: SaleClaim = Object.freeze({
    ...claim,
    status: 'rejected',
    updatedAtMs: nowMs,
    rejectedAtMs: nowMs,
    rejectedBy: actor.id,
    rejectionReason: reason,
  })

  return Object.freeze({
    claims: Object.freeze({ ...state.claims, [claim.id]: updated }),
    audit: appendAudit(state, {
      claimId: claim.id,
      action: 'rejected',
      atMs: nowMs,
      actorId: actor.id,
      actorRole: actor.role,
      fromStatus: 'submitted',
      toStatus: 'rejected',
      note: reason,
    }),
  })
}

/**
 * Transitions `approved -> paid`.
 * Refuses payout before explicit approval, refuses self-payout, refuses duplicate payout or
 * duplicate payoutReference, and enforces exact integer amount + currency match.
 */
export function recordClaimPayout(
  state: ClaimsState,
  input: RecordClaimPayoutInput,
  policy: ClaimPolicy = DEFAULT_CLAIM_POLICY,
): ClaimsState {
  const claim = requireClaim(state, input.claimId)
  const actor = assertActor(input.actor)
  const nowMs = assertClockMs(input.nowMs, 'nowMs')

  if (!policy.payoutRoles.includes(actor.role)) {
    throw new ClaimError(
      'UNAUTHORIZED_ACTOR',
      `role "${actor.role}" is not permitted to record claim payouts`,
    )
  }
  if (actor.id === claim.staffId) {
    throw new ClaimError(
      'SELF_PAYOUT_FORBIDDEN',
      `actor "${actor.id}" cannot record payout for their own claim "${claim.id}"`,
    )
  }
  if (claim.status === 'paid') {
    throw new ClaimError('ALREADY_PAID', `claim "${claim.id}" was already paid (${claim.payoutReference})`)
  }
  if (claim.status !== 'approved') {
    throw new ClaimError(
      'PAYOUT_REQUIRES_APPROVAL',
      `claim "${claim.id}" is "${claim.status}" and cannot be paid before explicit approval`,
    )
  }
  if (claim.approvedAtMs !== undefined && nowMs < claim.approvedAtMs) {
    throw new ClaimError('INVALID_CLOCK', 'payout timestamp cannot precede approvedAtMs')
  }

  const paidAmountMinor = assertPositiveMinor(input.paidAmountMinor, 'paidAmountMinor')
  const paidCurrency = assertCurrency(input.paidCurrency, 'paidCurrency')
  if (paidAmountMinor !== claim.amountMinor || paidCurrency !== claim.currency) {
    throw new ClaimError(
      'PAYOUT_MISMATCH',
      `payout ${paidAmountMinor.toString()} ${paidCurrency} does not match approved claim ${claim.amountMinor.toString()} ${claim.currency}`,
    )
  }

  const payoutReference = assertCleanText(input.payoutReference, 'payoutReference', 128)
  const duplicateRef = Object.values(state.claims).find(
    (existing) => existing.payoutReference === payoutReference,
  )
  if (duplicateRef) {
    throw new ClaimError(
      'DUPLICATE_PAYOUT_REFERENCE',
      `payoutReference "${payoutReference}" was already used on claim "${duplicateRef.id}"`,
    )
  }

  const payoutNote = input.note !== undefined ? assertCleanText(input.note, 'note', 300) : undefined
  const updated: SaleClaim = Object.freeze({
    ...claim,
    status: 'paid',
    updatedAtMs: nowMs,
    paidAtMs: nowMs,
    paidBy: actor.id,
    payoutReference,
    ...(payoutNote !== undefined ? { payoutNote } : {}),
  })

  return Object.freeze({
    claims: Object.freeze({ ...state.claims, [claim.id]: updated }),
    audit: appendAudit(state, {
      claimId: claim.id,
      action: 'paid',
      atMs: nowMs,
      actorId: actor.id,
      actorRole: actor.role,
      fromStatus: 'approved',
      toStatus: 'paid',
      payoutReference,
      ...(payoutNote !== undefined ? { note: payoutNote } : {}),
    }),
  })
}

export function getClaim(state: ClaimsState, claimId: string): SaleClaim | undefined {
  return state.claims[claimId]
}

export function getClaimAudit(state: ClaimsState, claimId: string): readonly ClaimAuditEntry[] {
  return Object.freeze(state.audit.filter((entry) => entry.claimId === claimId))
}

export function summarizeClaimsByCurrency(state: ClaimsState): readonly ClaimCurrencySummary[] {
  const byCurrency = new Map<
    string,
    {
      submittedCount: number
      submittedTotalMinor: bigint
      approvedCount: number
      approvedTotalMinor: bigint
      paidCount: number
      paidTotalMinor: bigint
      rejectedCount: number
      rejectedTotalMinor: bigint
    }
  >()

  for (const claim of Object.values(state.claims)) {
    let bucket = byCurrency.get(claim.currency)
    if (!bucket) {
      bucket = {
        submittedCount: 0,
        submittedTotalMinor: 0n,
        approvedCount: 0,
        approvedTotalMinor: 0n,
        paidCount: 0,
        paidTotalMinor: 0n,
        rejectedCount: 0,
        rejectedTotalMinor: 0n,
      }
      byCurrency.set(claim.currency, bucket)
    }
    if (claim.status === 'submitted') {
      bucket.submittedCount += 1
      bucket.submittedTotalMinor += claim.amountMinor
    } else if (claim.status === 'approved') {
      bucket.approvedCount += 1
      bucket.approvedTotalMinor += claim.amountMinor
    } else if (claim.status === 'paid') {
      bucket.paidCount += 1
      bucket.paidTotalMinor += claim.amountMinor
    } else {
      bucket.rejectedCount += 1
      bucket.rejectedTotalMinor += claim.amountMinor
    }
  }

  return Object.freeze(
    [...byCurrency.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, bucket]) => Object.freeze({ currency, ...bucket })),
  )
}
