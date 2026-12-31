// Pure inbound storefront/marketplace webhook processor (idempotent stock deltas)
// and outbound inventory/price event queue (coalescing, monotonic sequences, retry backoff, dead-letter).

import { createHash } from 'node:crypto'
import {
  StorefrontWebhookError,
  type EnqueueOutboundEventInput,
  type InboundOrderLine,
  type InboundWebhookEvent,
  type InboundWebhookEventType,
  type OutboundEventPayload,
  type OutboundEventType,
  type OutboundQueueItem,
  type OutboundRetryPolicy,
  type ProcessedInboundRecord,
  type StockDelta,
  type VerifyWebhookInput,
  type WebhookSyncState,
} from './model.ts'
import { assertValidWebhookSignature } from './verify.ts'

export const DEFAULT_OUTBOUND_RETRY_POLICY: OutboundRetryPolicy = {
  maxAttempts: 5,
  baseBackoffMs: 5_000,
  maxBackoffMs: 300_000,
}

const ALLOWED_INBOUND_TYPES = new Set<InboundWebhookEventType>([
  'order_created',
  'order_cancelled',
  'order_refunded',
])

const ALLOWED_OUTBOUND_TYPES = new Set<OutboundEventType>([
  'stock_updated',
  'price_updated',
  'sku_unpublished',
])

const CURRENCY_PATTERN = /^[A-Z]{3}$/

function assertClockMs(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new StorefrontWebhookError('INVALID_CLOCK', `${label} must be a non-negative safe integer epoch ms.`)
  }
}

function assertNonEmptyString(value: string, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new StorefrontWebhookError('INVALID_INPUT', `${label} must be a non-empty string.`)
  }
  return value.trim()
}

function assertRetryPolicy(policy?: OutboundRetryPolicy): OutboundRetryPolicy {
  const effective = policy ?? DEFAULT_OUTBOUND_RETRY_POLICY
  if (!effective || typeof effective !== 'object') {
    throw new StorefrontWebhookError('INVALID_RETRY_POLICY', 'retryPolicy must be an object.')
  }
  if (!Number.isSafeInteger(effective.maxAttempts) || effective.maxAttempts < 1) {
    throw new StorefrontWebhookError('INVALID_RETRY_POLICY', 'maxAttempts must be a safe integer >= 1.')
  }
  if (!Number.isSafeInteger(effective.baseBackoffMs) || effective.baseBackoffMs < 1) {
    throw new StorefrontWebhookError('INVALID_RETRY_POLICY', 'baseBackoffMs must be a safe integer >= 1.')
  }
  if (!Number.isSafeInteger(effective.maxBackoffMs) || effective.maxBackoffMs < effective.baseBackoffMs) {
    throw new StorefrontWebhookError('INVALID_RETRY_POLICY', 'maxBackoffMs must be >= baseBackoffMs.')
  }
  return {
    maxAttempts: effective.maxAttempts,
    baseBackoffMs: effective.baseBackoffMs,
    maxBackoffMs: effective.maxBackoffMs,
  }
}

export function emptyWebhookSyncState(): WebhookSyncState {
  return {
    processedInbound: {},
    outboundSequences: {},
    outboundQueue: {},
  }
}

function normalizeInboundEvent(event: InboundWebhookEvent): InboundWebhookEvent {
  if (!event || typeof event !== 'object') {
    throw new StorefrontWebhookError('WEBHOOK_PAYLOAD_INVALID', 'Inbound webhook event must be an object.')
  }
  const eventId = assertNonEmptyString(event.eventId, 'event.eventId')
  const channelId = assertNonEmptyString(event.channelId, 'event.channelId')
  if (!ALLOWED_INBOUND_TYPES.has(event.eventType)) {
    throw new StorefrontWebhookError(
      'WEBHOOK_PAYLOAD_INVALID',
      `Unsupported inbound webhook eventType: ${String(event.eventType)}.`,
    )
  }
  const orderId = assertNonEmptyString(event.orderId, 'event.orderId')
  assertClockMs(event.occurredAtMs, 'event.occurredAtMs')

  if (!Array.isArray(event.lines) || event.lines.length === 0) {
    throw new StorefrontWebhookError('WEBHOOK_PAYLOAD_INVALID', 'event.lines must be a non-empty array.')
  }

  const lines: InboundOrderLine[] = event.lines.map((line, idx) => {
    if (!line || typeof line !== 'object') {
      throw new StorefrontWebhookError('WEBHOOK_PAYLOAD_INVALID', `event.lines[${idx}] must be an object.`)
    }
    const sku = assertNonEmptyString(line.sku, `event.lines[${idx}].sku`)
    if (typeof line.quantity !== 'bigint' || line.quantity <= 0n) {
      throw new StorefrontWebhookError(
        'INVALID_QUANTITY',
        `event.lines[${idx}].quantity must be a positive integer bigint.`,
      )
    }
    const restock = line.restock ?? true
    if (typeof restock !== 'boolean') {
      throw new StorefrontWebhookError('WEBHOOK_PAYLOAD_INVALID', `event.lines[${idx}].restock must be a boolean.`)
    }
    return { sku, quantity: line.quantity, restock }
  })

  return {
    eventId,
    channelId,
    eventType: event.eventType,
    orderId,
    occurredAtMs: event.occurredAtMs,
    lines,
  }
}

