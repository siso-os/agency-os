// Lazada Open Platform webhook verifier & order normalizer (zero live API keys).
// Signature spec: Authorization header = hex(HMAC-SHA256(appSecret, `${appKey}${rawBody}`)).

import {
  type CanonicalOrderStatus,
  computeHmacSha256Hex,
  isRecord,
  type NormalizedOrderLine,
  normalizeWebhookMoney,
  type OrderNormalizationResult,
  readHeader,
  type SeaMarketplaceAdapter,
  toUnixSeconds,
  validateReplayTimestamp,
  verifyHmacSha256Hex,
  type WebhookVerificationRequest,
  type WebhookVerificationResult,
} from './types.ts'

const LAZADA_STATUS_MAP: Readonly<Record<string, CanonicalOrderStatus>> = {
  unpaid: 'pending_payment',
  pending: 'paid',
  packed: 'ready_to_ship',
  ready_to_ship: 'ready_to_ship',
  ready_to_ship_pending: 'ready_to_ship',
  shipped: 'shipped',
  delivered: 'delivered',
  canceled: 'cancelled',
  cancelled: 'cancelled',
  returned: 'returned',
  failed_delivery: 'returned',
}

const LAZADA_MESSAGE_TYPE_MAP: Readonly<Record<number, string>> = {
  0: 'order_status_update',
  1: 'product_update',
  3: 'reverse_order_update',
}

export function mapLazadaStatus(rawStatus: string): CanonicalOrderStatus {
  return LAZADA_STATUS_MAP[rawStatus.trim().toLowerCase()] ?? 'unknown'
}

/** Build the Lazada Open Platform HMAC-SHA256 webhook signature. */
export function signLazadaWebhook(appKey: string, rawBody: string, appSecret: string): string {
  return computeHmacSha256Hex(appSecret, `${appKey}${rawBody}`)
}

