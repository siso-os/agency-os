// Public domain entry for bidirectional HMAC-signed storefront and marketplace
// webhook verification, idempotent inbound stock deltas, and coalesced outbound sync.

export {
  DEFAULT_MAX_FUTURE_SKEW_MS,
  DEFAULT_MAX_PAST_SKEW_MS,
  StorefrontWebhookError,
  type EnqueueOutboundEventInput,
  type InboundOrderLine,
  type InboundWebhookEvent,
  type InboundWebhookEventType,
  type OutboundEventPayload,
  type OutboundEventType,
  type OutboundQueueItem,
  type OutboundQueueStatus,
  type OutboundRetryPolicy,
  type ProcessedInboundRecord,
  type SignWebhookInput,
  type StockDelta,
  type Storefront,
  type StorefrontWebhookErrorCode,
  type VerifyWebhookInput,
  type WebhookSyncState,
  type WebhookVerificationResult,
} from './model.ts'

export {
  assertValidWebhookSignature,
  hashRawWebhookBody,
  signWebhookPayload,
  verifyWebhookSignature,
} from './verify.ts'

export {
  DEFAULT_OUTBOUND_RETRY_POLICY,
  computeInboundPayloadHash,
  computeOutboundBackoffMs,
  emptyWebhookSyncState,
  enqueueOutboundEvent,
  listDeadLetterOutboundEvents,
  markOutboundDelivered,
  parseInboundWebhookJson,
  processInboundWebhookEvent,
  receiveSignedInboundWebhook,
  recordOutboundFailure,
  selectDueOutboundEvents,
  type ProcessInboundResult,
} from './sync.ts'

export { WEBHOOK_HEADERS, linesOf, openWebhookDesk, type ChannelStatus, type Linked, type Offered, type WebhookDesk } from './desk.ts'
