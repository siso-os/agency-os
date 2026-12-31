// Comprehensive unit, security, rate-limit, state-machine, stale-FX, and integer-money tests
// for the pure workspace domain units: intake, claims, and revshare.
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_HONEYPOT_FIELD,
  IntakeError,
  ONE_HOUR_MS,
  constantTimeEqual,
  createIntakeLink,
  disableIntakeLink,
  emptyIntakeState,
  enableIntakeLink,
  inspectLinkRateLimit,
  listTableRows,
  revokeIntakeLink,
  submitIntake,
} from '../workspace/src/intake/index.ts'
import {
  ClaimError,
  DEFAULT_MAX_PROOF_BYTES,
  amendSubmittedClaim,
  approveSaleClaim,
  emptyClaimsState,
  getClaim,
  getClaimAudit,
  recordClaimPayout,
  rejectSaleClaim,
  submitSaleClaim,
  summarizeClaimsByCurrency,
  type ProofAttachment,
} from '../workspace/src/claims/index.ts'
import {
  RevshareError,
  divideRoundBigInt,
  issueRevshareInvoice,
  selectSettledPeriodSales,
  type FxQuote,
  type SettledSaleInput,
} from '../workspace/src/revshare/index.ts'

const T0 = 1_700_000_000_000

// ---------------------------------------------------------------------------
// 1. INTAKE (Public tokened form link -> table with strict per-hour rate limit)
// ---------------------------------------------------------------------------
describe('intake unit (tokened public form link with per-hour rate limiting)', () => {
  const VALID_TOKEN = 'test_form_token_00000000'

  function makeBaseIntakeState(overrides?: {
    maxPerSourcePerWindow?: number
    maxPerLinkPerWindow?: number
    maxPayloadBytes?: number
    expiresAtMs?: number
  }) {
    return createIntakeLink(emptyIntakeState(), {
      id: 'partner-leads',
      token: VALID_TOKEN,
      tableId: 'tbl_leads',
      title: 'Partner Intake Form',
      createdAtMs: T0,
      createdBy: 'owner-1',
      maxPayloadBytes: overrides?.maxPayloadBytes ?? 4_096,
      expiresAtMs: overrides?.expiresAtMs,
      rateLimit: {
        windowMs: ONE_HOUR_MS,
        maxPerSourcePerWindow: overrides?.maxPerSourcePerWindow ?? 3,
        maxPerLinkPerWindow: overrides?.maxPerLinkPerWindow ?? 5,
      },
      fields: [
        { key: 'full_name', label: 'Full Name', kind: 'text', required: true, maxLength: 100, targetColumn: 'name' },
        { key: 'email', label: 'Email', kind: 'email', required: true, targetColumn: 'contact_email' },
        { key: 'seats', label: 'Seats', kind: 'integer', required: true, min: 1, max: 500 },
        { key: 'budget_ratio', label: 'Ratio', kind: 'number', min: 0, max: 100 },
        { key: 'subscribed', label: 'Opt-in', kind: 'boolean' },
        { key: 'tier', label: 'Tier', kind: 'select', required: true, options: ['starter', 'growth', 'scale'] },
        { key: 'site', label: 'Website', kind: 'url' },
        { key: 'launch_date', label: 'Launch Date', kind: 'date' },
      ],
    })
  }

  const validPayload = {
    full_name: '  Alex Morgan  ',
    email: '  Alex@NorthStar.Example  ',
    seats: 25,
    budget_ratio: 12.5,
    subscribed: true,
    tier: 'growth',
    site: 'https://northstar.example/demo',
    launch_date: '2026-06-15',
  }

  it('validates all field types, maps target columns, writes an immutable table row, and logs audit', () => {
    const state = makeBaseIntakeState()
    const res = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-ip-01',
      submissionId: 'sub-001',
      nowMs: T0 + 1_000,
      payload: validPayload,
    })

    expect(res.ok).toBe(true)
    if (!res.ok) return

    expect(res.row.tableId).toBe('tbl_leads')
    expect(res.row.linkId).toBe('partner-leads')
    expect(res.row.submittedAtMs).toBe(T0 + 1_000)
    expect(res.row.values).toEqual({
      name: 'Alex Morgan',
      contact_email: 'alex@northstar.example',
      seats: 25,
      budget_ratio: 12.5,
      subscribed: true,
      tier: 'growth',
      site: 'https://northstar.example/demo',
      launch_date: '2026-06-15',
    })
    expect(res.rateLimit.remainingForSource).toBe(2)
    expect(res.rateLimit.remainingForLink).toBe(4)
    expect(listTableRows(res.state, 'tbl_leads')).toHaveLength(1)
    expect(res.state.audit.at(-1)).toMatchObject({
      kind: 'submission_accepted',
      linkId: 'partner-leads',
      submissionId: 'sub-001',
    })
  })

  it('enforces strict per-source per-hour sliding-window rate limits with exact 1ms boundary expiry', () => {
    let state = makeBaseIntakeState({ maxPerSourcePerWindow: 2, maxPerLinkPerWindow: 10 })

    // 1st at T0 + 1_000
    const r1 = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-a',
      submissionId: 'sub-1',
      nowMs: T0 + 1_000,
      payload: validPayload,
    })
    expect(r1.ok).toBe(true)
    state = r1.state

    // 2nd at T0 + 10_000 -> exhausts source budget (2/2)
    const r2 = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-a',
      submissionId: 'sub-2',
      nowMs: T0 + 10_000,
      payload: validPayload,
    })
    expect(r2.ok).toBe(true)
    state = r2.state

    // 3rd at 1 ms before first event expires -> REJECTED with retryAfterMs === 1
    const oneMsBeforeReset = T0 + 1_000 + ONE_HOUR_MS - 1
    const r3 = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-a',
      submissionId: 'sub-3',
      nowMs: oneMsBeforeReset,
      payload: validPayload,
    })
    expect(r3.ok).toBe(false)
    if (!r3.ok) {
      expect(r3.code).toBe('RATE_LIMITED')
      expect(r3.retryAfterMs).toBe(1)
    }
    // Atomic: rejected submission did NOT add a row
    expect(r3.state.rows).toHaveLength(2)

    // Another source is still unaffected while aggregate link cap has room
    const otherSource = submitIntake(r3.state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-b',
      submissionId: 'sub-b1',
      nowMs: oneMsBeforeReset,
      payload: validPayload,
    })
    expect(otherSource.ok).toBe(true)
    state = otherSource.state

    // At exact expiry (T0 + 1_000 + ONE_HOUR_MS), src-a regains 1 slot
    const atReset = T0 + 1_000 + ONE_HOUR_MS
    const r4 = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-a',
      submissionId: 'sub-4',
      nowMs: atReset,
      payload: validPayload,
    })
    expect(r4.ok).toBe(true)
    expect(r4.state.rows).toHaveLength(4)
  })

  it('enforces aggregate per-link hourly cap across multiple distinct sources', () => {
    let state = makeBaseIntakeState({ maxPerSourcePerWindow: 2, maxPerLinkPerWindow: 3 })

    for (let i = 1; i <= 3; i += 1) {
      const res = submitIntake(state, {
        linkId: 'partner-leads',
        token: VALID_TOKEN,
        sourceKey: `src-${i}`,
        submissionId: `sub-${i}`,
        nowMs: T0 + i * 1_000,
        payload: validPayload,
      })
      expect(res.ok).toBe(true)
      state = res.state
    }

    const blocked = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-brand-new',
      submissionId: 'sub-4',
      nowMs: T0 + 4_000,
      payload: validPayload,
    })
    expect(blocked.ok).toBe(false)
    if (!blocked.ok) {
      expect(blocked.code).toBe('RATE_LIMITED')
      expect(blocked.message).toContain('link')
      expect(blocked.retryAfterMs).toBe(ONE_HOUR_MS - 3_000)
    }
    expect(blocked.state.rows).toHaveLength(3)

    // Clock rewind fails closed (events newer than rewound nowMs remain counted)
    const inspectRewound = inspectLinkRateLimit(state, 'partner-leads', 'src-brand-new', T0)
    expect(inspectRewound.allowed).toBe(false)
  })

  it('rejects honeypot traps (both explicit and payload-embedded), burns source quota, and writes zero rows', () => {
    let state = makeBaseIntakeState({ maxPerSourcePerWindow: 2, maxPerLinkPerWindow: 5 })

    const hp1 = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'bot-1',
      submissionId: 'bot-sub-1',
      nowMs: T0 + 1_000,
      payload: { ...validPayload, [DEFAULT_HONEYPOT_FIELD]: 'http://spam.invalid' },
    })
    expect(hp1.ok).toBe(false)
    if (!hp1.ok) expect(hp1.code).toBe('HONEYPOT_TRIGGERED')
    expect(hp1.state.rows).toHaveLength(0)
    state = hp1.state

    const hp2 = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'bot-1',
      submissionId: 'bot-sub-2',
      nowMs: T0 + 2_000,
      payload: validPayload,
      honeypotValue: 'filled-by-bot',
    })
    expect(hp2.ok).toBe(false)
    if (!hp2.ok) expect(hp2.code).toBe('HONEYPOT_TRIGGERED')
    state = hp2.state

    // Bot exhausted its 2/hour budget even though zero rows were created
    const hp3 = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'bot-1',
      submissionId: 'bot-sub-3',
      nowMs: T0 + 3_000,
      payload: validPayload,
    })
    expect(hp3.ok).toBe(false)
    if (!hp3.ok) expect(hp3.code).toBe('RATE_LIMITED')
    expect(hp3.state.rows).toHaveLength(0)
  })

  it('enforces constant-time token checks, disable/enable, permanent revocation, and expiry', () => {
    expect(constantTimeEqual(VALID_TOKEN, VALID_TOKEN)).toBe(true)
    expect(constantTimeEqual(VALID_TOKEN, VALID_TOKEN.slice(0, -1) + 'X')).toBe(false)
    expect(constantTimeEqual(VALID_TOKEN, VALID_TOKEN + 'extra')).toBe(false)

    let state = makeBaseIntakeState({ expiresAtMs: T0 + 60_000 })

    // Invalid token rejected without consuming link rate limit
    const badTok = submitIntake(state, {
      linkId: 'partner-leads',
      token: 'wrong_token_0000000000',
      sourceKey: 'attacker',
      submissionId: 'sub-bad',
      nowMs: T0 + 1_000,
      payload: validPayload,
    })
    expect(badTok.ok).toBe(false)
    if (!badTok.ok) expect(badTok.code).toBe('INVALID_TOKEN')
    expect(badTok.state.rateEvents).toHaveLength(0)

    // Disable -> blocks; re-enable -> works again
    state = disableIntakeLink(state, { linkId: 'partner-leads', actorId: 'owner-1', nowMs: T0 + 2_000, reason: 'Maintenance' })
    const disabledRes = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-1',
      submissionId: 'sub-dis',
      nowMs: T0 + 3_000,
      payload: validPayload,
    })
    expect(disabledRes.ok).toBe(false)
    if (!disabledRes.ok) expect(disabledRes.code).toBe('LINK_DISABLED')

    state = enableIntakeLink(state, { linkId: 'partner-leads', actorId: 'owner-1', nowMs: T0 + 4_000 })
    const beforeExpiry = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-1',
      submissionId: 'sub-ok',
      nowMs: T0 + 59_999,
      payload: validPayload,
    })
    expect(beforeExpiry.ok).toBe(true)

    // At exact expiresAtMs -> expired
    const atExpiry = submitIntake(beforeExpiry.state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-1',
      submissionId: 'sub-exp',
      nowMs: T0 + 60_000,
      payload: validPayload,
    })
    expect(atExpiry.ok).toBe(false)
    if (!atExpiry.ok) expect(atExpiry.code).toBe('LINK_EXPIRED')

    // Revocation is permanent
    const revokedState = revokeIntakeLink(state, {
      linkId: 'partner-leads',
      actorId: 'owner-1',
      nowMs: T0 + 5_000,
      reason: 'Token leaked',
    })
    const revokedSub = submitIntake(revokedState, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-1',
      submissionId: 'sub-rev',
      nowMs: T0 + 6_000,
      payload: validPayload,
    })
    expect(revokedSub.ok).toBe(false)
    if (!revokedSub.ok) expect(revokedSub.code).toBe('LINK_REVOKED')

    expect(() =>
      enableIntakeLink(revokedState, { linkId: 'partner-leads', actorId: 'owner-1', nowMs: T0 + 7_000 }),
    ).toThrow(IntakeError)
  })

  it('rejects oversized UTF-8 payloads, unknown/prototype keys, duplicate submissionId, and invalid fields', () => {
    const state = makeBaseIntakeState({ maxPayloadBytes: 256, maxPerSourcePerWindow: 20, maxPerLinkPerWindow: 20 })

    // Oversized multibyte UTF-8 payload
    const huge = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-1',
      submissionId: 'sub-big',
      nowMs: T0 + 1_000,
      payload: { ...validPayload, full_name: '€'.repeat(90) },
    })
    expect(huge.ok).toBe(false)
    if (!huge.ok) expect(huge.code).toBe('PAYLOAD_TOO_LARGE')

    // Unknown field
    const unknown = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-2',
      submissionId: 'sub-unk',
      nowMs: T0 + 1_000,
      payload: { ...validPayload, admin_override: true },
    })
    expect(unknown.ok).toBe(false)
    if (!unknown.ok) expect(unknown.code).toBe('UNKNOWN_FIELD')

    // Prototype pollution key
    const protoPayload = JSON.parse('{"full_name":"A","email":"a@example.com","seats":1,"tier":"starter","constructor":"bad"}') as Record<string, unknown>
    const proto = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-3',
      submissionId: 'sub-proto',
      nowMs: T0 + 1_000,
      payload: protoPayload,
    })
    expect(proto.ok).toBe(false)
    if (!proto.ok) expect(proto.code).toBe('UNKNOWN_FIELD')

    // Invalid URL scheme (javascript:)
    const xssUrl = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-4',
      submissionId: 'sub-url',
      nowMs: T0 + 1_000,
      payload: { ...validPayload, site: 'javascript:alert(1)' },
    })
    expect(xssUrl.ok).toBe(false)
    if (!xssUrl.ok) {
      expect(xssUrl.code).toBe('INVALID_FIELD')
      expect(xssUrl.field).toBe('site')
    }

    // Impossible calendar date (Feb 30)
    const badDate = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-5',
      submissionId: 'sub-date',
      nowMs: T0 + 1_000,
      payload: { ...validPayload, launch_date: '2026-02-30' },
    })
    expect(badDate.ok).toBe(false)
    if (!badDate.ok) expect(badDate.code).toBe('INVALID_FIELD')

    // Float in integer field
    const floatSeat = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-6',
      submissionId: 'sub-float',
      nowMs: T0 + 1_000,
      payload: { ...validPayload, seats: 2.5 },
    })
    expect(floatSeat.ok).toBe(false)
    if (!floatSeat.ok) expect(floatSeat.code).toBe('INVALID_FIELD')

    // Duplicate submissionId replay rejected cleanly
    const accepted = submitIntake(state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-7',
      submissionId: 'sub-once',
      nowMs: T0 + 1_000,
      payload: validPayload,
    })
    expect(accepted.ok).toBe(true)
    const replay = submitIntake(accepted.state, {
      linkId: 'partner-leads',
      token: VALID_TOKEN,
      sourceKey: 'src-7',
      submissionId: 'sub-once',
      nowMs: T0 + 2_000,
      payload: validPayload,
    })
    expect(replay.ok).toBe(false)
    if (!replay.ok) expect(replay.code).toBe('DUPLICATE_SUBMISSION_ID')
    expect(replay.state.rows).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// 2. CLAIMS (External sale report with picture proof -> payable only after approval)
