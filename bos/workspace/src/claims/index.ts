// Public domain entry for staff external-sale claim approval and payout workflows.
export {
  ClaimError,
  DEFAULT_ALLOWED_PROOF_MIMES,
  DEFAULT_CLAIM_POLICY,
  DEFAULT_MAX_PROOF_BYTES,
  type AmendSubmittedClaimInput,
  type ApproveSaleClaimInput,
  type ClaimActor,
  type ClaimActorRole,
  type ClaimAuditAction,
  type ClaimAuditEntry,
  type ClaimCurrencySummary,
  type ClaimErrorCode,
  type ClaimPolicy,
  type ClaimsState,
  type ClaimStatus,
  type ProofAttachment,
  type RecordClaimPayoutInput,
  type RejectSaleClaimInput,
  type SaleClaim,
  type SubmitSaleClaimInput,
} from './model.ts'
export {
  assertActor,
  assertCleanText,
  assertClockMs,
  assertCurrency,
  assertIdentifier,
  assertPositiveMinor,
  validateProofAttachments,
} from './validation.ts'
export {
  amendSubmittedClaim,
  approveSaleClaim,
  emptyClaimsState,
  getClaim,
  getClaimAudit,
  recordClaimPayout,
  rejectSaleClaim,
  submitSaleClaim,
  summarizeClaimsByCurrency,
} from './rules.ts'
export { claimOf, moved as movedClaim, recordOf, stateOf as claimsStateOf } from './kept.ts'
export { agreedClaims } from './kept.ts'
export type { ClaimRecord } from './kinds.ts'