/** Computes a deterministic canonical SHA-256 hash of a normalized inbound webhook event. */
export function computeInboundPayloadHash(event: InboundWebhookEvent): string {
  const normalized = normalizeInboundEvent(event)
  const canonical = JSON.stringify({
    eventId: normalized.eventId,
    channelId: normalized.channelId,
    eventType: normalized.eventType,
    orderId: normalized.orderId,
    occurredAtMs: normalized.occurredAtMs,
    lines: normalized.lines.map((line) => ({
      sku: line.sku,
      quantity: line.quantity.toString(),
      restock: line.restock ?? true,
    })),
  })
  return createHash('sha256').update(canonical, 'utf8').digest('hex')
}

function computeStockDeltas(event: InboundWebhookEvent): readonly StockDelta[] {
  const totals = new Map<string, bigint>()
  for (const line of event.lines) {
    let delta: bigint
    if (event.eventType === 'order_created') {
      delta = -line.quantity
    } else if (event.eventType === 'order_cancelled') {
      delta = line.quantity
    } else {
      // order_refunded
      delta = line.restock === false ? 0n : line.quantity
    }
    totals.set(line.sku, (totals.get(line.sku) ?? 0n) + delta)
  }

  return [...totals.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([sku, deltaQty]) => ({ sku, deltaQty }))
}

export interface ProcessInboundResult {
  readonly state: WebhookSyncState
  readonly status: 'applied' | 'duplicate_noop'
  readonly eventId: string
  readonly payloadHash: string
  readonly stockDeltas: readonly StockDelta[]
  readonly record: ProcessedInboundRecord
}

/**
 * Processes an inbound storefront/marketplace webhook event idempotently by `eventId`.
 * - New `eventId`: applies exact integer `stockDeltas` and records its payload hash.
 * - Replay with identical `eventId` & payload hash: safe no-op returning `stockDeltas: []`.
 * - Replay with identical `eventId` & different payload hash: fails closed with `WEBHOOK_PAYLOAD_CONFLICT`.
 */
export function processInboundWebhookEvent(
  state: WebhookSyncState,
  event: InboundWebhookEvent,
  processedAtMs: number,
): ProcessInboundResult {
  assertClockMs(processedAtMs, 'processedAtMs')
  const normalized = normalizeInboundEvent(event)
  const payloadHash = computeInboundPayloadHash(normalized)

  const existing = state.processedInbound[normalized.eventId]
  if (existing) {
    if (existing.payloadHash !== payloadHash) {
      throw new StorefrontWebhookError(
        'WEBHOOK_PAYLOAD_CONFLICT',
        `Webhook eventId ${normalized.eventId} was already processed with a different payload hash.`,
      )
    }
    return {
      state,
      status: 'duplicate_noop',
      eventId: normalized.eventId,
      payloadHash,
      stockDeltas: [],
      record: existing,
    }
  }

  const stockDeltas = computeStockDeltas(normalized)
  const record: ProcessedInboundRecord = {
    eventId: normalized.eventId,
    channelId: normalized.channelId,
    eventType: normalized.eventType,
    orderId: normalized.orderId,
    payloadHash,
    processedAtMs,
    stockDeltas,
  }

  return {
    status: 'applied',
    eventId: normalized.eventId,
    payloadHash,
    stockDeltas,
    record,
    state: {
      ...state,
      processedInbound: {
        ...state.processedInbound,
        [normalized.eventId]: record,
      },
    },
  }
}