// ---------------------------------------------------------------------------
describe('claims unit (staff external-sale claims with proof, approval, and payout gates)', () => {
  const STAFF = { id: 'staff-alice', role: 'staff' } as const
  const MANAGER = { id: 'mgr-bob', role: 'manager' } as const
  const FINANCE = { id: 'fin-carol', role: 'finance' } as const
  const OWNER = { id: 'owner-dave', role: 'owner' } as const

  const VALID_PROOF: ProofAttachment = {
    id: 'proof-01',
    filename: 'transfer-receipt.png',
    mimeType: 'image/png',
    byteLength: 512_000,
    sha256: '0123456789abcdef'.repeat(4),
    storageRef: 'claims/2026/12/proof-01.png',
  }

  function submitOne(state = emptyClaimsState(), id = 'clm-1', ref = 'EXT-1001') {
    return submitSaleClaim(state, {
      id,
      actor: STAFF,
      externalChannel: 'partner-marketplace',
      externalSaleRef: ref,
      saleAtMs: T0,
      amountMinor: 125_000n,
      currency: 'USD',
      description: 'Annual consulting bundle sold externally',
      proofs: [VALID_PROOF],
      nowMs: T0 + 10_000,
    })
  }

  it('runs full submitted -> approved -> paid lifecycle with append-only audit and integer summaries', () => {
    let state = submitOne()
    state = amendSubmittedClaim(state, {
      claimId: 'clm-1',
      actor: STAFF,
      nowMs: T0 + 15_000,
      amountMinor: 130_000n,
      note: 'Corrected invoice total after fee check',
    })
    state = approveSaleClaim(state, {
      claimId: 'clm-1',
      actor: MANAGER,
      nowMs: T0 + 20_000,
      note: 'Verified bank transfer screenshot',
    })
    state = recordClaimPayout(state, {
      claimId: 'clm-1',
      actor: FINANCE,
      nowMs: T0 + 30_000,
      paidAmountMinor: 130_000n,
      paidCurrency: 'USD',
      payoutReference: 'ACH-2026-9901',
    })

    const claim = getClaim(state, 'clm-1')
    expect(claim).toMatchObject({
      id: 'clm-1',
      staffId: 'staff-alice',
      amountMinor: 130_000n,
      currency: 'USD',
      status: 'paid',
      approvedBy: 'mgr-bob',
      paidBy: 'fin-carol',
      payoutReference: 'ACH-2026-9901',
    })

    const audit = getClaimAudit(state, 'clm-1')
    expect(audit.map((a) => [a.seq, a.action, a.fromStatus, a.toStatus, a.actorId])).toEqual([
      [1, 'submitted', null, 'submitted', 'staff-alice'],
      [2, 'amended', 'submitted', 'submitted', 'staff-alice'],
      [3, 'approved', 'submitted', 'approved', 'mgr-bob'],
      [4, 'paid', 'approved', 'paid', 'fin-carol'],
    ])

    expect(summarizeClaimsByCurrency(state)).toEqual([
      {
        currency: 'USD',
        submittedCount: 0,
        submittedTotalMinor: 0n,
        approvedCount: 0,
        approvedTotalMinor: 0n,
        paidCount: 1,
        paidTotalMinor: 130_000n,
        rejectedCount: 0,
        rejectedTotalMinor: 0n,
      },
    ])
  })

  it('refuses payout before explicit approval (both submitted and rejected claims)', () => {
    const submitted = submitOne()
    expect(() =>
      recordClaimPayout(submitted, {
        claimId: 'clm-1',
        actor: FINANCE,
        nowMs: T0 + 20_000,
        paidAmountMinor: 125_000n,
        paidCurrency: 'USD',
        payoutReference: 'ACH-EARLY',
      }),
    ).toThrowError(expect.objectContaining({ code: 'PAYOUT_REQUIRES_APPROVAL' }))

    const rejected = rejectSaleClaim(submitted, {
      claimId: 'clm-1',
      actor: MANAGER,
      nowMs: T0 + 20_000,
      reason: 'Screenshot blurred and unreadable',
    })
    expect(() =>
      recordClaimPayout(rejected, {
        claimId: 'clm-1',
        actor: OWNER,
        nowMs: T0 + 25_000,
        paidAmountMinor: 125_000n,
        paidCurrency: 'USD',
        payoutReference: 'ACH-REJECTED',
      }),
    ).toThrowError(expect.objectContaining({ code: 'PAYOUT_REQUIRES_APPROVAL' }))

    // After rejection, a fresh corrected claim for the same externalSaleRef IS allowed
    const resubmitted = submitOne(rejected, 'clm-2', 'EXT-1001')
    expect(getClaim(resubmitted, 'clm-2')?.status).toBe('submitted')
  })

  it('refuses self-approval, self-payout, and unauthorized actor roles', () => {
    // Manager submits their own claim -> cannot self-approve
    const mgrClaim = submitSaleClaim(emptyClaimsState(), {
      id: 'clm-mgr',
      actor: MANAGER,
      externalChannel: 'direct',
      externalSaleRef: 'EXT-M1',
      saleAtMs: T0,
      amountMinor: 50_000n,
      currency: 'EUR',
      description: 'Direct deal closed by manager',
      proofs: [VALID_PROOF],
      nowMs: T0 + 1_000,
    })

    expect(() =>
      approveSaleClaim(mgrClaim, { claimId: 'clm-mgr', actor: MANAGER, nowMs: T0 + 2_000 }),
    ).toThrowError(expect.objectContaining({ code: 'SELF_APPROVAL_FORBIDDEN' }))

    // Owner submits their own claim -> cannot self-approve OR self-pay
    const ownerClaim = submitSaleClaim(emptyClaimsState(), {
      id: 'clm-own',
      actor: OWNER,
      externalChannel: 'direct',
      externalSaleRef: 'EXT-O1',
      saleAtMs: T0,
      amountMinor: 50_000n,
      currency: 'EUR',
      description: 'Direct deal closed by owner',
      proofs: [VALID_PROOF],
      nowMs: T0 + 1_000,
    })
    const ownerApprovedByMgr = approveSaleClaim(ownerClaim, {
      claimId: 'clm-own',
      actor: MANAGER,
      nowMs: T0 + 2_000,
    })
    expect(() =>
      recordClaimPayout(ownerApprovedByMgr, {
        claimId: 'clm-own',
        actor: OWNER,
        nowMs: T0 + 3_000,
        paidAmountMinor: 50_000n,
        paidCurrency: 'EUR',
        payoutReference: 'SELF-PAY-1',
      }),
    ).toThrowError(expect.objectContaining({ code: 'SELF_PAYOUT_FORBIDDEN' }))

    // Staff cannot approve another staff member's claim; manager cannot pay under default policy
    const submitted = submitOne()
    expect(() =>
      approveSaleClaim(submitted, {
        claimId: 'clm-1',
        actor: { id: 'staff-other', role: 'staff' },
        nowMs: T0 + 20_000,
      }),
    ).toThrowError(expect.objectContaining({ code: 'UNAUTHORIZED_ACTOR' }))

    const approved = approveSaleClaim(submitted, { claimId: 'clm-1', actor: MANAGER, nowMs: T0 + 20_000 })
    expect(() =>
      recordClaimPayout(approved, {
        claimId: 'clm-1',
        actor: MANAGER,
        nowMs: T0 + 25_000,
        paidAmountMinor: 125_000n,
        paidCurrency: 'USD',
        payoutReference: 'MGR-PAY',
      }),
    ).toThrowError(expect.objectContaining({ code: 'UNAUTHORIZED_ACTOR' }))
  })

  it('refuses duplicate payout, duplicate payoutReference, mismatched payout, and post-approval mutation', () => {
    let state = submitOne()
    state = submitOne(state, 'clm-2', 'EXT-1002')
    state = approveSaleClaim(state, { claimId: 'clm-1', actor: MANAGER, nowMs: T0 + 20_000 })
    state = approveSaleClaim(state, { claimId: 'clm-2', actor: MANAGER, nowMs: T0 + 21_000 })

    // Post-approval mutation refused
    expect(() =>
      amendSubmittedClaim(state, {
        claimId: 'clm-1',
        actor: STAFF,
        nowMs: T0 + 22_000,
        amountMinor: 999_999n,
      }),
    ).toThrowError(expect.objectContaining({ code: 'POST_APPROVAL_MUTATION_FORBIDDEN' }))

    // Mismatched amount or currency refused
    expect(() =>
      recordClaimPayout(state, {
        claimId: 'clm-1',
        actor: FINANCE,
        nowMs: T0 + 25_000,
        paidAmountMinor: 125_001n,
        paidCurrency: 'USD',
        payoutReference: 'WIRE-1',
      }),
    ).toThrowError(expect.objectContaining({ code: 'PAYOUT_MISMATCH' }))

    expect(() =>
      recordClaimPayout(state, {
        claimId: 'clm-1',
        actor: FINANCE,
        nowMs: T0 + 25_000,
        paidAmountMinor: 125_000n,
        paidCurrency: 'EUR',
        payoutReference: 'WIRE-1',
      }),
    ).toThrowError(expect.objectContaining({ code: 'PAYOUT_MISMATCH' }))

    // Pay clm-1 once
    state = recordClaimPayout(state, {
      claimId: 'clm-1',
      actor: FINANCE,
      nowMs: T0 + 30_000,
      paidAmountMinor: 125_000n,
      paidCurrency: 'USD',
      payoutReference: 'WIRE-UNIQUE-01',
    })

    // Duplicate payout on clm-1 refused
    expect(() =>
      recordClaimPayout(state, {
        claimId: 'clm-1',
        actor: FINANCE,
        nowMs: T0 + 35_000,
        paidAmountMinor: 125_000n,
        paidCurrency: 'USD',
        payoutReference: 'WIRE-UNIQUE-02',
      }),
    ).toThrowError(expect.objectContaining({ code: 'ALREADY_PAID' }))

    // Reusing WIRE-UNIQUE-01 on clm-2 refused
    expect(() =>
      recordClaimPayout(state, {
        claimId: 'clm-2',
        actor: FINANCE,
        nowMs: T0 + 35_000,
        paidAmountMinor: 125_000n,
        paidCurrency: 'USD',
        payoutReference: 'WIRE-UNIQUE-01',
      }),
    ).toThrowError(expect.objectContaining({ code: 'DUPLICATE_PAYOUT_REFERENCE' }))

    // Post-paid mutation refused
    expect(() =>
      amendSubmittedClaim(state, {
        claimId: 'clm-1',
        actor: STAFF,
        nowMs: T0 + 40_000,
        description: 'Tampered after payout',
      }),
    ).toThrowError(expect.objectContaining({ code: 'POST_APPROVAL_MUTATION_FORBIDDEN' }))
  })

  it('enforces proof metadata allowlists, byte limits, traversal guards, duplicate external sale blocks, and integer money', () => {
    const base = {
      id: 'clm-v',
      actor: STAFF,
      externalChannel: 'direct',
      externalSaleRef: 'EXT-V1',
      saleAtMs: T0,
      amountMinor: 10_000n,
      currency: 'USD',
      description: 'Proof check test',
      nowMs: T0 + 5_000,
    }

    // Empty proofs
    expect(() => submitSaleClaim(emptyClaimsState(), { ...base, proofs: [] })).toThrowError(
      expect.objectContaining({ code: 'PROOF_REQUIRED' }),
    )

    // Non-image / SVG MIME rejected
    for (const mimeType of ['application/pdf', 'image/svg+xml', 'text/html']) {
      expect(() =>
        submitSaleClaim(emptyClaimsState(), {
          ...base,
          proofs: [{ ...VALID_PROOF, mimeType }],
        }),
      ).toThrowError(expect.objectContaining({ code: 'INVALID_PROOF_MIME' }))
    }

    // Byte limit exact boundary: DEFAULT_MAX_PROOF_BYTES passes, +1 fails
    expect(() =>
      submitSaleClaim(emptyClaimsState(), {
        ...base,
        proofs: [{ ...VALID_PROOF, byteLength: DEFAULT_MAX_PROOF_BYTES + 1 }],
      }),
    ).toThrowError(expect.objectContaining({ code: 'PROOF_TOO_LARGE' }))

    const atLimit = submitSaleClaim(emptyClaimsState(), {
      ...base,
      proofs: [{ ...VALID_PROOF, byteLength: DEFAULT_MAX_PROOF_BYTES }],
    })
    expect(getClaim(atLimit, 'clm-v')?.proofs[0]?.byteLength).toBe(DEFAULT_MAX_PROOF_BYTES)

    // Duplicate external sale reference blocked while active
    expect(() =>
      submitSaleClaim(atLimit, {
        ...base,
        id: 'clm-dup-sale',
        proofs: [VALID_PROOF],
      }),
    ).toThrowError(expect.objectContaining({ code: 'DUPLICATE_EXTERNAL_SALE' }))

    // Bad sha256 and path-traversal storageRef rejected
    expect(() =>
      submitSaleClaim(emptyClaimsState(), {
        ...base,
        proofs: [{ ...VALID_PROOF, sha256: 'not-a-sha256' }],
      }),
    ).toThrowError(expect.objectContaining({ code: 'INVALID_PROOF_METADATA' }))

    expect(() =>
      submitSaleClaim(emptyClaimsState(), {
        ...base,
        proofs: [{ ...VALID_PROOF, storageRef: 'claims/../../etc/passwd' }],
      }),
    ).toThrowError(expect.objectContaining({ code: 'INVALID_PROOF_METADATA' }))

    // Non-positive or float money rejected
    expect(() =>
      submitSaleClaim(emptyClaimsState(), {
        ...base,
        amountMinor: 0n,
        proofs: [VALID_PROOF],
      }),
    ).toThrowError(expect.objectContaining({ code: 'INVALID_MONEY' }))

    expect(() =>
      submitSaleClaim(emptyClaimsState(), {
        ...base,
        amountMinor: 12.34 as unknown as bigint,
        proofs: [VALID_PROOF],
      }),
    ).toThrow(ClaimError)
  })
})

