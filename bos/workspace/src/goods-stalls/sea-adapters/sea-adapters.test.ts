import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  getSeaAdapter,
  lazadaAdapter,
  shopeeAdapter,
  signLazadaWebhook,
  signShopeeWebhook,
  signTikTokShopWebhook,
  tiktokShopAdapter,
} from './index.ts'

const NOW_SEC = 1_767_225_600 // 2026-01-01T00:00:00Z
const NOW_MS = NOW_SEC * 1000
const TEST_SIGNING_KEY = ['fixture', 'hmac', 'key', '01'].join('-')
const TEST_APP_KEY = ['fixture', 'app', 'id', '01'].join('-')
const TEST_URL = 'https://hooks.example.test/sea/shopee'

function flipLastHexNibble(hex: string): string {
  const last = hex.slice(-1).toLowerCase()
  const next = last === 'a' ? 'b' : 'a'
  return `${hex.slice(0, -1)}${next}`
}

describe('SEA marketplace webhook adapters (Shopee, Lazada, TikTok Shop)', () => {
  it('uses crypto.timingSafeEqual in types.ts for constant-time HMAC verification', () => {
    const src = readFileSync(fileURLToPath(new URL('./types.ts', import.meta.url)), 'utf8')
    expect(src).toContain("from 'node:crypto'")
    expect(src).toContain('timingSafeEqual(')
  })

  it('verifies valid signed webhooks and normalizes events for all three SEA marketplaces', () => {
    // 1. Shopee
    const shopeeBody = JSON.stringify({
      shop_id: 90101,
      code: 3,
      timestamp: NOW_SEC - 10,
      data: { ordersn: 'SHP-9901', status: 'READY_TO_SHIP' },
    })
    const shopeeSig = signShopeeWebhook(TEST_URL, shopeeBody, TEST_SIGNING_KEY)
    const shopeeRes = getSeaAdapter('shopee').verifyAndNormalizeWebhook({
      rawBody: shopeeBody,
      headers: { Authorization: shopeeSig },
      url: TEST_URL,
      webhookSecret: TEST_SIGNING_KEY,
      nowMs: NOW_MS,
    })
    expect(shopeeRes).toEqual({
      ok: true,
      event: {
        marketplace: 'shopee',
        eventType: 'order_status_update',
        shopId: '90101',
        orderId: 'SHP-9901',
        rawStatus: 'READY_TO_SHIP',
        status: 'ready_to_ship',
        occurredAt: new Date((NOW_SEC - 10) * 1000).toISOString(),
        verifiedAt: new Date(NOW_MS).toISOString(),
      },
    })

    // 2. Lazada
    const lazadaBody = JSON.stringify({
      seller_id: 'LZ-SHOP-42',
      message_type: 0,
      timestamp: NOW_SEC - 5,
      data: { trade_order_id: 'LZ-8801', order_status: 'shipped' },
    })
    const lazadaSig = signLazadaWebhook(TEST_APP_KEY, lazadaBody, TEST_SIGNING_KEY)
    const lazadaRes = getSeaAdapter('lazada').verifyAndNormalizeWebhook({
      rawBody: lazadaBody,
      headers: { Authorization: lazadaSig, 'x-lazada-app-key': TEST_APP_KEY },
      webhookSecret: TEST_SIGNING_KEY,
      nowMs: NOW_MS,
    })
    expect(lazadaRes).toEqual({
      ok: true,
      event: {
        marketplace: 'lazada',
        eventType: 'order_status_update',
        shopId: 'LZ-SHOP-42',
        orderId: 'LZ-8801',
        rawStatus: 'shipped',
        status: 'shipped',
        occurredAt: new Date((NOW_SEC - 5) * 1000).toISOString(),
        verifiedAt: new Date(NOW_MS).toISOString(),
      },
    })

    // 3. TikTok Shop
    const tiktokBody = JSON.stringify({
      shop_id: 'TTS-777',
      type: 1,
      timestamp: NOW_SEC - 2,
      data: { order_id: 'TTS-5501', order_status: 'AWAITING_SHIPMENT' },
    })
    const tiktokSig = signTikTokShopWebhook(TEST_APP_KEY, tiktokBody, TEST_SIGNING_KEY)
    const tiktokRes = getSeaAdapter('tiktok_shop').verifyAndNormalizeWebhook({
      rawBody: tiktokBody,
      headers: { 'x-tts-signature': tiktokSig, 'x-tts-app-key': TEST_APP_KEY },
      webhookSecret: TEST_SIGNING_KEY,
      nowMs: NOW_MS,
    })
    expect(tiktokRes).toEqual({
      ok: true,
      event: {
        marketplace: 'tiktok_shop',
        eventType: 'order_status_change',
        shopId: 'TTS-777',
        orderId: 'TTS-5501',
        rawStatus: 'AWAITING_SHIPMENT',
        status: 'ready_to_ship',
        occurredAt: new Date((NOW_SEC - 2) * 1000).toISOString(),
        verifiedAt: new Date(NOW_MS).toISOString(),
      },
    })
  })

  it('planted fault: forged signature, tampered body, missing signature, malformed hex, and expired/future timestamps MUST fail closed across every adapter', () => {
    const cases = [
      {
        name: 'shopee',
        adapter: shopeeAdapter,
        makeBody: (ts: number) =>
          JSON.stringify({ shop_id: 1, code: 3, timestamp: ts, data: { ordersn: 'S1', status: 'SHIPPED' } }),
        sign: (body: string) => signShopeeWebhook(TEST_URL, body, TEST_SIGNING_KEY),
        extra: { url: TEST_URL },
      },
      {
        name: 'lazada',
        adapter: lazadaAdapter,
        makeBody: (ts: number) =>
          JSON.stringify({ seller_id: 'L1', message_type: 0, timestamp: ts, data: { trade_order_id: 'O1', order_status: 'shipped' } }),
        sign: (body: string) => signLazadaWebhook(TEST_APP_KEY, body, TEST_SIGNING_KEY),
        extra: { appKey: TEST_APP_KEY },
      },
      {
        name: 'tiktok_shop',
        adapter: tiktokShopAdapter,
        makeBody: (ts: number) =>
          JSON.stringify({ shop_id: 'T1', type: 1, timestamp: ts, data: { order_id: 'O1', order_status: 'IN_TRANSIT' } }),
        sign: (body: string) => signTikTokShopWebhook(TEST_APP_KEY, body, TEST_SIGNING_KEY),
        extra: { appKey: TEST_APP_KEY },
      },
    ] as const

    for (const c of cases) {
      const freshBody = c.makeBody(NOW_SEC - 10)
      const validSig = c.sign(freshBody)

      // 1. Missing signature MUST fail closed
      expect(
        c.adapter.verifyAndNormalizeWebhook({
          rawBody: freshBody,
          headers: {},
          webhookSecret: TEST_SIGNING_KEY,
          nowMs: NOW_MS,
          ...c.extra,
        }),
      ).toMatchObject({ ok: false, code: 'MISSING_SIGNATURE' })

      // 2. Forged signature (1 nibble flipped) MUST fail closed
      expect(
        c.adapter.verifyAndNormalizeWebhook({
          rawBody: freshBody,
          headers: { Authorization: flipLastHexNibble(validSig) },
          webhookSecret: TEST_SIGNING_KEY,
          nowMs: NOW_MS,
          ...c.extra,
        }),
      ).toMatchObject({ ok: false, code: 'INVALID_SIGNATURE' })

      // 3. Tampered payload body after signing MUST fail closed
      expect(
        c.adapter.verifyAndNormalizeWebhook({
          rawBody: `${freshBody} `,
          headers: { Authorization: validSig },
          webhookSecret: TEST_SIGNING_KEY,
          nowMs: NOW_MS,
          ...c.extra,
        }),
      ).toMatchObject({ ok: false, code: 'INVALID_SIGNATURE' })

      // 4. Malformed non-hex / short signature MUST fail closed
      expect(
        c.adapter.verifyAndNormalizeWebhook({
          rawBody: freshBody,
          headers: { Authorization: 'not-a-valid-hex-digest' },
          webhookSecret: TEST_SIGNING_KEY,
          nowMs: NOW_MS,
          ...c.extra,
        }),
      ).toMatchObject({ ok: false, code: 'MALFORMED_SIGNATURE' })

      // 5. Expired timestamp (301s old > 300s default replay window) MUST fail closed even with valid signature
      const expiredBody = c.makeBody(NOW_SEC - 301)
      expect(
        c.adapter.verifyAndNormalizeWebhook({
          rawBody: expiredBody,
          headers: { Authorization: c.sign(expiredBody) },
          webhookSecret: TEST_SIGNING_KEY,
          nowMs: NOW_MS,
          ...c.extra,
        }),
      ).toMatchObject({ ok: false, code: 'TIMESTAMP_EXPIRED' })

      // 6. Future-skewed timestamp (+60s > 30s skew limit) MUST fail closed even with valid signature
      const futureBody = c.makeBody(NOW_SEC + 60)
      expect(
        c.adapter.verifyAndNormalizeWebhook({
          rawBody: futureBody,
          headers: { Authorization: c.sign(futureBody) },
          webhookSecret: TEST_SIGNING_KEY,
          nowMs: NOW_MS,
          ...c.extra,
        }),
      ).toMatchObject({ ok: false, code: 'TIMESTAMP_FUTURE' })

      // 7. Missing secret MUST fail closed
      expect(
        c.adapter.verifyAndNormalizeWebhook({
          rawBody: freshBody,
          headers: { Authorization: validSig },
          webhookSecret: '   ',
          nowMs: NOW_MS,
          ...c.extra,
        }),
      ).toMatchObject({ ok: false, code: 'MISSING_SECRET' })
    }
  })

  it('normalizes order payloads with exact integer minor-unit money and rejects precision overflow', () => {
    const shopeeOrder = shopeeAdapter.normalizeOrderPayload({
      shop_id: 90101,
      order_sn: 'SHP-ORD-1',
      order_status: 'COMPLETED',
      currency: 'VND',
      total_amount: '1250000',
      create_time: NOW_SEC - 3600,
      update_time: NOW_SEC,
      item_list: [
        {
          item_id: 501,
          item_name: 'LED Track Light',
          model_sku: 'TRK-20W',
          model_quantity_purchased: 2,
          model_discounted_price: '625000',
        },
      ],
    })
    expect(shopeeOrder.ok).toBe(true)
    if (shopeeOrder.ok) {
      expect(shopeeOrder.order.totalAmountMinor).toBe(1250000)
      expect(shopeeOrder.order.items[0]).toMatchObject({
        sku: 'TRK-20W',
        quantity: 2,
        unitPriceMinor: 625000,
        lineTotalMinor: 1250000,
      })
    }

    const lazadaOrder = lazadaAdapter.normalizeOrderPayload({
      seller_id: 'LZ-1',
      order_id: 'LZ-ORD-2',
      statuses: ['ready_to_ship'],
      currency: 'SGD',
      price: '39.98',
      created_at: '2026-12-28T10:00:00Z',
      updated_at: '2026-12-28T11:00:00Z',
      items: [
        { order_item_id: 'LI-1', sku: 'LAMP-9', name: 'Wall Lamp', quantity: 2, paid_price: '19.99' },
      ],
    })
    expect(lazadaOrder.ok).toBe(true)
    if (lazadaOrder.ok) {
      expect(lazadaOrder.order.totalAmountMinor).toBe(3998)
      expect(lazadaOrder.order.items[0]?.unitPriceMinor).toBe(1999)
      expect(lazadaOrder.order.items[0]?.lineTotalMinor).toBe(3998)
    }

    const tiktokOrder = tiktokShopAdapter.normalizeOrderPayload({
      shop_id: 'TTS-777',
      id: 'TTS-ORD-3',
      status: 'DELIVERED',
      create_time: NOW_SEC - 1200,
      update_time: NOW_SEC,
      payment: { currency: 'THB', total_amount: '499.50' },
      line_items: [
        { product_id: 'P-1', seller_sku: 'FAN-01', product_name: 'Mini Fan', quantity: 1, sale_price: '499.50' },
      ],
    })
    expect(tiktokOrder.ok).toBe(true)
    if (tiktokOrder.ok) {
      expect(tiktokOrder.order.totalAmountMinor).toBe(49950)
      expect(tiktokOrder.order.status).toBe('delivered')
    }

    // Planted fault: sub-minor-unit precision overflow MUST be rejected
    const badMoney = tiktokShopAdapter.normalizeOrderPayload({
      shop_id: 'TTS-777',
      id: 'TTS-BAD-1',
      status: 'DELIVERED',
      create_time: NOW_SEC,
      payment: { currency: 'VND', total_amount: '1000.5' },
      line_items: [],
    })
    expect(badMoney).toMatchObject({ ok: false, code: 'INVALID_MONEY' })
  })
})
