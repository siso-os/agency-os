// origin: siso build. Compare carrier prices on an order before booking a parcel, through the existing carrier adapters
// and any mounted regional CountryPack carrier adapters (e.g. GHTK, Viettel Post).
// Every active carrier answers with its price + ETA or an explicit reason why it has no price; one failing carrier never blocks the others.
import type { CarrierFactoryInput } from '../base/country-pack.ts'
import type { World } from '../base/line.ts'
import type { ScopedSecrets } from '../base/server-kind.ts'
import type { Carrier } from '../base/model.ts'
import { sumOf } from '../order-rules/order.ts'
import { tillOf } from '../order-rules/pay.ts'
import {
  CARRIER_ALLOWED_HOSTS, assertCarrierBaseUrl, best, dayOf, normalizeCarrierAdapter,
  type Adapter, type Ask, type Offer, type Post, type Spot,
} from './carriers/adapter.ts'
import { easypost } from './carriers/easypost.ts'
import { ghn } from './carriers/ghn.ts'
import { collection } from './collection.ts'
import { placeOf } from './day.ts'
import type { CarrierQuoteAsk, CarrierQuoteOffer, CarrierQuoteResult } from './kinds.ts'
import { carriersOf, ownName } from './parcel.ts'

const DEFAULT_GRAMS = 500
const livePost: Post = (url, init) => fetch(url, init)

const MSG = {
  en: {
    noPrice: 'No price set for this carrier',
    noCreds: 'Carrier credentials not configured',
    noPack: 'Regional carrier adapter is not active',
    failed: 'Could not get a price from this carrier',
  },
  vi: {
    noPrice: 'Chưa đặt giá cho đơn vị này',
    noCreds: 'Chưa cấu hình kết nối cho đơn vị vận chuyển này',
    noPack: 'Chưa bật gói kết nối cho đơn vị vận chuyển này',
    failed: 'Không lấy được giá từ đơn vị vận chuyển này',
  },
} as const

export interface CompareOpts {
  grams?: number
  cod?: number
  to?: Partial<Spot>
  from?: Partial<Spot>
  adapters?: Partial<Record<string, Adapter>>
  /** Optional regional carrier adapter factories from the mounted CountryPack (country-neutral). */
  carrierFactories?: Readonly<Record<string, (input: CarrierFactoryInput) => Adapter>>
  secrets?: ScopedSecrets
  env?: (name: string) => string | undefined
  post?: Post
  /** Opt-in ONLY for offline local HTTP test servers (127.0.0.1 / localhost). Defaults to false. */
  allowLoopback?: boolean
  now?: () => number
}

const PACK_CARRIER_ENV: Readonly<Record<'ghtk' | 'vtp', { token: string; clientSource?: string }>> = {
  ghtk: { token: 'SHIP_GHTK_TOKEN', clientSource: 'SHIP_GHTK_CLIENT_SOURCE' },
  vtp: { token: 'SHIP_VTP_TOKEN' },
}

