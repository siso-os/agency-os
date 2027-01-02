// TikTok Shop Partner webhook verifier & order normalizer (zero live API keys).
// Signature spec: Authorization (or x-tts-signature) = hex(HMAC-SHA256(appSecret, `${appKey}${rawBody}`)).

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

const TIKTOK_STATUS_MAP: Readonly<Record<string, CanonicalOrderStatus>> = {
  UNPAID: 'pending_payment',
  ON_HOLD: 'paid',
  AWAITING_SHIPMENT: 'ready_to_ship',
  AWAITING_COLLECTION: 'ready_to_ship',
  PARTIALLY_SHIPPING: 'shipped',
  IN_TRANSIT: 'shipped',
  DELIVERED: 'delivered',
  COMPLETED: 'delivered',
  CANCELLED: 'cancelled',
}

const TIKTOK_EVENT_TYPE_MAP: Readonly<Record<number, string>> = {
  1: 'order_status_change',
  2: 'reverse_status_update',
  5: 'product_audit_update',
  11: 'cancellation_status_change',
}

export function mapTikTokShopStatus(rawStatus: string): CanonicalOrderStatus {
  return TIKTOK_STATUS_MAP[rawStatus.trim().toUpperCase()] ?? 'unknown'
}

/** Build the TikTok Shop Partner HMAC-SHA256 webhook signature. */
export function signTikTokShopWebhook(appKey: string, rawBody: string, appSecret: string): string {
  return computeHmacSha256Hex(appSecret, `${appKey}${rawBody}`)
}

export const tiktokShopAdapter: SeaMarketplaceAdapter = {
  marketplace: 'tiktok_shop',

  verifyAndNormalizeWebhook(request: WebhookVerificationRequest): WebhookVerificationResult {
    const secret = request.webhookSecret.trim()
    if (!secret) {
      return { ok: false, code: 'MISSING_SECRET', message: 'TikTok Shop webhook secret is required' }
    }
    const appKey = request.appKey?.trim() || readHeader(request.headers, 'x-tts-app-key')
    if (!appKey) {
      return { ok: false, code: 'MISSING_APP_KEY', message: 'TikTok Shop webhook verification requires appKey' }
    }
    const signature =
      readHeader(request.headers, 'authorization') ??
      readHeader(request.headers, 'x-tts-signature')
    if (!signature) {
      return { ok: false, code: 'MISSING_SIGNATURE', message: 'Missing TikTok Shop signature header' }
    }

    const sigCheck = verifyHmacSha256Hex(secret, `${appKey}${request.rawBody}`, signature)
    if (!sigCheck.ok) {
      return {
        ok: false,
        code: sigCheck.code,
        message:
          sigCheck.code === 'MALFORMED_SIGNATURE'
            ? 'TikTok Shop signature header is not a valid 64-char hex HMAC-SHA256 signature'
            : 'TikTok Shop webhook HMAC-SHA256 signature mismatch',
      }
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(request.rawBody)
    } catch {
      return { ok: false, code: 'INVALID_JSON', message: 'TikTok Shop webhook body is not valid JSON' }
    }
    if (!isRecord(parsed)) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'TikTok Shop webhook payload must be a JSON object' }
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

    const shopId = parsed.shop_id !== undefined ? String(parsed.shop_id).trim() : ''
    if (!shopId) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'TikTok Shop webhook payload missing shop_id' }
    }

    const typeCode = typeof parsed.type === 'number' ? parsed.type : -1
    const eventType = TIKTOK_EVENT_TYPE_MAP[typeCode] ?? `tiktok_type_${typeCode}`
    const data = isRecord(parsed.data) ? parsed.data : undefined
    const orderId =
      typeof data?.order_id === 'string' && data.order_id.trim()
        ? data.order_id.trim()
        : undefined
    const rawStatus =
      typeof data?.order_status === 'string' && data.order_status.trim()
        ? data.order_status.trim()
        : undefined

    return {
      ok: true,
      event: {
        marketplace: 'tiktok_shop',
        eventType,
        shopId,
        ...(orderId ? { orderId } : {}),
        ...(rawStatus ? { rawStatus, status: mapTikTokShopStatus(rawStatus) } : {}),
        occurredAt: tsCheck.occurredAt,
        verifiedAt: tsCheck.verifiedAt,
      },
    }
  },

  normalizeOrderPayload(payload: unknown, defaultCurrency = 'THB'): OrderNormalizationResult {
    if (!isRecord(payload)) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'TikTok Shop order payload must be an object' }
    }
    const orderId = typeof payload.id === 'string' ? payload.id.trim() : ''
    const shopId = payload.shop_id !== undefined ? String(payload.shop_id).trim() : ''
    const rawStatus = typeof payload.status === 'string' ? payload.status.trim() : ''
    const payment = isRecord(payload.payment) ? payload.payment : undefined
    const currency = (typeof payment?.currency === 'string' && payment.currency.trim()
      ? payment.currency.trim()
      : defaultCurrency
    ).toUpperCase()

    if (!orderId || !shopId || !rawStatus || !payment) {
      return {
        ok: false,
        code: 'INVALID_PAYLOAD',
        message: 'TikTok Shop order requires id, shop_id, status, and payment',
      }
    }

    const totalMoney = normalizeWebhookMoney(payment.total_amount, currency)
    if (!totalMoney.ok) {
      return { ok: false, code: 'INVALID_MONEY', message: `Invalid TikTok Shop total_amount: ${totalMoney.message}` }
    }

    const createSec = toUnixSeconds(payload.create_time)
    const updateSec = toUnixSeconds(payload.update_time) ?? createSec
    if (!createSec || !updateSec) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'TikTok Shop order requires valid create_time' }
    }

    const rawItems = Array.isArray(payload.line_items) ? payload.line_items : []
    const items: NormalizedOrderLine[] = []
    for (const rawItem of rawItems) {
      if (!isRecord(rawItem)) {
        return { ok: false, code: 'INVALID_PAYLOAD', message: 'TikTok Shop line_items entry must be an object' }
      }
      const sku = String(rawItem.seller_sku ?? rawItem.sku_id ?? '').trim()
      const itemId = String(rawItem.product_id ?? rawItem.id ?? '').trim()
      const title = String(rawItem.product_name ?? '').trim()
      const qty = typeof rawItem.quantity === 'number' ? rawItem.quantity : 1
      if (!sku || !Number.isSafeInteger(qty) || qty <= 0) {
        return { ok: false, code: 'INVALID_PAYLOAD', message: 'TikTok Shop line item requires seller_sku and positive integer quantity' }
      }
      const priceCheck = normalizeWebhookMoney(rawItem.sale_price ?? rawItem.original_price, currency)
      if (!priceCheck.ok) {
        return { ok: false, code: 'INVALID_MONEY', message: `Invalid TikTok Shop item price: ${priceCheck.message}` }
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
        marketplace: 'tiktok_shop',
        shopId,
        orderId,
        status: mapTikTokShopStatus(rawStatus),
        rawStatus,
        currency,
        totalAmountMinor: totalMoney.minorUnits,
        createdAt: new Date(createSec * 1000).toISOString(),
        updatedAt: new Date(updateSec * 1000).toISOString(),
        items,
      },
    }
  },
}
