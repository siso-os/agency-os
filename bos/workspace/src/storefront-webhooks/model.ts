// Pure domain types and error definitions for bidirectional HMAC-signed storefront
// and marketplace webhook inventory/price synchronization.

export type StorefrontWebhookErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CLOCK'
  | 'INVALID_SECRET'
  | 'INVALID_QUANTITY'
  | 'INVALID_MONEY'
  | 'INVALID_RETRY_POLICY'
  | 'WEBHOOK_TIMESTAMP_EXPIRED'
  | 'WEBHOOK_TIMESTAMP_FUTURE'
  | 'WEBHOOK_SIGNATURE_MALFORMED'
  | 'WEBHOOK_SIGNATURE_INVALID'
  | 'WEBHOOK_PAYLOAD_INVALID'
  | 'WEBHOOK_PAYLOAD_CONFLICT'
  | 'STALE_OUTBOUND_SEQUENCE'
  | 'OUTBOUND_ITEM_NOT_FOUND'
  | 'INVALID_TRANSITION'

export class StorefrontWebhookError extends Error {
  readonly code: StorefrontWebhookErrorCode

  constructor(code: StorefrontWebhookErrorCode, message: string) {
    super(message)
    this.name = 'StorefrontWebhookError'
    this.code = code
  }
}

export const DEFAULT_MAX_PAST_SKEW_MS = 300_000
export const DEFAULT_MAX_FUTURE_SKEW_MS = 30_000

export interface SignWebhookInput {
  readonly secret: string
  readonly timestampMs: number
  readonly rawBody: string | Uint8Array
}

export interface VerifyWebhookInput {
  readonly secret: string
  readonly signature: string
  readonly timestampMs: number
  readonly rawBody: string | Uint8Array
  readonly nowMs: number
  /** Maximum allowed past age (`nowMs - timestampMs`) in ms. Defaults to 300_000 (5 min). */
  readonly maxPastSkewMs?: number
  /** Maximum allowed future clock skew (`timestampMs - nowMs`) in ms. Defaults to 30_000 (30 s). */
  readonly maxFutureSkewMs?: number
}

export type WebhookVerificationResult =
  | {
      readonly ok: true
      readonly payloadSha256: string
      readonly ageMs: number
    }
  | {
      readonly ok: false
      readonly code:
        | 'WEBHOOK_TIMESTAMP_EXPIRED'
        | 'WEBHOOK_TIMESTAMP_FUTURE'
        | 'WEBHOOK_SIGNATURE_MALFORMED'
        | 'WEBHOOK_SIGNATURE_INVALID'
      readonly reason: string
    }

export type InboundWebhookEventType = 'order_created' | 'order_cancelled' | 'order_refunded'

export interface InboundOrderLine {
  readonly sku: string
  /** Positive integer quantity (`> 0n`). */
  readonly quantity: bigint
  /** For `order_refunded`: whether refunded units return to sellable stock (default `true`). */
  readonly restock?: boolean
}

export interface InboundWebhookEvent {
  readonly eventId: string
  readonly channelId: string
  readonly eventType: InboundWebhookEventType
  readonly orderId: string
  readonly occurredAtMs: number
  readonly lines: readonly InboundOrderLine[]
  /** Who bought it and what their shop says about it. Only a connector of ours says so (`Storefront`); it is no part of what makes an event the same. */
  readonly buyer?: { readonly name: string; readonly phone?: string; readonly email?: string; readonly address?: string }
  readonly about?: string
  /** What the buyer paid for the goods over there: so much for each code, and what comes off the whole. Left out: it costs what it costs here. Null: their sum does not add up, and a person takes it from there. */
  readonly paid?: { readonly each: Readonly<Record<string, number>>; readonly off?: { readonly cents: number; readonly code: string } } | null
  /** How it stands there with the money, and since when: a later one is written on the order that is here already. */
  readonly news?: { readonly at: number; readonly sum: string; readonly words: string }
}

/** Another shop that speaks its own words and seals them in its own way: what a connector reads out of one delivery.
 *  Nothing: it is genuine and there is nothing to do. It throws a `StorefrontWebhookError` when the seal does not hold. */
export interface Storefront {
  read(headers: Headers, rawBody: Uint8Array): Promise<InboundWebhookEvent | null>
}

export interface StockDelta {
  readonly sku: string
  /** Signed integer inventory delta (`< 0n` deducts stock, `> 0n` restores stock). */
  readonly deltaQty: bigint
}

export interface ProcessedInboundRecord {
  readonly eventId: string
  readonly channelId: string
  readonly eventType: InboundWebhookEventType
  readonly orderId: string
  readonly payloadHash: string
  readonly processedAtMs: number
  readonly stockDeltas: readonly StockDelta[]
}

export type OutboundEventType = 'stock_updated' | 'price_updated' | 'sku_unpublished'

export type OutboundEventPayload =
  | {
      readonly eventType: 'stock_updated'
      readonly availableQty: bigint
    }
  | {
      readonly eventType: 'price_updated'
      readonly priceMinor: bigint
      readonly currency: string
    }
  | {
      readonly eventType: 'sku_unpublished'
      readonly reason: string
    }

export interface EnqueueOutboundEventInput {
  readonly channelId: string
  readonly sku: string
  /** Strictly monotonic positive sequence number per `(channelId, sku)`. */
  readonly sequence: bigint
  readonly occurredAtMs: number
  readonly payload: OutboundEventPayload
}

export type OutboundQueueStatus = 'pending' | 'delivered' | 'dead_letter'

export interface OutboundRetryPolicy {
  readonly maxAttempts: number
  readonly baseBackoffMs: number
  readonly maxBackoffMs: number
}

export interface OutboundQueueItem {
  readonly itemId: string
  readonly channelId: string
  readonly sku: string
  readonly eventType: OutboundEventType
  readonly sequence: bigint
  readonly payload: OutboundEventPayload
  readonly status: OutboundQueueStatus
  readonly attempts: number
  readonly coalescedCount: number
  readonly enqueuedAtMs: number
  readonly updatedAtMs: number
  readonly nextAttemptAtMs: number | null
  readonly deliveredAtMs: number | null
  readonly deadLetteredAtMs: number | null
  readonly lastError: string | null
}

export interface WebhookSyncState {
  readonly processedInbound: Readonly<Record<string, ProcessedInboundRecord>>
  /** Tracks the highest accepted monotonic sequence per `${channelId}\0${sku}`. */
  readonly outboundSequences: Readonly<Record<string, bigint>>
  readonly outboundQueue: Readonly<Record<string, OutboundQueueItem>>
}
