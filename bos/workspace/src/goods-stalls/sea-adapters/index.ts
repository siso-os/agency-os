// Public barrel for SEA marketplace webhook & order adapters (Shopee, Lazada, TikTok Shop).

import { lazadaAdapter } from './lazada.ts'
import { shopeeAdapter } from './shopee.ts'
import { tiktokShopAdapter } from './tiktok-shop.ts'
import type { SeaMarketplace, SeaMarketplaceAdapter } from './types.ts'

export {
  DEFAULT_MAX_FUTURE_SKEW_SEC,
  DEFAULT_REPLAY_WINDOW_SEC,
  computeHmacSha256Hex,
  normalizeWebhookMoney,
  validateReplayTimestamp,
  verifyHmacSha256Hex,
  type CanonicalOrderStatus,
  type NormalizedMarketplaceOrder,
  type NormalizedOrderLine,
  type NormalizedWebhookEvent,
  type OrderNormalizationResult,
  type SeaMarketplace,
  type SeaMarketplaceAdapter,
  type WebhookErrorCode,
  type WebhookVerificationRequest,
  type WebhookVerificationResult,
} from './types.ts'

export { mapShopeeStatus, shopeeAdapter, signShopeeWebhook } from './shopee.ts'
export { lazadaAdapter, mapLazadaStatus, signLazadaWebhook } from './lazada.ts'
export { mapTikTokShopStatus, signTikTokShopWebhook, tiktokShopAdapter } from './tiktok-shop.ts'

export const SEA_ADAPTERS: Readonly<Record<SeaMarketplace, SeaMarketplaceAdapter>> = {
  shopee: shopeeAdapter,
  lazada: lazadaAdapter,
  tiktok_shop: tiktokShopAdapter,
}

export function getSeaAdapter(marketplace: SeaMarketplace): SeaMarketplaceAdapter {
  return SEA_ADAPTERS[marketplace]
}
