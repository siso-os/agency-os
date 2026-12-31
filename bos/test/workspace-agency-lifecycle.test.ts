// End-to-end white-label agency lifecycle composition test across all pure workspace units:
// intake, claims, revshare, shop-rules, post-views, targets, room-automations,
// client-drive, the film job of studio, and training.
import { describe, expect, it } from 'vitest'
import {
  ONE_HOUR_MS as INTAKE_HOUR_MS,
  createIntakeLink,
  emptyIntakeState,
  inspectLinkRateLimit,
  listTableRows,
  submitIntake,
} from '../workspace/src/intake/index.ts'
import {
  ClaimError,
  amendSubmittedClaim,
  approveSaleClaim,
  emptyClaimsState,
  getClaim,
  getClaimAudit,
  recordClaimPayout,
  submitSaleClaim,
  type ProofAttachment,
} from '../workspace/src/claims/index.ts'
import {
  RevshareError,
  issueRevshareInvoice,
  type FxQuote,
  type SettledSaleInput,
} from '../workspace/src/revshare/index.ts'
import { Receipt, receiptFloor } from '../workspace/src/shop-rules/index.ts'
import {
  computeClientPeriodRollup,
  emptyPostViewsState,
  ingestPostViewSnapshot,
  listPostSnapshots,
  registerConnectedAccount,
} from '../workspace/src/post-views/index.ts'
import {
  defineMonthlyTarget,
  emptyTargetsState,
  evaluateMonthlyTarget,
  type ContentPostCandidate,
} from '../workspace/src/targets/index.ts'
import {
  RoomAutomationError,
  createRoomAutomation,
  emptyRoomAutomationsState,
  executeRoomAutomation,
  listRoomMessages,
  registerClientRoom,
} from '../workspace/src/room-automations/index.ts'
import {
  ClientDriveError,
  emptyClientDriveState,
  getDriveItem,
  listNewDriveItems,
  markDriveItemSeen,
  uploadDriveItem,
} from '../workspace/src/client-drive/index.ts'
import type { Clip } from '../workspace/src/studio/kinds.ts'
import { EMPTY_STYLE, type EditItem } from '../workspace/src/studio/edit-types.ts'
import { RenderError, askRender, finishRender, takeRender } from '../workspace/src/studio/render-jobs.ts'
import {
  applyTraining,
  emptyTraining,
  trainingView,
  type Lesson,
  type Member,
} from '../workspace/src/training/index.ts'

function expectErrorCode<TError extends Error & { readonly code: string }>(
  fn: () => unknown,
  ErrorCtor: new (...args: never[]) => TError,
  code: TError['code'],
): void {
  let caught: unknown
  try {
    fn()
  } catch (err) {
    caught = err
  }
  expect(caught).toBeInstanceOf(ErrorCtor)
  expect((caught as TError).code).toBe(code)
}

