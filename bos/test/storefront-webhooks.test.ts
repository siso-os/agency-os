// Comprehensive unit and planted-fault tests for the pure storefront-webhooks workspace unit
// (constant-time HMAC-SHA256 verification, replay-window timestamp guard, inbound eventId
// idempotency & conflict refusal, and outbound coalesced retry/dead-letter queue).

import { describe, expect, it } from 'vitest'
import {
  StorefrontWebhookError,
  computeOutboundBackoffMs,
  emptyWebhookSyncState,
  enqueueOutboundEvent,
  listDeadLetterOutboundEvents,
  markOutboundDelivered,
  processInboundWebhookEvent,
  receiveSignedInboundWebhook,
  recordOutboundFailure,
  selectDueOutboundEvents,
  signWebhookPayload,
  verifyWebhookSignature,
  type InboundWebhookEvent,
} from '../workspace/src/storefront-webhooks/index.ts'

const T0 = 1_798_500_000_000
const TEST_SECRET = ['sample', 'webhook', 'signing', '01'].join('-')

function expectWebhookError(fn: () => unknown, expectedCode: string): void {
  try {
    fn()
  } catch (error) {
    expect(error).toBeInstanceOf(StorefrontWebhookError)
    expect((error as StorefrontWebhookError).code).toBe(expectedCode)
    return
  }
  throw new Error(`Expected StorefrontWebhookError(${expectedCode}) but call succeeded.`)
}

describe('storefront-webhooks: HMAC-SHA256 signature & replay-window verification (ROW-120)', () => {
  it('verifies valid signatures in sha256=, v1=, and bare hex forms for string and Uint8Array bodies', () => {
    const rawBody = JSON.stringify({ eventId: 'evt-1', orderId: 'ord-1' })
    const sig = signWebhookPayload({ secret: TEST_SECRET, timestampMs: T0, rawBody })
    expect(sig.startsWith('sha256=')).toBe(true)
    const bareHex = sig.slice('sha256='.length)

    for (const variant of [sig, `v1=${bareHex}`, bareHex, bareHex.toUpperCase()]) {
      const res = verifyWebhookSignature({
        secret: TEST_SECRET,
        signature: variant,
        timestampMs: T0,
        rawBody,
        nowMs: T0 + 1_000,
      })
      expect(res.ok).toBe(true)
      if (res.ok) {
        expect(res.ageMs).toBe(1_000)
        expect(res.payloadSha256).toHaveLength(64)
      }
    }

    const bytes = new TextEncoder().encode(rawBody)
    const byteRes = verifyWebhookSignature({
      secret: TEST_SECRET,
      signature: sig,
      timestampMs: T0,
      rawBody: bytes,
      nowMs: T0 + 5_000,
    })
    expect(byteRes.ok).toBe(true)
  })

  it('refuses tampered body, wrong secret, malformed signature, expired replay, and future timestamps fail-closed', () => {
    const rawBody = JSON.stringify({ eventId: 'evt-2', qty: 1 })
    const sig = signWebhookPayload({ secret: TEST_SECRET, timestampMs: T0, rawBody })

    // Tampered body
    const tampered = verifyWebhookSignature({
      secret: TEST_SECRET,
      signature: sig,
      timestampMs: T0,
      rawBody: JSON.stringify({ eventId: 'evt-2', qty: 2 }),
      nowMs: T0 + 1_000,
    })
    expect(tampered).toMatchObject({ ok: false, code: 'WEBHOOK_SIGNATURE_INVALID' })

    // Wrong secret
    const wrongSecret = verifyWebhookSignature({
      secret: ['sample', 'webhook', 'signing', '99'].join('-'),
      signature: sig,
      timestampMs: T0,
      rawBody,
      nowMs: T0 + 1_000,
    })
    expect(wrongSecret).toMatchObject({ ok: false, code: 'WEBHOOK_SIGNATURE_INVALID' })

    // Malformed signature
    const malformed = verifyWebhookSignature({
      secret: TEST_SECRET,
      signature: 'sha256=not-valid-hex',
      timestampMs: T0,
      rawBody,
      nowMs: T0 + 1_000,
    })
    expect(malformed).toMatchObject({ ok: false, code: 'WEBHOOK_SIGNATURE_MALFORMED' })

    // Expired timestamp beyond replay window (default 300_000ms)
    const expired = verifyWebhookSignature({
      secret: TEST_SECRET,
      signature: sig,
      timestampMs: T0,
      rawBody,
      nowMs: T0 + 300_001,
    })
    expect(expired).toMatchObject({ ok: false, code: 'WEBHOOK_TIMESTAMP_EXPIRED' })

    // Future-skewed timestamp beyond future guard (default 30_000ms)
    const future = verifyWebhookSignature({
      secret: TEST_SECRET,
      signature: sig,
      timestampMs: T0 + 30_001,
      rawBody,
      nowMs: T0,
    })
    expect(future).toMatchObject({ ok: false, code: 'WEBHOOK_TIMESTAMP_FUTURE' })
  })

  it('planted fault: flipping a single hex character in the HMAC digest fails verification', () => {
    const rawBody = JSON.stringify({ eventId: 'evt-bitflip', orderId: 'ord-99' })
    const sig = signWebhookPayload({ secret: TEST_SECRET, timestampMs: T0, rawBody })
    const hex = sig.slice('sha256='.length)
    const flippedFirst = hex[0] === 'a' ? 'b' : 'a'
    const corruptedSig = `sha256=${flippedFirst}${hex.slice(1)}`

    const res = verifyWebhookSignature({
      secret: TEST_SECRET,
      signature: corruptedSig,
      timestampMs: T0,
      rawBody,
      nowMs: T0 + 500,
    })
    expect(res).toMatchObject({ ok: false, code: 'WEBHOOK_SIGNATURE_INVALID' })
  })
})