/** Parses a JSON raw webhook body into an `InboundWebhookEvent` (converting integer string/number quantities to `bigint`). */
export function parseInboundWebhookJson(rawBody: string | Uint8Array): InboundWebhookEvent {
  const text = typeof rawBody === 'string' ? rawBody : new TextDecoder().decode(rawBody)
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new StorefrontWebhookError('WEBHOOK_PAYLOAD_INVALID', 'Webhook rawBody is not valid JSON.')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new StorefrontWebhookError('WEBHOOK_PAYLOAD_INVALID', 'Webhook JSON root must be an object.')
  }
  const obj = parsed as Record<string, unknown>
  if (!Array.isArray(obj.lines)) {
    throw new StorefrontWebhookError('WEBHOOK_PAYLOAD_INVALID', 'Webhook JSON must include a lines array.')
  }
  const lines: InboundOrderLine[] = obj.lines.map((rawLine, idx) => {
    if (!rawLine || typeof rawLine !== 'object' || Array.isArray(rawLine)) {
      throw new StorefrontWebhookError('WEBHOOK_PAYLOAD_INVALID', `lines[${idx}] must be an object.`)
    }
    const lineObj = rawLine as Record<string, unknown>
    let quantity: bigint
    if (typeof lineObj.quantity === 'number' && Number.isSafeInteger(lineObj.quantity)) {
      quantity = BigInt(lineObj.quantity)
    } else if (typeof lineObj.quantity === 'string' && /^-?\d+$/.test(lineObj.quantity.trim())) {
      quantity = BigInt(lineObj.quantity.trim())
    } else {
      throw new StorefrontWebhookError('INVALID_QUANTITY', `lines[${idx}].quantity must be an integer.`)
    }
    return {
      sku: String(lineObj.sku ?? ''),
      quantity,
      ...(lineObj.restock !== undefined ? { restock: lineObj.restock as boolean } : {}),
    }
  })

  return normalizeInboundEvent({
    eventId: String(obj.eventId ?? ''),
    channelId: String(obj.channelId ?? ''),
    eventType: obj.eventType as InboundWebhookEventType,
    orderId: String(obj.orderId ?? ''),
    occurredAtMs: obj.occurredAtMs as number,
    lines,
  })
}

/**
 * End-to-end signed inbound webhook handler:
 * verifies constant-time HMAC-SHA256 signature & replay window BEFORE parsing or touching state.
 */
export function receiveSignedInboundWebhook(
  state: WebhookSyncState,
  input: VerifyWebhookInput,
): ProcessInboundResult & { readonly rawPayloadSha256: string } {
  const verified = assertValidWebhookSignature(input)
  const event = parseInboundWebhookJson(input.rawBody)
  const processed = processInboundWebhookEvent(state, event, input.nowMs)
  return {
    ...processed,
    rawPayloadSha256: verified.payloadSha256,
  }
}

function validateOutboundPayload(payload: OutboundEventPayload): OutboundEventPayload {
  if (!payload || typeof payload !== 'object' || !ALLOWED_OUTBOUND_TYPES.has(payload.eventType)) {
    throw new StorefrontWebhookError('INVALID_INPUT', 'Outbound payload has an unsupported eventType.')
  }
  if (payload.eventType === 'stock_updated') {
    if (typeof payload.availableQty !== 'bigint' || payload.availableQty < 0n) {
      throw new StorefrontWebhookError('INVALID_QUANTITY', 'availableQty must be a non-negative integer bigint.')
    }
    return { eventType: 'stock_updated', availableQty: payload.availableQty }
  }
  if (payload.eventType === 'price_updated') {
    if (typeof payload.priceMinor !== 'bigint' || payload.priceMinor < 0n) {
      throw new StorefrontWebhookError('INVALID_MONEY', 'priceMinor must be a non-negative integer bigint.')
    }
    const currency = assertNonEmptyString(payload.currency, 'payload.currency').toUpperCase()
    if (!CURRENCY_PATTERN.test(currency)) {
      throw new StorefrontWebhookError('INVALID_INPUT', `currency must be a 3-letter ISO code; got ${JSON.stringify(payload.currency)}.`)
    }
    return { eventType: 'price_updated', priceMinor: payload.priceMinor, currency }
  }
  const reason = assertNonEmptyString(payload.reason, 'payload.reason')
  return { eventType: 'sku_unpublished', reason }
}

function sequenceStreamKey(channelId: string, sku: string): string {
  return `${channelId}\0${sku}`
}