async function adapterFor(carrier: Carrier, opts: CompareOpts): Promise<{ adapter?: Adapter; missingPack?: boolean }> {
  if (opts.adapters?.[carrier.id]) return { adapter: normalizeCarrierAdapter(opts.adapters[carrier.id]!) }
  const post = opts.post ?? livePost
  const secrets = opts.secrets
  const allowLoopback = Boolean(opts.allowLoopback)
  if (carrier.by === 'ghn') {
    const token = (await secrets?.get(`carrier_${carrier.id}_token`)) ?? (await secrets?.get('ghn_token'))
    const shop = (await secrets?.get(`carrier_${carrier.id}_shop`)) ?? (await secrets?.get('ghn_shop'))
    const rawBase = (await secrets?.get(`carrier_${carrier.id}_base`)) ?? (await secrets?.get('ghn_base')) ?? undefined
    if (!token || !shop) return {}
    const base = rawBase ? assertCarrierBaseUrl(rawBase, { allowedHosts: CARRIER_ALLOWED_HOSTS.ghn, allowLoopback }) : undefined
    return { adapter: ghn({ token, shop, post, ...(base ? { base } : {}) }) }
  }
  if (carrier.by === 'easypost') {
    const key = (await secrets?.get(`carrier_${carrier.id}_key`)) ?? (await secrets?.get('easypost_key'))
    const rawBase = (await secrets?.get(`carrier_${carrier.id}_base`)) ?? (await secrets?.get('easypost_base')) ?? undefined
    if (!key) return {}
    const base = rawBase ? assertCarrierBaseUrl(rawBase, { allowedHosts: CARRIER_ALLOWED_HOSTS.easypost, allowLoopback }) : undefined
    return { adapter: easypost({ key, post, ...(base ? { base } : {}), ...(opts.now ? { now: opts.now } : {}) }) }
  }
  if (carrier.by === 'ghtk' || carrier.by === 'vtp') {
    const factory = opts.carrierFactories?.[carrier.by]
    if (!factory) return { missingPack: true }
    const envKeys = PACK_CARRIER_ENV[carrier.by]
    const token =
      (await secrets?.get(`carrier_${carrier.id}_token`)) ??
      (await secrets?.get(`${carrier.by}_token`)) ??
      opts.env?.(envKeys.token)?.trim() ??
      undefined
    if (!token) return {}
    const clientSource = envKeys.clientSource
      ? (await secrets?.get(`carrier_${carrier.id}_client_source`)) ??
        (await secrets?.get(`${carrier.by}_client_source`)) ??
        opts.env?.(envKeys.clientSource)?.trim() ??
        undefined
      : undefined
    const rawBase =
      (await secrets?.get(`carrier_${carrier.id}_base`)) ??
      (await secrets?.get(`${carrier.by}_base`)) ??
      undefined
    const baseUrl = rawBase
      ? assertCarrierBaseUrl(rawBase, { allowedHosts: CARRIER_ALLOWED_HOSTS[carrier.by], allowLoopback })
      : undefined
    const adapter = factory({
      token,
      ...(clientSource ? { clientSource } : {}),
      ...(baseUrl ? { baseUrl } : {}),
      ...(allowLoopback ? { allowLoopback: true } : {}),
      post,
    })
    return { adapter: normalizeCarrierAdapter(adapter) }
  }
  return {}
}

