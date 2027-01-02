// Shopee Open Platform webhook verifier & order normalizer (zero live API keys).
// Signature spec: Authorization header = hex(HMAC-SHA256(partnerKey, `${callbackUrl}|${rawBody}`)).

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

const SHOPEE_STATUS_MAP: Readonly<Record<string, CanonicalOrderStatus>> = {
  UNPAID: 'pending_payment',
  READY_TO_SHIP: 'ready_to_ship',
  PROCESSED: 'ready_to_ship',
  RETRY_SHIP: 'ready_to_ship',
  SHIPPED: 'shipped',
  TO_CONFIRM_RECEIVE: 'shipped',
  COMPLETED: 'delivered',
  IN_CANCEL: 'cancelled',
  CANCELLED: 'cancelled',
  TO_RETURN: 'returned',
}

const SHOPEE_EVENT_CODE_MAP: Readonly<Record<number, string>> = {
  0: 'shop_authorization_updated',
  3: 'order_status_update',
  4: 'order_tracking_update',
  5: 'item_promotion_update',
  15: 'order_return_update',
}

export function mapShopeeStatus(rawStatus: string): CanonicalOrderStatus {
  return SHOPEE_STATUS_MAP[rawStatus.trim().toUpperCase()] ?? 'unknown'
}

/** Build the Shopee Push Mechanism HMAC-SHA256 signature for a callback URL and raw body. */
export function signShopeeWebhook(url: string, rawBody: string, partnerKey: string): string {
  return computeHmacSha256Hex(partnerKey, `${url}|${rawBody}`)
}

export const shopeeAdapter: SeaMarketplaceAdapter = {
  marketplace: 'shopee',

  verifyAndNormalizeWebhook(request: WebhookVerificationRequest): WebhookVerificationResult {
    const secret = request.webhookSecret.trim()
    if (!secret) {
      return { ok: false, code: 'MISSING_SECRET', message: 'Shopee webhook secret is required' }
    }
    const url = request.url?.trim()
    if (!url) {
      return { ok: false, code: 'MISSING_URL', message: 'Shopee webhook verification requires callback URL' }
    }
    const signature = readHeader(request.headers, 'authorization')
    if (!signature) {
      return { ok: false, code: 'MISSING_SIGNATURE', message: 'Missing Shopee Authorization signature header' }
    }

    const sigCheck = verifyHmacSha256Hex(secret, `${url}|${request.rawBody}`, signature)
    if (!sigCheck.ok) {
      return {
        ok: false,
        code: sigCheck.code,
        message:
          sigCheck.code === 'MALFORMED_SIGNATURE'
            ? 'Shopee Authorization header is not a valid 64-char hex HMAC-SHA256 signature'
            : 'Shopee webhook HMAC-SHA256 signature mismatch',
      }
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(request.rawBody)
    } catch {
      return { ok: false, code: 'INVALID_JSON', message: 'Shopee webhook body is not valid JSON' }
    }
    if (!isRecord(parsed)) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'Shopee webhook payload must be a JSON object' }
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
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'Shopee webhook payload missing shop_id' }
    }

    const eventCode = typeof parsed.code === 'number' ? parsed.code : -1
    const eventType = SHOPEE_EVENT_CODE_MAP[eventCode] ?? `shopee_code_${eventCode}`
    const data = isRecord(parsed.data) ? parsed.data : undefined
    const orderId = typeof data?.ordersn === 'string' && data.ordersn.trim() ? data.ordersn.trim() : undefined
    const rawStatus = typeof data?.status === 'string' && data.status.trim() ? data.status.trim() : undefined

    return {
      ok: true,
      event: {
        marketplace: 'shopee',
        eventType,
        shopId,
        ...(orderId ? { orderId } : {}),
        ...(rawStatus ? { rawStatus, status: mapShopeeStatus(rawStatus) } : {}),
        occurredAt: tsCheck.occurredAt,
        verifiedAt: tsCheck.verifiedAt,
      },
    }
  },

  normalizeOrderPayload(payload: unknown, defaultCurrency = 'VND'): OrderNormalizationResult {
    if (!isRecord(payload)) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'Shopee order payload must be an object' }
    }
    const orderId = typeof payload.order_sn === 'string' ? payload.order_sn.trim() : ''
    const shopId = payload.shop_id !== undefined ? String(payload.shop_id).trim() : ''
    const rawStatus = typeof payload.order_status === 'string' ? payload.order_status.trim() : ''
    const currency = (typeof payload.currency === 'string' && payload.currency.trim()
      ? payload.currency.trim()
      : defaultCurrency
    ).toUpperCase()

    if (!orderId || !shopId || !rawStatus) {
      return {
        ok: false,
        code: 'INVALID_PAYLOAD',
        message: 'Shopee order requires order_sn, shop_id, and order_status',
      }
    }

    const totalMoney = normalizeWebhookMoney(payload.total_amount, currency)
    if (!totalMoney.ok) {
      return { ok: false, code: 'INVALID_MONEY', message: `Invalid Shopee total_amount: ${totalMoney.message}` }
    }

    const createSec = toUnixSeconds(payload.create_time)
    const updateSec = toUnixSeconds(payload.update_time) ?? createSec
    if (!createSec || !updateSec) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'Shopee order requires valid create_time' }
    }

    const rawItems = Array.isArray(payload.item_list) ? payload.item_list : []
    const items: NormalizedOrderLine[] = []
    for (const rawItem of rawItems) {
      if (!isRecord(rawItem)) {
        return { ok: false, code: 'INVALID_PAYLOAD', message: 'Shopee item_list entry must be an object' }
      }
      const sku = String(rawItem.model_sku ?? rawItem.item_sku ?? '').trim()
      const itemId = String(rawItem.item_id ?? '').trim()
      const title = String(rawItem.item_name ?? '').trim()
      const qty = typeof rawItem.model_quantity_purchased === 'number' ? rawItem.model_quantity_purchased : NaN
      if (!sku || !Number.isSafeInteger(qty) || qty <= 0) {
        return { ok: false, code: 'INVALID_PAYLOAD', message: 'Shopee item requires sku and positive integer quantity' }
      }
      const priceCheck = normalizeWebhookMoney(
        rawItem.model_discounted_price ?? rawItem.model_original_price,
        currency,
      )
      if (!priceCheck.ok) {
        return { ok: false, code: 'INVALID_MONEY', message: `Invalid Shopee item price: ${priceCheck.message}` }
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
        marketplace: 'shopee',
        shopId,
        orderId,
        status: mapShopeeStatus(rawStatus),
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