/** Pure deterministic exponential retry backoff (`min(maxBackoffMs, baseBackoffMs * 2^(attempt - 1))`). */
export function computeOutboundBackoffMs(
  attempt: number,
  policy?: OutboundRetryPolicy,
): number {
  const effective = assertRetryPolicy(policy)
  if (!Number.isSafeInteger(attempt) || attempt < 1) {
    throw new StorefrontWebhookError('INVALID_RETRY_POLICY', 'attempt must be a safe integer >= 1.')
  }
  const shift = Math.min(attempt - 1, 30)
  const raw = effective.baseBackoffMs * (1 << shift)
  if (!Number.isSafeInteger(raw) || raw > effective.maxBackoffMs) {
    return effective.maxBackoffMs
  }
  return raw
}

/**
 * Enqueues an outbound inventory/price event (`stock_updated`, `price_updated`, `sku_unpublished`).
 * - Enforces strict sequence monotonicity per `(channelId, sku)` (`STALE_OUTBOUND_SEQUENCE` on out-of-order/duplicate).
 * - Deterministically coalesces into an existing `pending` item for the same `(channelId, sku, eventType)`.
 */
export function enqueueOutboundEvent(
  state: WebhookSyncState,
  input: EnqueueOutboundEventInput,
): { readonly state: WebhookSyncState; readonly item: OutboundQueueItem; readonly coalesced: boolean } {
  const channelId = assertNonEmptyString(input.channelId, 'channelId')
  const sku = assertNonEmptyString(input.sku, 'sku')
  assertClockMs(input.occurredAtMs, 'occurredAtMs')
  if (typeof input.sequence !== 'bigint' || input.sequence <= 0n) {
    throw new StorefrontWebhookError('INVALID_INPUT', 'sequence must be a positive integer bigint.')
  }
  const payload = validateOutboundPayload(input.payload)

  const streamKey = sequenceStreamKey(channelId, sku)
  const prevSequence = state.outboundSequences[streamKey]
  if (prevSequence !== undefined && input.sequence <= prevSequence) {
    throw new StorefrontWebhookError(
      'STALE_OUTBOUND_SEQUENCE',
      `Outbound sequence ${input.sequence} for ${channelId}/${sku} is not strictly greater than ${prevSequence}.`,
    )
  }

  // Find existing pending item for deterministic per-SKU + eventType coalescing.
  const existingPending = Object.values(state.outboundQueue).find(
    (item) =>
      item.status === 'pending' &&
      item.channelId === channelId &&
      item.sku === sku &&
      item.eventType === payload.eventType,
  )

  if (existingPending) {
    const coalescedItem: OutboundQueueItem = {
      ...existingPending,
      sequence: input.sequence,
      payload,
      coalescedCount: existingPending.coalescedCount + 1,
      updatedAtMs: input.occurredAtMs,
    }
    return {
      coalesced: true,
      item: coalescedItem,
      state: {
        ...state,
        outboundSequences: { ...state.outboundSequences, [streamKey]: input.sequence },
        outboundQueue: { ...state.outboundQueue, [coalescedItem.itemId]: coalescedItem },
      },
    }
  }

  const itemId = `out:${channelId}:${sku}:${payload.eventType}:${input.sequence.toString()}`
  const item: OutboundQueueItem = {
    itemId,
    channelId,
    sku,
    eventType: payload.eventType,
    sequence: input.sequence,
    payload,
    status: 'pending',
    attempts: 0,
    coalescedCount: 0,
    enqueuedAtMs: input.occurredAtMs,
    updatedAtMs: input.occurredAtMs,
    nextAttemptAtMs: input.occurredAtMs,
    deliveredAtMs: null,
    deadLetteredAtMs: null,
    lastError: null,
  }

  return {
    coalesced: false,
    item,
    state: {
      ...state,
      outboundSequences: { ...state.outboundSequences, [streamKey]: input.sequence },
      outboundQueue: { ...state.outboundQueue, [itemId]: item },
    },
  }
}