describe('storefront-webhooks: inbound idempotency & stock deltas (ROW-120)', () => {
  it('computes exact integer stock deltas for order_created, order_cancelled, and order_refunded', () => {
    let state = emptyWebhookSyncState()

    // order_created deducts stock and aggregates duplicate SKUs in one event deterministically
    const created = processInboundWebhookEvent(
      state,
      {
        eventId: 'evt-create-1',
        channelId: 'web-storefront',
        eventType: 'order_created',
        orderId: 'ord-1001',
        occurredAtMs: T0,
        lines: [
          { sku: 'SKU-B', quantity: 2n },
          { sku: 'SKU-A', quantity: 3n },
          { sku: 'SKU-B', quantity: 1n },
        ],
      },
      T0 + 100,
    )
    state = created.state
    expect(created.status).toBe('applied')
    expect(created.stockDeltas).toEqual([
      { sku: 'SKU-A', deltaQty: -3n },
      { sku: 'SKU-B', deltaQty: -3n },
    ])

    // order_cancelled restores stock
    const cancelled = processInboundWebhookEvent(
      state,
      {
        eventId: 'evt-cancel-1',
        channelId: 'web-storefront',
        eventType: 'order_cancelled',
        orderId: 'ord-1001',
        occurredAtMs: T0 + 200,
        lines: [{ sku: 'SKU-A', quantity: 3n }],
      },
      T0 + 300,
    )
    state = cancelled.state
    expect(cancelled.stockDeltas).toEqual([{ sku: 'SKU-A', deltaQty: 3n }])

    // order_refunded honors restock flag (default true restores; restock=false yields 0n)
    const refunded = processInboundWebhookEvent(
      state,
      {
        eventId: 'evt-refund-1',
        channelId: 'marketplace-sample',
        eventType: 'order_refunded',
        orderId: 'ord-1002',
        occurredAtMs: T0 + 400,
        lines: [
          { sku: 'SKU-A', quantity: 2n, restock: true },
          { sku: 'SKU-C', quantity: 4n, restock: false },
        ],
      },
      T0 + 500,
    )
    expect(refunded.stockDeltas).toEqual([
      { sku: 'SKU-A', deltaQty: 2n },
      { sku: 'SKU-C', deltaQty: 0n },
    ])
  })

  it('treats exact eventId replay as a safe no-op and fails closed with WEBHOOK_PAYLOAD_CONFLICT on mutated replay', () => {
    const baseEvent: InboundWebhookEvent = {
      eventId: 'evt-idem-1',
      channelId: 'marketplace-sample',
      eventType: 'order_created',
      orderId: 'ord-2001',
      occurredAtMs: T0,
      lines: [{ sku: 'SKU-X', quantity: 5n }],
    }

    const first = processInboundWebhookEvent(emptyWebhookSyncState(), baseEvent, T0 + 100)
    expect(first.status).toBe('applied')
    expect(first.stockDeltas).toEqual([{ sku: 'SKU-X', deltaQty: -5n }])

    // Exact replay -> safe no-op with empty deltas
    const replay = processInboundWebhookEvent(first.state, baseEvent, T0 + 200)
    expect(replay.status).toBe('duplicate_noop')
    expect(replay.stockDeltas).toEqual([])
    expect(replay.state).toBe(first.state)

    // Planted fault: same eventId with a different quantity fails closed
    expectWebhookError(
      () =>
        processInboundWebhookEvent(
          first.state,
          { ...baseEvent, lines: [{ sku: 'SKU-X', quantity: 6n }] },
          T0 + 300,
        ),
      'WEBHOOK_PAYLOAD_CONFLICT',
    )
  })

  it('end-to-end receiveSignedInboundWebhook verifies HMAC before parsing or mutating state', () => {
    const rawBody = JSON.stringify({
      eventId: 'evt-signed-1',
      channelId: 'web-storefront',
      eventType: 'order_created',
      orderId: 'ord-3001',
      occurredAtMs: T0,
      lines: [{ sku: 'SKU-S1', quantity: 4 }],
    })
    const sig = signWebhookPayload({ secret: TEST_SECRET, timestampMs: T0, rawBody })

    const ok = receiveSignedInboundWebhook(emptyWebhookSyncState(), {
      secret: TEST_SECRET,
      signature: sig,
      timestampMs: T0,
      rawBody,
      nowMs: T0 + 2_000,
    })
    expect(ok.status).toBe('applied')
    expect(ok.stockDeltas).toEqual([{ sku: 'SKU-S1', deltaQty: -4n }])

    // Tampered payload rejected BEFORE hitting idempotency store
    expectWebhookError(
      () =>
        receiveSignedInboundWebhook(ok.state, {
          secret: TEST_SECRET,
          signature: sig,
          timestampMs: T0,
          rawBody: rawBody.replace('"quantity":4', '"quantity":9'),
          nowMs: T0 + 2_500,
        }),
      'WEBHOOK_SIGNATURE_INVALID',
    )
  })
})