export const lazadaAdapter: SeaMarketplaceAdapter = {
  marketplace: 'lazada',

  verifyAndNormalizeWebhook(request: WebhookVerificationRequest): WebhookVerificationResult {
    const secret = request.webhookSecret.trim()
    if (!secret) {
      return { ok: false, code: 'MISSING_SECRET', message: 'Lazada webhook secret is required' }
    }
    const appKey = request.appKey?.trim() || readHeader(request.headers, 'x-lazada-app-key')
    if (!appKey) {
      return { ok: false, code: 'MISSING_APP_KEY', message: 'Lazada webhook verification requires appKey' }
    }
    const signature = readHeader(request.headers, 'authorization')
    if (!signature) {
      return { ok: false, code: 'MISSING_SIGNATURE', message: 'Missing Lazada Authorization signature header' }
    }

    const sigCheck = verifyHmacSha256Hex(secret, `${appKey}${request.rawBody}`, signature)
    if (!sigCheck.ok) {
      return {
        ok: false,
        code: sigCheck.code,
        message:
          sigCheck.code === 'MALFORMED_SIGNATURE'
            ? 'Lazada Authorization header is not a valid 64-char hex HMAC-SHA256 signature'
            : 'Lazada webhook HMAC-SHA256 signature mismatch',
      }
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(request.rawBody)
    } catch {
      return { ok: false, code: 'INVALID_JSON', message: 'Lazada webhook body is not valid JSON' }
    }
    if (!isRecord(parsed)) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'Lazada webhook payload must be a JSON object' }
    }

    const timestampSec = toUnixSeconds(parsed.timestamp)
    const tsCheck = validateReplayTimestamp(timestampSec, {
      nowMs: request.nowMs,
      maxReplayWindowSec: request.maxReplayWindowSec,
      maxFutureSkewSec: request.maxFutureSkewSec,
    })
    if (!tsCheck.ok) {
      return { ok: false, code: tsCheck.code, message: tsCheck.message }
    }

    const shopId = parsed.seller_id !== undefined ? String(parsed.seller_id).trim() : ''
    if (!shopId) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'Lazada webhook payload missing seller_id' }
    }

    const msgType = typeof parsed.message_type === 'number' ? parsed.message_type : -1
    const eventType = LAZADA_MESSAGE_TYPE_MAP[msgType] ?? `lazada_type_${msgType}`
    const data = isRecord(parsed.data) ? parsed.data : undefined
    const orderId =
      data?.trade_order_id !== undefined && String(data.trade_order_id).trim()
        ? String(data.trade_order_id).trim()
        : undefined
    const rawStatus =
      typeof data?.order_status === 'string' && data.order_status.trim()
        ? data.order_status.trim()
        : undefined

    return {
      ok: true,
      event: {
        marketplace: 'lazada',
        eventType,
        shopId,
        ...(orderId ? { orderId } : {}),
        ...(rawStatus ? { rawStatus, status: mapLazadaStatus(rawStatus) } : {}),
        occurredAt: tsCheck.occurredAt,
        verifiedAt: tsCheck.verifiedAt,
      },
    }
  },

  normalizeOrderPayload(payload: unknown, defaultCurrency = 'SGD'): OrderNormalizationResult {
    if (!isRecord(payload)) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'Lazada order payload must be an object' }
    }
    const orderId = payload.order_id !== undefined ? String(payload.order_id).trim() : ''
    const shopId = payload.seller_id !== undefined ? String(payload.seller_id).trim() : ''
    const statuses = Array.isArray(payload.statuses) ? payload.statuses : []
    const rawStatus =
      typeof statuses[0] === 'string'
        ? statuses[0].trim()
        : typeof payload.status === 'string'
          ? payload.status.trim()
          : ''
    const currency = (typeof payload.currency === 'string' && payload.currency.trim()
      ? payload.currency.trim()
      : defaultCurrency
    ).toUpperCase()

    if (!orderId || !shopId || !rawStatus) {
      return {
        ok: false,
        code: 'INVALID_PAYLOAD',
        message: 'Lazada order requires order_id, seller_id, and statuses/status',
      }
    }

    const totalMoney = normalizeWebhookMoney(payload.price, currency)
    if (!totalMoney.ok) {
      return { ok: false, code: 'INVALID_MONEY', message: `Invalid Lazada price: ${totalMoney.message}` }
    }

    const createdMs = typeof payload.created_at === 'string' ? Date.parse(payload.created_at) : NaN
    const updatedMs =
      typeof payload.updated_at === 'string' ? Date.parse(payload.updated_at) : createdMs
    if (!Number.isFinite(createdMs) || !Number.isFinite(updatedMs)) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'Lazada order requires valid created_at timestamp' }
    }

    const rawItems = Array.isArray(payload.items) ? payload.items : []
    const items: NormalizedOrderLine[] = []
    for (const rawItem of rawItems) {
      if (!isRecord(rawItem)) {
        return { ok: false, code: 'INVALID_PAYLOAD', message: 'Lazada items entry must be an object' }
      }
      const sku = String(rawItem.sku ?? '').trim()
      const itemId = String(rawItem.order_item_id ?? rawItem.shop_sku ?? '').trim()
      const title = String(rawItem.name ?? '').trim()
      const qty = typeof rawItem.quantity === 'number' ? rawItem.quantity : 1
      if (!sku || !Number.isSafeInteger(qty) || qty <= 0) {
        return { ok: false, code: 'INVALID_PAYLOAD', message: 'Lazada item requires sku and positive integer quantity' }
      }
      const priceCheck = normalizeWebhookMoney(rawItem.paid_price ?? rawItem.item_price, currency)
      if (!priceCheck.ok) {
        return { ok: false, code: 'INVALID_MONEY', message: `Invalid Lazada item price: ${priceCheck.message}` }
      }
      items.push({
        sku,
        itemId,
        title,
        quantity: qty,
        unitPriceMinor: priceCheck.minorUnits,
        lineTotalMinor: priceCheck.minorUnits * qty,
      })
    }

    return {
      ok: true,
      order: {
        marketplace: 'lazada',
        shopId,
        orderId,
        status: mapLazadaStatus(rawStatus),
        rawStatus,
        currency,
        totalAmountMinor: totalMoney.minorUnits,
        createdAt: new Date(createdMs).toISOString(),
        updatedAt: new Date(updatedMs).toISOString(),
        items,
      },
    }
  },
}