describe('white-label agency lifecycle composition', () => {
  const MARCH_START = Date.UTC(2026, 2, 1, 0, 0, 0, 0)
  const MARCH_END = Date.UTC(2026, 3, 1, 0, 0, 0, 0)
  const DAY_MS = 24 * 60 * 60 * 1_000
  const HOUR_MS = 60 * 60 * 1_000

  const CLIENT_A = 'client-northwind'
  const CLIENT_B = 'client-cobalt'

  const PROOF_HASH = '1'.repeat(64)
  const RAW_CLIP_HASH = 'a'.repeat(64)
  const RENDER_OUT_HASH = 'f'.repeat(64)

  it('composes intake -> claims -> revshare/shop-rules -> post-views/targets -> room-automations -> client-drive/studio film job -> training', () => {
    // -------------------------------------------------------------------------
    // 1. INTAKE: Public onboarding form submission & sliding-window rate limit
    // -------------------------------------------------------------------------
    const intakeToken = ['public', 'onboarding', 'token', 'v1'].join('_')
    let intakeState = createIntakeLink(emptyIntakeState(), {
      id: 'lnk-client-onboarding',
      token: intakeToken,
      tableId: 'tbl_client_leads',
      title: 'Agency Client Onboarding',
      createdAtMs: MARCH_START,
      createdBy: 'owner-alex',
      rateLimit: {
        windowMs: INTAKE_HOUR_MS,
        maxPerSourcePerWindow: 2,
        maxPerLinkPerWindow: 10,
      },
      fields: [
        { key: 'client_slug', label: 'Client ID', kind: 'text', required: true, targetColumn: 'client_id' },
        { key: 'brand_name', label: 'Brand Name', kind: 'text', required: true, targetColumn: 'brand' },
        { key: 'contact_email', label: 'Contact Email', kind: 'email', required: true, targetColumn: 'email' },
        { key: 'monthly_reels', label: 'Monthly Reels', kind: 'integer', required: true, min: 1, max: 100 },
      ],
    })

    const sub1 = submitIntake(intakeState, {
      linkId: 'lnk-client-onboarding',
      token: intakeToken,
      sourceKey: 'ip-203.0.113.10',
      submissionId: 'sub-nw-01',
      nowMs: MARCH_START + 10_000,
      payload: {
        client_slug: CLIENT_A,
        brand_name: 'Northwind Media',
        contact_email: 'ops@northwind.example',
        monthly_reels: 2,
      },
    })
    expect(sub1.ok).toBe(true)
    if (!sub1.ok) throw new Error('expected first intake submission to succeed')
    intakeState = sub1.state
    expect(sub1.rateLimit.remainingForSource).toBe(1)

    const sub2 = submitIntake(intakeState, {
      linkId: 'lnk-client-onboarding',
      token: intakeToken,
      sourceKey: 'ip-203.0.113.10',
      submissionId: 'sub-nw-02',
      nowMs: MARCH_START + 20_000,
      payload: {
        client_slug: CLIENT_A,
        brand_name: 'Northwind Media Labs',
        contact_email: 'studio@northwind.example',
        monthly_reels: 2,
      },
    })
    expect(sub2.ok).toBe(true)
    if (!sub2.ok) throw new Error('expected second intake submission to succeed')
    intakeState = sub2.state
    expect(sub2.rateLimit.remainingForSource).toBe(0)

    // Third submission within the same sliding hour must hit the rate-limit boundary
    const sub3Limited = submitIntake(intakeState, {
      linkId: 'lnk-client-onboarding',
      token: intakeToken,
      sourceKey: 'ip-203.0.113.10',
      submissionId: 'sub-nw-03',
      nowMs: MARCH_START + 30_000,
      payload: {
        client_slug: CLIENT_A,
        brand_name: 'Northwind Overflow',
        contact_email: 'extra@northwind.example',
        monthly_reels: 2,
      },
    })
    expect(sub3Limited.ok).toBe(false)
    if (sub3Limited.ok) throw new Error('expected third intake submission to be rate-limited')
    expect(sub3Limited.code).toBe('RATE_LIMITED')
    expect(sub3Limited.retryAfterMs).toBeGreaterThan(0)
    intakeState = sub3Limited.state

    // After the 1-hour sliding window rolls past the oldest submission, capacity reopens
    const afterWindow = inspectLinkRateLimit(
      intakeState,
      'lnk-client-onboarding',
      'ip-203.0.113.10',
      MARCH_START + 10_000 + INTAKE_HOUR_MS,
    )
    expect(afterWindow.allowed).toBe(true)

    const onboardedRows = listTableRows(intakeState, 'tbl_client_leads')
    expect(onboardedRows).toHaveLength(2)
    const onboardedClientId = String(onboardedRows[0]!.values.client_id)
    const monthlyGoalCount = Number(onboardedRows[0]!.values.monthly_reels)
    expect(onboardedClientId).toBe(CLIENT_A)
    expect(monthlyGoalCount).toBe(2)

    // -------------------------------------------------------------------------
    // 2. CLAIMS: Staff external-sale claim with photo proof -> approve -> payout
    // -------------------------------------------------------------------------
    const staffActor = { id: 'staff-riley', role: 'staff' as const }
    const managerActor = { id: 'mgr-maya', role: 'manager' as const }
    const financeActor = { id: 'fin-devon', role: 'finance' as const }
    const saleProof: ProofAttachment = {
      id: 'prf-001',
      filename: 'receipt-northwind-001.jpg',
      mimeType: 'image/jpeg',
      byteLength: 245_760,
      sha256: PROOF_HASH,
      storageRef: `proofs/${onboardedClientId}/receipt-001.jpg`,
    }

    const saleAtMs = MARCH_START + 3 * DAY_MS
    let claimsState = submitSaleClaim(emptyClaimsState(), {
      id: 'clm-nw-001',
      actor: staffActor,
      externalChannel: 'partner_checkout',
      externalSaleRef: 'EXT-NW-9001',
      saleAtMs,
      amountMinor: 25_000n, // EUR 250.00
      currency: 'EUR',
      description: 'External sponsor package closed for Northwind campaign',
      proofs: [saleProof],
      nowMs: saleAtMs + HOUR_MS,
    })

    // Unapproved payout must fail closed
    expectErrorCode(
      () =>
        recordClaimPayout(claimsState, {
          claimId: 'clm-nw-001',
          actor: financeActor,
          nowMs: saleAtMs + 2 * HOUR_MS,
          paidAmountMinor: 25_000n,
          paidCurrency: 'EUR',
          payoutReference: 'PAY-PREMATURE-001',
        }),
      ClaimError,
      'PAYOUT_REQUIRES_APPROVAL',
    )

    // Self-approval by submitter must fail closed
    expectErrorCode(
      () =>
        approveSaleClaim(claimsState, {
          claimId: 'clm-nw-001',
          actor: { id: 'staff-riley', role: 'manager' },
          nowMs: saleAtMs + 2 * HOUR_MS,
        }),
      ClaimError,
      'SELF_APPROVAL_FORBIDDEN',
    )

    // Manager approves claim; subsequent mutation by staff must fail closed
    claimsState = approveSaleClaim(claimsState, {
      claimId: 'clm-nw-001',
      actor: managerActor,
      nowMs: saleAtMs + 3 * HOUR_MS,
      note: 'Photo receipt verified against partner ledger',
    })
    expectErrorCode(
      () =>
        amendSubmittedClaim(claimsState, {
          claimId: 'clm-nw-001',
          actor: staffActor,
          nowMs: saleAtMs + 4 * HOUR_MS,
          amountMinor: 30_000n,
        }),
      ClaimError,
      'POST_APPROVAL_MUTATION_FORBIDDEN',
    )

    // Finance records payout after approval
    claimsState = recordClaimPayout(claimsState, {
      claimId: 'clm-nw-001',
      actor: financeActor,
      nowMs: saleAtMs + 5 * HOUR_MS,
      paidAmountMinor: 25_000n,
      paidCurrency: 'EUR',
      payoutReference: 'PAY-NW-202603-001',
      note: 'Settled to staff payout batch',
    })
    const paidClaim = getClaim(claimsState, 'clm-nw-001')
    expect(paidClaim?.status).toBe('paid')
    expect(getClaimAudit(claimsState, 'clm-nw-001').map((entry) => entry.action)).toEqual([
      'submitted',
      'approved',
      'paid',
    ])

    // -------------------------------------------------------------------------
    // 3. REVSHARE + SHOP-RULES: Stale FX refused, fresh FX issues exact bigint split
    // -------------------------------------------------------------------------
    const issuedAtMs = MARCH_END + 2 * HOUR_MS
    const maxFxAgeMs = 6 * HOUR_MS
    const periodSales: SettledSaleInput[] = [
      {
        saleId: paidClaim!.externalSaleRef,
        settledAtMs: paidClaim!.saleAtMs,
        status: 'settled',
        currency: paidClaim!.currency,
        netAmountMinor: paidClaim!.amountMinor, // 25_000n EUR
        description: paidClaim!.description,
      },
      {
        saleId: 'DIRECT-NW-9002',
        settledAtMs: MARCH_START + 10 * DAY_MS,
        status: 'settled',
        currency: 'USD',
        netAmountMinor: 100_000n, // USD 1,000.00
        description: 'Direct retainer sale',
      },
    ]

    const staleQuote: FxQuote = {
      quoteId: 'fx-eur-usd-stale',
      baseCurrency: 'EUR',
      quoteCurrency: 'USD',
      rateNumerator: 110n,
      rateDenominator: 100n,
      asOfMs: issuedAtMs - maxFxAgeMs - 1, // 1ms past freshness boundary
      source: 'treasury-feed',
    }
    expectErrorCode(
      () =>
        issueRevshareInvoice({
          invoiceId: 'inv-nw-2026-03',
          partnerId: onboardedClientId,
          period: { startMs: MARCH_START, endMs: MARCH_END },
          issuedAtMs,
          invoiceCurrency: 'USD',
          shareBps: 2_000, // 20.00%
          sales: periodSales,
          fxQuotes: [staleQuote],
          fxPolicy: { maxAgeMs: maxFxAgeMs, roundingMode: 'half_even' },
        }),
      RevshareError,
      'FX_RATE_STALE',
    )

    const freshQuote: FxQuote = {
      ...staleQuote,
      quoteId: 'fx-eur-usd-fresh',
      asOfMs: issuedAtMs - HOUR_MS,
    }
    const invoice = issueRevshareInvoice({
      invoiceId: 'inv-nw-2026-03',
      partnerId: onboardedClientId,
      period: { startMs: MARCH_START, endMs: MARCH_END },
      issuedAtMs,
      invoiceCurrency: 'USD',
      shareBps: 2_000, // 20.00%
      sales: periodSales,
      fxQuotes: [freshQuote],
      fxPolicy: { maxAgeMs: maxFxAgeMs, roundingMode: 'half_even' },
    })
    // 25_000n EUR * 110 / 100 = 27_500n USD; + 100_000n USD = 127_500n USD; 20% = 25_500n USD
    expect(invoice.totalConvertedGrossMinor).toBe(127_500n)
    expect(invoice.totalShareMinor).toBe(25_500n)
    expect(invoice.saleCount).toBe(2)

    // Compose shop-rules pure bigint landed-floor calculation for a bundled promo kit
    const promoKitReceipt = new Receipt({
      lines: [{ lineId: 'kit-1', valueMinor: 30_000n, quantity: 3n }],
      charges: [{ kind: 'freight', basis: 'quantity', amountMinor: 200n }],
    })
    promoKitReceipt.post()
    const kitFloor = receiptFloor(promoKitReceipt, 'kit-1', 'NW-PROMO-KIT', 'USD', 0n)
    expect(kitFloor.landed_minor).toBe(10_067n)
    expect(kitFloor.floor_minor).toBe(10_067n)

    // -------------------------------------------------------------------------
    // 4. POST-VIEWS -> TARGETS -> ROOM-AUTOMATIONS (with cross-client refusal)
    // -------------------------------------------------------------------------
    let viewsState = registerConnectedAccount(emptyPostViewsState(), {
      accountId: 'acct-nw-ig',
      clientId: onboardedClientId,
      platform: 'instagram',
      handle: '@northwind_media',
      connectedAtMs: MARCH_START,
    })
    viewsState = registerConnectedAccount(viewsState, {
      accountId: 'acct-cb-ig',
      clientId: CLIENT_B,
      platform: 'instagram',
      handle: '@cobalt_studio',
      connectedAtMs: MARCH_START,
    })

    const post1PublishedMs = MARCH_START + 5 * DAY_MS
    const post2PublishedMs = MARCH_START + 12 * DAY_MS

    const snap1 = ingestPostViewSnapshot(viewsState, {
      snapshotId: 'snap-nw-1a',
      clientId: onboardedClientId,
      accountId: 'acct-nw-ig',
      platform: 'instagram',
      externalPostId: 'ig-nw-reel-01',
      capturedAtMs: post1PublishedMs + HOUR_MS,
      receivedAtMs: post1PublishedMs + HOUR_MS + 1_000,
      publishedAtMs: post1PublishedMs,
      metrics: { views: 4_200, likes: 310, comments: 28, shares: 44 },
    })
    expect(snap1.outcome).toBe('ingested')
    viewsState = snap1.state

    // Duplicate replay must deduplicate cleanly
    const snap1Dup = ingestPostViewSnapshot(viewsState, {
      snapshotId: 'snap-nw-1a',
      clientId: onboardedClientId,
      accountId: 'acct-nw-ig',
      platform: 'instagram',
      externalPostId: 'ig-nw-reel-01',
      capturedAtMs: post1PublishedMs + HOUR_MS,
      receivedAtMs: post1PublishedMs + HOUR_MS + 2_000,
      publishedAtMs: post1PublishedMs,
      metrics: { views: 4_200, likes: 310, comments: 28, shares: 44 },
    })
    expect(snap1Dup.outcome).toBe('duplicate_noop')
    viewsState = snap1Dup.state

    viewsState = ingestPostViewSnapshot(viewsState, {
      snapshotId: 'snap-nw-1b',
      clientId: onboardedClientId,
      accountId: 'acct-nw-ig',
      platform: 'instagram',
      externalPostId: 'ig-nw-reel-01',
      capturedAtMs: post1PublishedMs + 2 * DAY_MS,
      receivedAtMs: post1PublishedMs + 2 * DAY_MS + 1_000,
      publishedAtMs: post1PublishedMs,
      metrics: { views: 12_500, likes: 920, comments: 75, shares: 130 },
    }).state

    viewsState = ingestPostViewSnapshot(viewsState, {
      snapshotId: 'snap-nw-2a',
      clientId: onboardedClientId,
      accountId: 'acct-nw-ig',
      platform: 'instagram',
      externalPostId: 'ig-nw-reel-02',
      capturedAtMs: post2PublishedMs + HOUR_MS,
      receivedAtMs: post2PublishedMs + HOUR_MS + 1_000,
      publishedAtMs: post2PublishedMs,
      metrics: { views: 8_900, likes: 640, comments: 52, shares: 88 },
    }).state

    const rollup = computeClientPeriodRollup(viewsState, {
      clientId: onboardedClientId,
      startMs: MARCH_START,
      endMs: MARCH_END,
      baselineMode: 'prior_or_zero',
    })
    expect(rollup.postCount).toBe(2)
    expect(rollup.totals.views).toBe(21_400)

    // Convert verified connected-account snapshots into target evaluation candidates,
    // plus an unverified draft and a sibling-client post that must both be excluded.
    const verifiedCandidates: ContentPostCandidate[] = rollup.posts.map((postDelta, idx) => {
      const snaps = listPostSnapshots(viewsState, {
        clientId: postDelta.clientId,
        accountId: postDelta.accountId,
        platform: postDelta.platform,
        externalPostId: postDelta.externalPostId,
      })
      const publishedAtMs = snaps[0]!.publishedAtMs!
      return {
        id: `post-nw-${idx + 1}`,
        clientId: postDelta.clientId,
        channelId: postDelta.accountId,
        platform: postDelta.platform,
        contentKind: 'reel',
        status: 'published',
        verified: true,
        externalPostId: postDelta.externalPostId,
        externalUrl: `https://social.example/reel/${postDelta.externalPostId}`,
        publishedAtMs,
      }
    })
    const candidatesWithNoise: ContentPostCandidate[] = [
      ...verifiedCandidates,
      {
        id: 'post-nw-draft',
        clientId: onboardedClientId,
        channelId: 'acct-nw-ig',
        platform: 'instagram',
        contentKind: 'reel',
        status: 'draft',
        verified: false,
        externalPostId: 'ig-nw-draft-99',
        externalUrl: 'https://social.example/reel/ig-nw-draft-99',
        publishedAtMs: MARCH_START + 14 * DAY_MS,
      },
      {
        id: 'post-cb-01',
        clientId: CLIENT_B,
        channelId: 'acct-cb-ig',
        platform: 'instagram',
        contentKind: 'reel',
        status: 'published',
        verified: true,
        externalPostId: 'ig-cb-reel-01',
        externalUrl: 'https://social.example/reel/ig-cb-reel-01',
        publishedAtMs: MARCH_START + 15 * DAY_MS,
      },
    ]

    const targetsState = defineMonthlyTarget(emptyTargetsState(), {
      id: 'tgt-nw-2026-03',
      clientId: onboardedClientId,
      channelId: 'acct-nw-ig',
      month: '2026-03',
      timeZone: 'UTC',
      targetCount: monthlyGoalCount,
      allowedPlatforms: ['instagram'],
      allowedContentKinds: ['reel'],
      label: 'March Verified Reels Target',
      nowMs: MARCH_START,
      createdBy: 'owner-alex',
    })
    const progress = evaluateMonthlyTarget(
      targetsState,
      'tgt-nw-2026-03',
      candidatesWithNoise,
      MARCH_START + 16 * DAY_MS,
    )
    expect(progress.counted).toBe(2)
    expect(progress.met).toBe(true)
    expect(progress.completionBps).toBe(10_000)
    expect(progress.exclusionCounts.NOT_PUBLISHED_DRAFT).toBe(1)
    expect(progress.exclusionCounts.CLIENT_MISMATCH).toBe(1)

    // Register isolated client rooms and bind automation strictly to CLIENT_A's room
    let roomsState = registerClientRoom(emptyRoomAutomationsState(), {
      id: 'room-nw-ops',
      clientId: onboardedClientId,
      name: 'Northwind Delivery Room',
      nowMs: MARCH_START,
    })
    roomsState = registerClientRoom(roomsState, {
      id: 'room-cb-ops',
      clientId: CLIENT_B,
      name: 'Cobalt Delivery Room',
      nowMs: MARCH_START,
    })

    // Cross-client room binding at rule creation must fail closed
    expectErrorCode(
      () =>
        createRoomAutomation(roomsState, {
          id: 'rule-escape-attempt',
          clientId: onboardedClientId,
          roomId: 'room-cb-ops',
          name: 'Illegal cross-client rule',
          triggerKind: 'target.met',
          nowMs: MARCH_START + HOUR_MS,
          createdBy: 'owner-alex',
        }),
      RoomAutomationError,
      'CROSS_CLIENT_ROOM_FORBIDDEN',
    )

    roomsState = createRoomAutomation(roomsState, {
      id: 'rule-nw-target-met',
      clientId: onboardedClientId,
      roomId: 'room-nw-ops',
      name: 'Notify Northwind when monthly target is met',
      triggerKind: 'target.met',
      nowMs: MARCH_START + HOUR_MS,
      createdBy: 'owner-alex',
    })

    const targetMetEvent = {
      id: 'evt-nw-target-met-2026-03',
      clientId: onboardedClientId,
      kind: 'target.met',
      occurredAtMs: MARCH_START + 16 * DAY_MS,
    }
    const targetMetPayload = {
      body: `Monthly target met: ${progress.counted}/${progress.target} verified reels (${rollup.totals.views} views).`,
      metadata: {
        targetId: progress.targetId,
        counted: progress.counted,
        views: rollup.totals.views,
      },
    }

    // Attempting to redirect execution into sibling client's room must fail closed
    const roomEscape = executeRoomAutomation(roomsState, {
      ruleId: 'rule-nw-target-met',
      targetRoomId: 'room-cb-ops',
      idempotencyKey: 'idem-escape-001',
      event: targetMetEvent,
      payload: targetMetPayload,
      nowMs: MARCH_START + 16 * DAY_MS + 1_000,
    })
    expect(roomEscape.ok).toBe(false)
    if (roomEscape.ok) throw new Error('expected cross-client room escape to fail')
    expect(roomEscape.code).toBe('CROSS_CLIENT_ROOM_FORBIDDEN')
    roomsState = roomEscape.state

    // Cross-client trigger event must also fail closed
    const eventEscape = executeRoomAutomation(roomsState, {
      ruleId: 'rule-nw-target-met',
      idempotencyKey: 'idem-escape-002',
      event: { ...targetMetEvent, id: 'evt-cb-spoof', clientId: CLIENT_B },
      payload: targetMetPayload,
      nowMs: MARCH_START + 16 * DAY_MS + 2_000,
    })
    expect(eventEscape.ok).toBe(false)
    if (eventEscape.ok) throw new Error('expected cross-client event to fail')
    expect(eventEscape.code).toBe('CROSS_CLIENT_EVENT_FORBIDDEN')
    roomsState = eventEscape.state

    // Valid client-scoped execution writes once and replays idempotently
    const autoExec = executeRoomAutomation(roomsState, {
      ruleId: 'rule-nw-target-met',
      targetRoomId: 'room-nw-ops',
      idempotencyKey: 'idem-nw-2026-03-met',
      event: targetMetEvent,
      payload: targetMetPayload,
      nowMs: MARCH_START + 16 * DAY_MS + 5_000,
    })
    expect(autoExec.ok).toBe(true)
    if (!autoExec.ok) throw new Error('expected valid client room automation to succeed')
    expect(autoExec.receipt.written).toBe(true)
    expect(autoExec.receipt.replayed).toBe(false)
    roomsState = autoExec.state

    const autoReplay = executeRoomAutomation(roomsState, {
      ruleId: 'rule-nw-target-met',
      targetRoomId: 'room-nw-ops',
      idempotencyKey: 'idem-nw-2026-03-met',
      event: targetMetEvent,
      payload: targetMetPayload,
      nowMs: MARCH_START + 16 * DAY_MS + 6_000,
    })
    expect(autoReplay.ok).toBe(true)
    if (!autoReplay.ok) throw new Error('expected idempotent replay to succeed')
    expect(autoReplay.receipt.replayed).toBe(true)
    roomsState = autoReplay.state

    expect(listRoomMessages(roomsState, onboardedClientId, 'room-nw-ops')).toHaveLength(1)
    expect(listRoomMessages(roomsState, CLIENT_B, 'room-cb-ops')).toHaveLength(0)

    // -------------------------------------------------------------------------
    // 5. CLIENT-DRIVE -> VIDEO-EDITS -> TRAINING
    // -------------------------------------------------------------------------
    const uploadAtMs = MARCH_START + 17 * DAY_MS
    let driveState = emptyClientDriveState()

    // Traversal attempt must fail closed
    expectErrorCode(
      () =>
        uploadDriveItem(driveState, {
          id: 'drv-bad-path',
          clientId: onboardedClientId,
          path: '../client-cobalt/private.mp4',
          mimeType: 'video/mp4',
          byteLength: 10_000_000,
          sha256: RAW_CLIP_HASH,
          storageRef: 'drive/client-northwind/raw.mp4',
          uploadedBy: 'creator-kai',
          uploadedAtMs: uploadAtMs,
        }),
      ClientDriveError,
      'UNSAFE_PATH',
    )

    const uploaded = uploadDriveItem(driveState, {
      id: 'drv-nw-raw-01',
      clientId: onboardedClientId,
      path: 'campaigns/march/launch-raw.mp4',
      mimeType: 'video/mp4',
      byteLength: 24_000_000,
      sha256: RAW_CLIP_HASH,
      storageRef: `drive/${onboardedClientId}/drv-nw-raw-01.mp4`,
      uploadedBy: 'creator-kai',
      uploadedAtMs: uploadAtMs,
      tags: ['march', 'raw'],
    })
    expect(uploaded.deduplicated).toBe(false)
    driveState = uploaded.state

    // Cross-client drive access fails closed
    expectErrorCode(
      () => getDriveItem(driveState, { clientId: CLIENT_B, itemId: 'drv-nw-raw-01' }),
      ClientDriveError,
      'CROSS_CLIENT_DRIVE_FORBIDDEN',
    )

    // Uploaded raw footage appears in the editor's "new" review inbox
    const newFeedBefore = listNewDriveItems(driveState, {
      clientId: onboardedClientId,
      reviewerId: 'editor-sam',
    })
    expect(newFeedBefore.map((item) => item.id)).toEqual(['drv-nw-raw-01'])

    driveState = markDriveItemSeen(driveState, {
      clientId: onboardedClientId,
      itemId: 'drv-nw-raw-01',
      reviewerId: 'editor-sam',
      seenAtMs: uploadAtMs + 10 * 60 * 1_000,
      note: 'Picked up for March hero cut',
    })
    expect(
      listNewDriveItems(driveState, {
        clientId: onboardedClientId,
        reviewerId: 'editor-sam',
      }),
    ).toEqual([])

    const rawItem = uploaded.item

    // The footage is a take of this client's piece in Studio, under the checksum it had in the drive
    const block = (id: string, kind: EditItem['kind'], start: number, duration: number, params: Record<string, unknown>): EditItem => ({
      id, track: kind === 'clip' ? 'video' : 'text', kind, name: id, start, duration, params, source: 'you', reason: '', enabled: true,
    })
    const piece: Clip = {
      id: 'piece-nw-hero', title: 'Northwind March Launch Reel', kind: 'short', ratio: '9:16', state: 'cutting',
      for: { of: 'row', id: onboardedClientId }, remarks: [], approvals: [], by: 'editor-sam', at: uploadAtMs, made: uploadAtMs,
      shots: [{ id: rawItem.id, order: 1, label: 'Hero', frame: 'wide', kept: true, file: rawItem.id, sha: rawItem.sha256 }],
      versions: [{
        id: 'cut-1', label: '1', n: 1, by: 'editor-sam', at: uploadAtMs, duration: 15,
        edit: {
          file: 'hero.json', version: 1, title: 'Hero', duration: 15, ratio: '9:16', strength: 'more', style: EMPTY_STYLE, cuts: [],
          items: [block('op-trim-1', 'clip', 0, 15, { inPt: 2, mediaId: rawItem.id }), block('op-cap-1', 'caption', 1, 4, { text: 'Spring Launch' })],
        },
      }],
    }
    const cut = piece.versions[0]!, asking = { id: 'job-nw-hero-01', by: 'editor-sam', at: uploadAtMs + HOUR_MS }

    // Another client's piece cannot be cut from this footage
    const cobalt: Clip = { ...piece, id: 'piece-cobalt', for: { of: 'row', id: CLIENT_B }, shots: [{ ...piece.shots[0]!, id: 'cobalt-own-take' }] }
    expectErrorCode(() => askRender(cobalt, cut, asking), RenderError, 'take')

    const asked = askRender(piece, cut, asking)
    const film = { file: 'northwind-hero-final.mp4', type: 'video/mp4', bytes: 18_000_000, sha: RENDER_OUT_HASH, seconds: 15 }
    const finish = { clip: piece.id, worker: 'worker-render-01', at: uploadAtMs + 3 * HOUR_MS, output: film }

    // Cannot jump straight from queued -> finished without somebody making it
    expectErrorCode(() => finishRender(asked, finish), RenderError, 'step')
    const making = takeRender(asked, { clip: piece.id, worker: 'worker-render-01', at: uploadAtMs + 2 * HOUR_MS })
    expectErrorCode(() => finishRender(making, { ...finish, clip: cobalt.id }), RenderError, 'foreign')
    const finishedJob = finishRender(making, finish)
    expect([asked, making, finishedJob].map((job) => job.status)).toEqual(['queued', 'rendering', 'finished'])
    expect(finishedJob.plan.seconds).toBe(15)
    expect(finishedJob.plan.digest).toMatch(/^plan_[0-9a-f]{16}$/)
    expect(finishedJob.output?.sha).toBe(RENDER_OUT_HASH)

    // Staff completes required production SOP training module with versioned acknowledgment
    const roster: Member[] = [
      { id: 'owner-alex', name: 'Alex', access: 'owner', role: 'Owner', team: 'Leadership', email: '' },
      { id: 'mgr-maya', name: 'Maya', access: 'member', role: 'Producer', team: 'Production', email: '' },
      { id: 'editor-sam', name: 'Sam', access: 'member', role: 'Editor', team: 'Production', boss: 'mgr-maya', email: '' },
    ]
    const trainingLesson: Lesson = {
      code: 'EDIT-DELIVERY-01',
      track: 'PROD-SOP',
      version: 1,
      title: 'Client Render Delivery Checklist',
      summary: 'Verify drive intake, timeline safety, and checksum before client handoff.',
      role: 'Editor',
      team: 'Production',
      required: true,
      acknowledgment: true,
      steps: [
        'Confirm raw footage came from the client drive inbox',
        'Verify output render checksum and 9:16 preset match the brief',
      ],
    }

    let trainingState = applyTraining(
      emptyTraining(),
      roster,
      'owner-alex',
      {
        type: 'track',
        track: { code: 'PROD-SOP', title: 'Production SOPs', summary: 'Standard editing and delivery rules.' },
      },
      MARCH_START,
    )
    trainingState = applyTraining(
      trainingState,
      roster,
      'mgr-maya',
      { type: 'publish', lesson: trainingLesson },
      MARCH_START + HOUR_MS,
    )

    // Finishing before checking all steps must fail closed
    trainingState = applyTraining(
      trainingState,
      roster,
      'editor-sam',
      { type: 'step', code: 'EDIT-DELIVERY-01', version: 1, index: 0, checked: true },
      uploadAtMs + 2 * HOUR_MS,
    )
    expect(() =>
      applyTraining(
        trainingState,
        roster,
        'editor-sam',
        { type: 'finish', code: 'EDIT-DELIVERY-01', version: 1, acknowledged: true },
        uploadAtMs + 2 * HOUR_MS + 1_000,
      ),
    ).toThrow('incomplete')

    trainingState = applyTraining(
      trainingState,
      roster,
      'editor-sam',
      { type: 'step', code: 'EDIT-DELIVERY-01', version: 1, index: 1, checked: true },
      uploadAtMs + 2 * HOUR_MS + 2_000,
    )
    trainingState = applyTraining(
      trainingState,
      roster,
      'editor-sam',
      { type: 'finish', code: 'EDIT-DELIVERY-01', version: 1, acknowledged: true },
      uploadAtMs + 2 * HOUR_MS + 3_000,
    )

    const editorView = trainingView(trainingState, roster, 'editor-sam')
    expect(editorView.tracks[0]?.lessons[0]?.state).toBe('complete')
    const managerMatrix = trainingView(trainingState, roster, 'mgr-maya').matrix
    expect(managerMatrix).toHaveLength(1)
    expect(managerMatrix[0]?.id).toBe('editor-sam')
    expect(managerMatrix[0]?.cells[0]?.result?.state).toBe('complete')
  })
})
