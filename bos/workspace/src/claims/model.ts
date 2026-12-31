// Pure domain types, policy defaults, and error definitions for staff external-sale claims.

export type ClaimStatus = 'submitted' | 'approved' | 'rejected' | 'paid'

export type ClaimActorRole = 'staff' | 'manager' | 'finance' | 'owner'

export type ClaimErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CLOCK'
  | 'INVALID_MONEY'
  | 'INVALID_CURRENCY'
  | 'PROOF_REQUIRED'
  | 'INVALID_PROOF_MIME'
  | 'PROOF_TOO_LARGE'
  | 'INVALID_PROOF_METADATA'
  | 'DUPLICATE_CLAIM_ID'
  | 'DUPLICATE_EXTERNAL_SALE'
  | 'CLAIM_NOT_FOUND'
  | 'UNAUTHORIZED_ACTOR'
  | 'SELF_APPROVAL_FORBIDDEN'
  | 'SELF_PAYOUT_FORBIDDEN'
  | 'INVALID_STATE_TRANSITION'
  | 'PAYOUT_REQUIRES_APPROVAL'
  | 'ALREADY_PAID'
  | 'DUPLICATE_PAYOUT_REFERENCE'
  | 'PAYOUT_MISMATCH'
  | 'POST_APPROVAL_MUTATION_FORBIDDEN'
  | 'REASON_REQUIRED'

export class ClaimError extends Error {
  readonly code: ClaimErrorCode

  constructor(code: ClaimErrorCode, message: string) {
    super(message)
    this.name = 'ClaimError'
    this.code = code
  }
}

export interface ClaimActor {
  readonly id: string
  readonly role: ClaimActorRole
}

export interface ProofAttachment {
  readonly id: string
  readonly filename: string
  readonly mimeType: string
  readonly byteLength: number
  readonly sha256: string
  readonly storageRef: string
}

export interface SaleClaim {
  readonly id: string
  readonly staffId: string
  readonly externalChannel: string
  readonly externalSaleRef: string
  readonly saleAtMs: number
  readonly amountMinor: bigint
  readonly currency: string
  readonly description: string
  readonly proofs: readonly ProofAttachment[]
  readonly status: ClaimStatus
  readonly submittedAtMs: number
  readonly updatedAtMs: number
  readonly approvedAtMs?: number
  readonly approvedBy?: string
  readonly approvalNote?: string
  readonly rejectedAtMs?: number
  readonly rejectedBy?: string
  readonly rejectionReason?: string
  readonly paidAtMs?: number
  readonly paidBy?: string
  readonly payoutReference?: string
  readonly payoutNote?: string
}

export type ClaimAuditAction =
  | 'submitted'
  | 'amended'
  | 'approved'
  | 'rejected'
  | 'paid'

export interface ClaimAuditEntry {
  readonly seq: number
  readonly claimId: string
  readonly action: ClaimAuditAction
  readonly atMs: number
  readonly actorId: string
  readonly actorRole: ClaimActorRole
  readonly fromStatus: ClaimStatus | null
  readonly toStatus: ClaimStatus
  readonly note?: string
  readonly payoutReference?: string
}

export interface ClaimsState {
  readonly claims: Readonly<Record<string, SaleClaim>>
  readonly audit: readonly ClaimAuditEntry[]
}

export interface ClaimPolicy {
  readonly allowedProofMimeTypes: readonly string[]
  readonly maxProofBytes: number
  readonly maxProofCount: number
  readonly approvalRoles: readonly ClaimActorRole[]
  readonly payoutRoles: readonly ClaimActorRole[]
}

export interface SubmitSaleClaimInput {
  readonly id: string
  readonly actor: ClaimActor
  readonly externalChannel: string
  readonly externalSaleRef: string
  readonly saleAtMs: number
  readonly amountMinor: bigint
  readonly currency: string
  readonly description: string
  readonly proofs: readonly ProofAttachment[]
  readonly nowMs: number
}

export interface AmendSubmittedClaimInput {
  readonly claimId: string
  readonly actor: ClaimActor
  readonly nowMs: number
  readonly amountMinor?: bigint
  readonly currency?: string
  readonly description?: string
  readonly proofs?: readonly ProofAttachment[]
  readonly note?: string
}

export interface ApproveSaleClaimInput {
  readonly claimId: string
  readonly actor: ClaimActor
  readonly nowMs: number
  readonly note?: string
}

export interface RejectSaleClaimInput {
  readonly claimId: string
  readonly actor: ClaimActor
  readonly nowMs: number
  readonly reason: string
}

export interface RecordClaimPayoutInput {
  readonly claimId: string
  readonly actor: ClaimActor
  readonly nowMs: number
  readonly paidAmountMinor: bigint
  readonly paidCurrency: string
  readonly payoutReference: string
  readonly note?: string
}

export interface ClaimCurrencySummary {
  readonly currency: string
  readonly submittedCount: number
  readonly submittedTotalMinor: bigint
  readonly approvedCount: number
  readonly approvedTotalMinor: bigint
  readonly paidCount: number
  readonly paidTotalMinor: bigint
  readonly rejectedCount: number
  readonly rejectedTotalMinor: bigint
}

export const DEFAULT_ALLOWED_PROOF_MIMES: readonly string[] = Object.freeze([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
])

export const DEFAULT_MAX_PROOF_BYTES = 15 * 1024 * 1024 // 15 MiB

export const DEFAULT_CLAIM_POLICY: ClaimPolicy = Object.freeze({
  allowedProofMimeTypes: DEFAULT_ALLOWED_PROOF_MIMES,
  maxProofBytes: DEFAULT_MAX_PROOF_BYTES,
  maxProofCount: 5,
  approvalRoles: Object.freeze(['manager', 'finance', 'owner'] as const),
  payoutRoles: Object.freeze(['finance', 'owner'] as const),
})