/** Query every active carrier for a price quote on an order before booking a parcel. */
export async function compareCarriers(world: Pick<World, 'all' | 'one'>, orderId: string, opts: CompareOpts = {}): Promise<CarrierQuoteResult | undefined> {
  const order = world.one('order', orderId)
  if (!order) return undefined
  const house = world.one('house', 'house')
  const lang = house?.lang ?? 'en'
  const say = MSG[lang]
  const now = opts.now ?? Date.now
  const active = carriersOf(house).filter((one) => !one.off)
  const owes = tillOf(world).order(order).owes
  const due = collection(order, owes, opts.cod)
  const grams = typeof opts.grams === 'number' && Number.isFinite(opts.grams) && opts.grams > 0 ? Math.round(opts.grams) : DEFAULT_GRAMS

  const to: Spot = {
    name: opts.to?.name?.trim() || order.to?.name || order.who,
    place: opts.to?.place?.trim() || placeOf(order),
    ...(opts.to?.phone || order.to?.phone || order.placed?.phone ? { phone: opts.to?.phone || order.to?.phone || order.placed?.phone } : {}),
    ...(opts.to?.code ? { code: opts.to.code } : {}),
    ...(opts.to?.city ? { city: opts.to.city } : {}),
    ...(opts.to?.state ? { state: opts.to.state } : {}),
    ...(opts.to?.zip ? { zip: opts.to.zip } : {}),
    ...(opts.to?.country ? { country: opts.to.country } : {}),
  }
  const from: Spot = {
    name: opts.from?.name?.trim() || house?.name || '',
    place: opts.from?.place?.trim() || house?.name || '',
    ...(opts.from?.phone ? { phone: opts.from.phone } : {}),
    ...(opts.from?.code ? { code: opts.from.code } : {}),
    ...(opts.from?.city ? { city: opts.from.city } : {}),
    ...(opts.from?.state ? { state: opts.from.state } : {}),
    ...(opts.from?.zip ? { zip: opts.from.zip } : {}),
    ...(opts.from?.country ? { country: opts.from.country } : {}),
  }
  const ask: Ask = {
    number: order.number,
    to,
    from,
    cod: due.cod,
    worth: sumOf(order).all,
    currency: order.currency,
    grams,
    lines: order.lines.map((line) => ({ words: line.words, count: line.count })),
  }

  const raw: Array<{ carrier: Carrier; offer: Offer }> = await Promise.all(active.map(async (carrier) => {
    if (carrier.by === 'ghn' || carrier.by === 'easypost' || carrier.by === 'ghtk' || carrier.by === 'vtp' || opts.adapters?.[carrier.id]) {
      try {
        const resolved = await adapterFor(carrier, opts)
        if (resolved.missingPack) return { carrier, offer: { id: carrier.id, wrong: say.noPack } }
        if (!resolved.adapter) return { carrier, offer: { id: carrier.id, wrong: say.noCreds } }
        const price = await resolved.adapter.price(ask)
        return { carrier, offer: { id: carrier.id, price } }
      } catch (error) {
        const wrong = error instanceof Error && error.message.trim() ? error.message.trim() : say.failed
        return { carrier, offer: { id: carrier.id, wrong } }
      }
    }
    if (typeof carrier.price === 'number' && Number.isSafeInteger(carrier.price) && carrier.price >= 0) {
      const by = carrier.days > 0 ? dayOf(now() + carrier.days * 86_400_000) : undefined
      return { carrier, offer: { id: carrier.id, price: { cents: carrier.price, currency: order.currency, ...(by ? { by } : {}) } } }
    }
    return { carrier, offer: { id: carrier.id, wrong: say.noPrice } }
  }))

  const ranked = best(raw.map((one) => one.offer))
  const offers: CarrierQuoteOffer[] = raw.map(({ carrier, offer }) => ({
    id: carrier.id,
    name: carrier.id === 'own' ? ownName(lang, carrier.name) : carrier.name,
    by: carrier.by,
    ...(offer.price ? { price: offer.price } : {}),
    ...(offer.wrong ? { wrong: offer.wrong } : {}),
    cheapest: ranked.cheapest.has(carrier.id),
    soonest: ranked.soonest.has(carrier.id),
  }))

  return { order: order.id, currency: order.currency, offers }
}

/** Parse untrusted request body into a CarrierQuoteAsk. */
export function parseQuoteAsk(body: Record<string, unknown>): CarrierQuoteAsk | undefined {
  const order = typeof body.order === 'string' ? body.order.trim() : ''
  if (!order) return undefined
  const grams = typeof body.grams === 'number' && Number.isFinite(body.grams) && body.grams > 0 ? Math.round(body.grams) : undefined
  const cod = typeof body.cod === 'number' && Number.isSafeInteger(body.cod) && body.cod >= 0 ? body.cod : undefined
  const spotOf = (raw: unknown): CarrierQuoteAsk['to'] => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
    const obj = raw as Record<string, unknown>
    const str = (k: string) => (typeof obj[k] === 'string' && obj[k].trim() ? obj[k].trim() : undefined)
    return {
      ...(str('name') ? { name: str('name') } : {}),
      ...(str('phone') ? { phone: str('phone') } : {}),
      ...(str('place') ? { place: str('place') } : {}),
      ...(str('code') ? { code: str('code') } : {}),
      ...(str('city') ? { city: str('city') } : {}),
      ...(str('state') ? { state: str('state') } : {}),
      ...(str('zip') ? { zip: str('zip') } : {}),
      ...(str('country') ? { country: str('country') } : {}),
    }
  }
  const to = spotOf(body.to), from = spotOf(body.from)
  return { order, ...(grams !== undefined ? { grams } : {}), ...(cod !== undefined ? { cod } : {}), ...(to ? { to } : {}), ...(from ? { from } : {}) }
}