// ---------------------------------------------------------------------------
// 3. REVSHARE (Period revenue-share invoice with fail-closed stale-FX refusal)
// ---------------------------------------------------------------------------
describe('revshare unit (period revenue-share invoice calculator with stale-FX policy)', () => {
  const PERIOD = { startMs: T0, endMs: T0 + 30 * 86_400_000 }
  const ISSUED_AT = PERIOD.endMs + 3_600_000
  const MAX_AGE_MS = 3_600_000 // 1 hour

  const eurUsdQuote = (overrides?: Partial<FxQuote>): FxQuote => ({
    quoteId: 'fx-eur-usd-01',
    baseCurrency: 'EUR',
    quoteCurrency: 'USD',
    rateNumerator: 10_850n, // 1.0850 USD per EUR (cents -> cents)
    rateDenominator: 10_000n,
    asOfMs: ISSUED_AT - 1_000,
    source: 'ecb-feed',
    ...overrides,
  })

  const gbpUsdQuote = (overrides?: Partial<FxQuote>): FxQuote => ({
    quoteId: 'fx-gbp-usd-01',
    baseCurrency: 'GBP',
    quoteCurrency: 'USD',
    rateNumerator: 12_700n, // 1.2700 USD per GBP
    rateDenominator: 10_000n,
    asOfMs: ISSUED_AT - 2_000,
    source: 'boe-feed',
    ...overrides,
  })

  it('issues a reconciled multi-currency period invoice with exact integer math and full line breakdown', () => {
    const sales: SettledSaleInput[] = [
      { saleId: 's-eur-1', settledAtMs: PERIOD.startMs, status: 'settled', currency: 'EUR', netAmountMinor: 100_000n },
      { saleId: 's-gbp-1', settledAtMs: PERIOD.startMs + 10_000, status: 'settled', currency: 'GBP', netAmountMinor: 50_000n },
      { saleId: 's-usd-1', settledAtMs: PERIOD.endMs - 1, status: 'settled', currency: 'USD', netAmountMinor: 80_000n },
    ]

    const inv = issueRevshareInvoice({
      invoiceId: 'inv-2026-12',
      partnerId: 'partner-north',
      period: PERIOD,
      issuedAtMs: ISSUED_AT,
      invoiceCurrency: 'USD',
      shareBps: 2_500, // 25.00%
      sales,
      fxQuotes: [eurUsdQuote(), gbpUsdQuote()],
      fxPolicy: { maxAgeMs: MAX_AGE_MS, roundingMode: 'half_even' },
    })

    // EUR: 100_000 * 1.085 = 108_500
    // GBP:  50_000 * 1.270 =  63_500
    // USD:  80_000 * 1.000 =  80_000
    // Total converted gross = 252_000 -> 25% share = 63_000
    expect(inv.totalConvertedGrossMinor).toBe(252_000n)
    expect(inv.totalShareMinor).toBe(63_000n)
    expect(inv.saleCount).toBe(3)
    expect(inv.lines.map((l) => [l.saleId, l.convertedGrossMinor, l.shareAmountMinor, l.fx.kind])).toEqual([
      ['s-eur-1', 108_500n, 27_125n, 'quoted'],
      ['s-gbp-1', 63_500n, 15_875n, 'quoted'],
      ['s-usd-1', 80_000n, 20_000n, 'identity'],
    ])
    expect(inv.byCurrency.map((c) => c.sourceCurrency)).toEqual(['EUR', 'GBP', 'USD'])
  })

  it('refuses invoice issuance when FX quote is 1 ms past maxAgeMs, and allows exact maxAgeMs', () => {
    const sale: SettledSaleInput = {
      saleId: 's-1',
      settledAtMs: PERIOD.startMs + 5_000,
      status: 'settled',
      currency: 'EUR',
      netAmountMinor: 100_000n,
    }

    // Exact boundary: age === maxAgeMs -> ALLOWED
    const atBoundary = issueRevshareInvoice({
      invoiceId: 'inv-boundary-ok',
      partnerId: 'partner-north',
      period: PERIOD,
      issuedAtMs: ISSUED_AT,
      invoiceCurrency: 'USD',
      shareBps: 2_000,
      sales: [sale],
      fxQuotes: [eurUsdQuote({ asOfMs: ISSUED_AT - MAX_AGE_MS })],
      fxPolicy: { maxAgeMs: MAX_AGE_MS },
    })
    expect(atBoundary.lines[0]?.fx).toMatchObject({ kind: 'quoted', ageMs: MAX_AGE_MS })

    // 1 ms past maxAgeMs -> REFUSED (FX_RATE_STALE)
    expect(() =>
      issueRevshareInvoice({
        invoiceId: 'inv-stale-1ms',
        partnerId: 'partner-north',
        period: PERIOD,
        issuedAtMs: ISSUED_AT,
        invoiceCurrency: 'USD',
        shareBps: 2_000,
        sales: [sale],
        fxQuotes: [eurUsdQuote({ asOfMs: ISSUED_AT - MAX_AGE_MS - 1 })],
        fxPolicy: { maxAgeMs: MAX_AGE_MS },
      }),
    ).toThrowError(expect.objectContaining({ code: 'FX_RATE_STALE' }))

    // If both an old stale quote and a fresh quote exist for the same pair, freshest wins
    const freshWins = issueRevshareInvoice({
      invoiceId: 'inv-freshest',
      partnerId: 'partner-north',
      period: PERIOD,
      issuedAtMs: ISSUED_AT,
      invoiceCurrency: 'USD',
      shareBps: 2_000,
      sales: [sale],
      fxQuotes: [
        eurUsdQuote({ quoteId: 'fx-old', asOfMs: ISSUED_AT - MAX_AGE_MS - 50_000, rateNumerator: 9_000n }),
        eurUsdQuote({ quoteId: 'fx-fresh', asOfMs: ISSUED_AT - 500, rateNumerator: 11_000n }),
      ],
      fxPolicy: { maxAgeMs: MAX_AGE_MS },
    })
    expect(freshWins.totalConvertedGrossMinor).toBe(110_000n)
    expect(freshWins.lines[0]?.fx).toMatchObject({ kind: 'quoted', quoteId: 'fx-fresh', ageMs: 500 })
  })

  it('fails closed on missing, currency-mismatched, non-positive, future-dated, or ambiguous FX quotes', () => {
    const sale: SettledSaleInput = {
      saleId: 's-eur',
      settledAtMs: PERIOD.startMs + 5_000,
      status: 'settled',
      currency: 'EUR',
      netAmountMinor: 50_000n,
    }
    const baseInput = {
      invoiceId: 'inv-fail',
      partnerId: 'partner-north',
      period: PERIOD,
      issuedAtMs: ISSUED_AT,
      invoiceCurrency: 'USD',
      shareBps: 2_000,
      sales: [sale],
      fxPolicy: { maxAgeMs: MAX_AGE_MS },
    }

    // Missing quote
    expect(() => issueRevshareInvoice({ ...baseInput, fxQuotes: [] })).toThrowError(
      expect.objectContaining({ code: 'FX_RATE_MISSING' }),
    )

    // Currency-mismatched quote (inverted USD/EUR instead of EUR/USD)
    expect(() =>
      issueRevshareInvoice({
        ...baseInput,
        fxQuotes: [eurUsdQuote({ baseCurrency: 'USD', quoteCurrency: 'EUR' })],
      }),
    ).toThrowError(expect.objectContaining({ code: 'FX_CURRENCY_MISMATCH' }))

    // Non-positive numerator or denominator
    expect(() =>
      issueRevshareInvoice({
        ...baseInput,
        fxQuotes: [eurUsdQuote({ rateNumerator: 0n })],
      }),
    ).toThrowError(expect.objectContaining({ code: 'FX_RATE_NON_POSITIVE' }))

    expect(() =>
      issueRevshareInvoice({
        ...baseInput,
        fxQuotes: [eurUsdQuote({ rateDenominator: -10_000n })],
      }),
    ).toThrowError(expect.objectContaining({ code: 'FX_RATE_NON_POSITIVE' }))

    // Future-dated quote
    expect(() =>
      issueRevshareInvoice({
        ...baseInput,
        fxQuotes: [eurUsdQuote({ asOfMs: ISSUED_AT + 1 })],
      }),
    ).toThrowError(expect.objectContaining({ code: 'FX_QUOTE_IN_FUTURE' }))

    // Ambiguous conflicting quotes at exact same latest asOfMs
    expect(() =>
      issueRevshareInvoice({
        ...baseInput,
        fxQuotes: [
          eurUsdQuote({ quoteId: 'fx-a', asOfMs: ISSUED_AT - 100, rateNumerator: 10_800n }),
          eurUsdQuote({ quoteId: 'fx-b', asOfMs: ISSUED_AT - 100, rateNumerator: 10_900n }),
        ],
      }),
    ).toThrowError(expect.objectContaining({ code: 'FX_QUOTE_AMBIGUOUS' }))
  })

  it('guarantees zero floating-point drift, deterministic rounding modes, large-bigint safety, and exact line reconciliation', () => {
    // Verify rounding tie behavior explicitly
    expect(divideRoundBigInt(5n, 2n, 'half_even')).toBe(2n)
    expect(divideRoundBigInt(7n, 2n, 'half_even')).toBe(4n)
    expect(divideRoundBigInt(5n, 2n, 'half_up')).toBe(3n)
    expect(divideRoundBigInt(7n, 2n, 'floor')).toBe(3n)

    // 3 equal lines of 100 minor units at 33.33% (3333 bps): aggregate = 100, allocated [34, 33, 33]
    const threeSales: SettledSaleInput[] = [
      { saleId: 's-1', settledAtMs: PERIOD.startMs + 1, status: 'settled', currency: 'USD', netAmountMinor: 100n },
      { saleId: 's-2', settledAtMs: PERIOD.startMs + 2, status: 'settled', currency: 'USD', netAmountMinor: 100n },
      { saleId: 's-3', settledAtMs: PERIOD.startMs + 3, status: 'settled', currency: 'USD', netAmountMinor: 100n },
    ]
    const threeInv = issueRevshareInvoice({
      invoiceId: 'inv-reconcile',
      partnerId: 'partner-north',
      period: PERIOD,
      issuedAtMs: ISSUED_AT,
      invoiceCurrency: 'USD',
      shareBps: 3_333,
      sales: threeSales,
      fxQuotes: [],
      fxPolicy: { maxAgeMs: MAX_AGE_MS, roundingMode: 'half_even' },
    })
    expect(threeInv.totalShareMinor).toBe(100n)
    expect(threeInv.lines.map((l) => l.shareAmountMinor)).toEqual([34n, 33n, 33n])
    const lineSum = threeInv.lines.reduce((acc, l) => acc + l.shareAmountMinor, 0n)
    expect(lineSum).toBe(threeInv.totalShareMinor)

    // Large bigint above Number.MAX_SAFE_INTEGER (9_007_199_254_740_991) without precision loss
    const hugeAmount = 10_000_000_000_000_003n // > MAX_SAFE_INTEGER
    const hugeInv = issueRevshareInvoice({
      invoiceId: 'inv-huge-bigint',
      partnerId: 'partner-north',
      period: PERIOD,
      issuedAtMs: ISSUED_AT,
      invoiceCurrency: 'JPY',
      shareBps: 10_000,
      sales: [
        { saleId: 's-big', settledAtMs: PERIOD.startMs + 1, status: 'settled', currency: 'JPY', netAmountMinor: hugeAmount },
      ],
      fxQuotes: [],
      fxPolicy: { maxAgeMs: MAX_AGE_MS },
    })
    expect(hugeInv.totalShareMinor).toBe(hugeAmount)

    // 0 bps boundary -> all zero shares
    const zeroBps = issueRevshareInvoice({
      invoiceId: 'inv-zero-bps',
      partnerId: 'partner-north',
      period: PERIOD,
      issuedAtMs: ISSUED_AT,
      invoiceCurrency: 'USD',
      shareBps: 0,
      sales: threeSales,
      fxQuotes: [],
      fxPolicy: { maxAgeMs: MAX_AGE_MS },
    })
    expect(zeroBps.totalShareMinor).toBe(0n)
    expect(zeroBps.lines.every((l) => l.shareAmountMinor === 0n)).toBe(true)
  })

  it('rejects invalid shareBps, unsettled sales, out-of-period timestamps, and duplicate saleIds', () => {
    const validSale: SettledSaleInput = {
      saleId: 's-ok',
      settledAtMs: PERIOD.startMs + 10,
      status: 'settled',
      currency: 'USD',
      netAmountMinor: 10_000n,
    }
    const base = {
      invoiceId: 'inv-guard',
      partnerId: 'partner-north',
      period: PERIOD,
      issuedAtMs: ISSUED_AT,
      invoiceCurrency: 'USD',
      shareBps: 1_500,
      fxQuotes: [],
      fxPolicy: { maxAgeMs: MAX_AGE_MS },
    }

    // shareBps out of 0..10000 or non-integer
    for (const badBps of [-1, 10_001, 12.5]) {
      expect(() =>
        issueRevshareInvoice({ ...base, shareBps: badBps, sales: [validSale] }),
      ).toThrowError(expect.objectContaining({ code: 'INVALID_SHARE_BPS' }))
    }

    // Unsettled sale rejected
    expect(() =>
      issueRevshareInvoice({
        ...base,
        sales: [{ ...validSale, status: 'pending' }],
      }),
    ).toThrowError(expect.objectContaining({ code: 'UNSETTLED_SALE' }))

    // Exclusive endMs boundary rejected
    expect(() =>
      issueRevshareInvoice({
        ...base,
        sales: [{ ...validSale, settledAtMs: PERIOD.endMs }],
      }),
    ).toThrowError(expect.objectContaining({ code: 'SALE_OUTSIDE_PERIOD' }))

    // Duplicate saleId rejected
    expect(() =>
      issueRevshareInvoice({
        ...base,
        sales: [validSale, validSale],
      }),
    ).toThrowError(expect.objectContaining({ code: 'DUPLICATE_SALE_ID' }))

    // Negative minor amount rejected
    expect(() =>
      issueRevshareInvoice({
        ...base,
        sales: [{ ...validSale, netAmountMinor: -1n }],
      }),
    ).toThrow(RevshareError)

    // selectSettledPeriodSales helper filters cleanly
    const mixed: SettledSaleInput[] = [
      validSale,
      { ...validSale, saleId: 's-pend', status: 'pending' },
      { ...validSale, saleId: 's-end', settledAtMs: PERIOD.endMs },
    ]
    expect(selectSettledPeriodSales(mixed, PERIOD).map((s) => s.saleId)).toEqual(['s-ok'])
  })
})