/** Returns pending outbound queue items whose `nextAttemptAtMs <= nowMs` in deterministic order. */
export function selectDueOutboundEvents(
  state: WebhookSyncState,
  nowMs: number,
  limit?: number,
): readonly OutboundQueueItem[] {
  assertClockMs(nowMs, 'nowMs')
  if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 1)) {
    throw new StorefrontWebhookError('INVALID_INPUT', 'limit must be a positive safe integer.')
  }
  const due = Object.values(state.outboundQueue)
    .filter((item) => item.status === 'pending' && item.nextAttemptAtMs !== null && item.nextAttemptAtMs <= nowMs)
    .sort(
      (a, b) =>
        (a.nextAttemptAtMs ?? 0) - (b.nextAttemptAtMs ?? 0) ||
        a.enqueuedAtMs - b.enqueuedAtMs ||
        a.itemId.localeCompare(b.itemId),
    )
  return limit === undefined ? due : due.slice(0, limit)
}

function getOutboundOrThrow(state: WebhookSyncState, itemId: string): OutboundQueueItem {
  const id = assertNonEmptyString(itemId, 'itemId')
  const item = state.outboundQueue[id]
  if (!item) {
    throw new StorefrontWebhookError('OUTBOUND_ITEM_NOT_FOUND', `Outbound queue item ${id} does not exist.`)
  }
  return item
}

/** Marks a `pending` outbound event as `delivered`. */
export function markOutboundDelivered(
  state: WebhookSyncState,
  itemId: string,
  deliveredAtMs: number,
): { readonly state: WebhookSyncState; readonly item: OutboundQueueItem } {
  const existing = getOutboundOrThrow(state, itemId)
  assertClockMs(deliveredAtMs, 'deliveredAtMs')
  if (existing.status !== 'pending') {
    throw new StorefrontWebhookError(
      'INVALID_TRANSITION',
      `Cannot mark outbound item ${existing.itemId} delivered from status ${existing.status}.`,
    )
  }
  const item: OutboundQueueItem = {
    ...existing,
    status: 'delivered',
    attempts: existing.attempts + 1,
    updatedAtMs: deliveredAtMs,
    nextAttemptAtMs: null,
    deliveredAtMs,
    lastError: null,
  }
  return {
    item,
    state: {
      ...state,
      outboundQueue: { ...state.outboundQueue, [existing.itemId]: item },
    },
  }
}

/**
 * Records a delivery failure for a `pending` outbound event.
 * - Schedules exponential retry backoff while `attempts < policy.maxAttempts`.
 * - Transitions to `dead_letter` once `attempts >= policy.maxAttempts`.
 */
export function recordOutboundFailure(
  state: WebhookSyncState,
  itemId: string,
  errorReason: string,
  failedAtMs: number,
  policy?: OutboundRetryPolicy,
): { readonly state: WebhookSyncState; readonly item: OutboundQueueItem; readonly deadLettered: boolean } {
  const existing = getOutboundOrThrow(state, itemId)
  const reason = assertNonEmptyString(errorReason, 'errorReason')
  assertClockMs(failedAtMs, 'failedAtMs')
  const effectivePolicy = assertRetryPolicy(policy)

  if (existing.status !== 'pending') {
    throw new StorefrontWebhookError(
      'INVALID_TRANSITION',
      `Cannot record delivery failure for outbound item ${existing.itemId} in status ${existing.status}.`,
    )
  }

  const attempts = existing.attempts + 1
  if (attempts >= effectivePolicy.maxAttempts) {
    const item: OutboundQueueItem = {
      ...existing,
      status: 'dead_letter',
      attempts,
      updatedAtMs: failedAtMs,
      nextAttemptAtMs: null,
      deadLetteredAtMs: failedAtMs,
      lastError: reason,
    }
    return {
      deadLettered: true,
      item,
      state: {
        ...state,
        outboundQueue: { ...state.outboundQueue, [existing.itemId]: item },
      },
    }
  }

  const backoffMs = computeOutboundBackoffMs(attempts, effectivePolicy)
  const item: OutboundQueueItem = {
    ...existing,
    status: 'pending',
    attempts,
    updatedAtMs: failedAtMs,
    nextAttemptAtMs: failedAtMs + backoffMs,
    lastError: reason,
  }
  return {
    deadLettered: false,
    item,
    state: {
      ...state,
      outboundQueue: { ...state.outboundQueue, [existing.itemId]: item },
    },
  }
}

/** Lists all dead-lettered outbound items in deterministic order. */
export function listDeadLetterOutboundEvents(state: WebhookSyncState): readonly OutboundQueueItem[] {
  return Object.values(state.outboundQueue)
    .filter((item) => item.status === 'dead_letter')
    .sort((a, b) => (a.deadLetteredAtMs ?? 0) - (b.deadLetteredAtMs ?? 0) || a.itemId.localeCompare(b.itemId))
}