describe('storefront-webhooks: outbound coalescing, monotonicity, backoff & dead-letter (ROW-120)', () => {
  it('coalesces pending per-SKU updates and rejects stale out-of-order sequences fail-closed', () => {
    let state = emptyWebhookSyncState()

    const first = enqueueOutboundEvent(state, {
      channelId: 'web-storefront',
      sku: 'SKU-100',
      sequence: 10n,
      occurredAtMs: T0,
      payload: { eventType: 'stock_updated', availableQty: 20n },
    })
    state = first.state
    expect(first.coalesced).toBe(false)
    expect(first.item.coalescedCount).toBe(0)

    // Newer stock_updated for same (channelId, sku, eventType) coalesces into the pending item
    const second = enqueueOutboundEvent(state, {
      channelId: 'web-storefront',
      sku: 'SKU-100',
      sequence: 11n,
      occurredAtMs: T0 + 1_000,
      payload: { eventType: 'stock_updated', availableQty: 17n },
    })
    state = second.state
    expect(second.coalesced).toBe(true)
    expect(second.item.itemId).toBe(first.item.itemId)
    expect(second.item.sequence).toBe(11n)
    expect(second.item.coalescedCount).toBe(1)
    expect(second.item.payload).toEqual({ eventType: 'stock_updated', availableQty: 17n })
    expect(Object.keys(state.outboundQueue)).toHaveLength(1)

    // Distinct eventType (price_updated) for same SKU creates a separate queue item with monotonic sequence
    const price = enqueueOutboundEvent(state, {
      channelId: 'web-storefront',
      sku: 'SKU-100',
      sequence: 12n,
      occurredAtMs: T0 + 2_000,
      payload: { eventType: 'price_updated', priceMinor: 250_000n, currency: 'vnd' },
    })
    state = price.state
    expect(price.coalesced).toBe(false)
    expect(price.item.payload).toEqual({ eventType: 'price_updated', priceMinor: 250_000n, currency: 'VND' })
    expect(Object.keys(state.outboundQueue)).toHaveLength(2)

    // Planted fault: duplicate or older sequence on the same (channelId, sku) fails closed
    expectWebhookError(
      () =>
        enqueueOutboundEvent(state, {
          channelId: 'web-storefront',
          sku: 'SKU-100',
          sequence: 12n,
          occurredAtMs: T0 + 3_000,
          payload: { eventType: 'stock_updated', availableQty: 99n },
        }),
      'STALE_OUTBOUND_SEQUENCE',
    )
    expectWebhookError(
      () =>
        enqueueOutboundEvent(state, {
          channelId: 'web-storefront',
          sku: 'SKU-100',
          sequence: 9n,
          occurredAtMs: T0 + 3_000,
          payload: { eventType: 'sku_unpublished', reason: 'out_of_stock' },
        }),
      'STALE_OUTBOUND_SEQUENCE',
    )
  })

  it('schedules exponential retry backoff and transitions to dead_letter after maxAttempts', () => {
    const policy = { maxAttempts: 3, baseBackoffMs: 2_000, maxBackoffMs: 10_000 }
    expect(computeOutboundBackoffMs(1, policy)).toBe(2_000)
    expect(computeOutboundBackoffMs(2, policy)).toBe(4_000)
    expect(computeOutboundBackoffMs(3, policy)).toBe(8_000)
    expect(computeOutboundBackoffMs(4, policy)).toBe(10_000)

    let state = emptyWebhookSyncState()
    const enqueued = enqueueOutboundEvent(state, {
      channelId: 'marketplace-sample',
      sku: 'SKU-DLQ',
      sequence: 1n,
      occurredAtMs: T0,
      payload: { eventType: 'sku_unpublished', reason: 'discontinued' },
    })
    state = enqueued.state
    const itemId = enqueued.item.itemId

    expect(selectDueOutboundEvents(state, T0).map((i) => i.itemId)).toEqual([itemId])

    // Failure 1 -> pending, nextAttemptAtMs = T0 + 2_000
    const fail1 = recordOutboundFailure(state, itemId, 'HTTP 502', T0 + 100, policy)
    state = fail1.state
    expect(fail1.deadLettered).toBe(false)
    expect(fail1.item.status).toBe('pending')
    expect(fail1.item.nextAttemptAtMs).toBe(T0 + 2_100)
    expect(selectDueOutboundEvents(state, T0 + 2_099)).toEqual([])
    expect(selectDueOutboundEvents(state, T0 + 2_100).map((i) => i.itemId)).toEqual([itemId])

    // Failure 2 -> pending, nextAttemptAtMs = T0 + 2_100 + 4_000 = T0 + 6_100
    const fail2 = recordOutboundFailure(state, itemId, 'HTTP 503', T0 + 2_100, policy)
    state = fail2.state
    expect(fail2.deadLettered).toBe(false)
    expect(fail2.item.nextAttemptAtMs).toBe(T0 + 6_100)

    // Failure 3 (reaches maxAttempts=3) -> dead_letter
    const fail3 = recordOutboundFailure(state, itemId, 'HTTP 500 permanent', T0 + 6_100, policy)
    state = fail3.state
    expect(fail3.deadLettered).toBe(true)
    expect(fail3.item.status).toBe('dead_letter')
    expect(fail3.item.nextAttemptAtMs).toBeNull()
    expect(fail3.item.deadLetteredAtMs).toBe(T0 + 6_100)
    expect(selectDueOutboundEvents(state, T0 + 1_000_000)).toEqual([])
    expect(listDeadLetterOutboundEvents(state).map((i) => i.itemId)).toEqual([itemId])

    // Refuses marking a dead-lettered item delivered or failing it again
    expectWebhookError(() => markOutboundDelivered(state, itemId, T0 + 7_000), 'INVALID_TRANSITION')
    expectWebhookError(() => recordOutboundFailure(state, itemId, 'again', T0 + 7_000, policy), 'INVALID_TRANSITION')

    // Delivery happy path on a second SKU + refusal of double-delivery
    const okItem = enqueueOutboundEvent(state, {
      channelId: 'marketplace-sample',
      sku: 'SKU-OK',
      sequence: 1n,
      occurredAtMs: T0 + 8_000,
      payload: { eventType: 'stock_updated', availableQty: 5n },
    })
    state = okItem.state
    const delivered = markOutboundDelivered(state, okItem.item.itemId, T0 + 8_500)
    state = delivered.state
    expect(delivered.item.status).toBe('delivered')
    expect(delivered.item.attempts).toBe(1)
    expectWebhookError(() => markOutboundDelivered(state, okItem.item.itemId, T0 + 9_000), 'INVALID_TRANSITION')
  })
})
