// origin: siso build. What a Haravan shop says, in our words, and what we say back. No state in here: whose order is whose is kept by the web shop's own desk.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { Refused, Unsure, type Outway, type Theirs } from '../../src/goods-stalls/stalls.ts'
import { StorefrontWebhookError, type InboundOrderLine, type InboundWebhookEvent } from '../../src/storefront-webhooks/index.ts'

export const API = 'https://apis.haravan.com/com'
/** Haravan itself, or a stand-in on this machine. Nothing else ever sees the token. */
export const API_SHAPE = /^(?:https:\/\/(?:[a-z0-9-]+\.)*haravan\.com|http:\/\/127\.0\.0\.1:\d{2,5})(?:\/[\w./-]*)?$/i
export const SINCE_SHAPE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/

export type Thing = Record<string, any>
const text = (value: unknown, most = 200) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim().slice(0, most) : '')
const wrong = (why: string) => new StorefrontWebhookError('WEBHOOK_PAYLOAD_INVALID', why)
/** Whole đồng, as a figure or as they write it ("30000.0000"). Anything else is no sum we can stand for. */
const dong = (value: unknown) => { const n = typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN; return Number.isSafeInteger(n) && n >= 0 ? n : NaN }
const momentOf = (value: unknown) => { const at = typeof value === 'string' ? Date.parse(value) : NaN; return Number.isFinite(at) ? at : undefined }

/** Did whoever knows the secret send exactly these bytes? */
export function sealed(secret: string, seal: string | null, raw: Uint8Array): boolean {
  if (!secret || !seal) return false
  const mine = createHmac('sha256', secret).update(raw).digest(), theirs = Buffer.from(seal, 'base64')
  return theirs.length === mine.length && timingSafeEqual(theirs, mine)
}

const linesIn = (all: unknown): InboundOrderLine[] => (Array.isArray(all) ? all : []).map((one: Thing) => {
  const of: Thing = one?.line_item ?? one ?? {}, n = Number(one?.quantity)
  if (!Number.isSafeInteger(n) || n < 1) throw wrong('A line without a number.')
  // What has no code over there is named by its title: nobody finds it here, and staff hears which one it was.
  return { sku: text(of.sku, 100) || text(of.title, 100) || '?', quantity: BigInt(n) }
})

const WORDS = {
  en: { paid: 'paid', partly: 'partly paid', open: 'not paid', on: 'On Haravan', look: 'Look there again before you collect money.', now: 'Now on Haravan', ship: 'The buyer pays for the way on Haravan: {n}, not in this order yet.', said: 'The buyer says', code: 'Discount code' },
  vi: { paid: 'đã thanh toán', partly: 'mới thanh toán một phần', open: 'chưa thanh toán', on: 'Trên Haravan', look: 'Xem lại trên đó trước khi thu tiền.', now: 'Trên Haravan bây giờ', ship: 'Phí giao khách trả trên Haravan: {n}, chưa có trong đơn này.', said: 'Khách dặn', code: 'Mã giảm giá' },
}
const shipOf = (one: Thing) => (Array.isArray(one.shipping_lines) ? one.shipping_lines : []).reduce((n: number, each: Thing) => n + dong(each?.price ?? 0), 0)
/** What the buyer paid for the goods: a price for each code and what comes off the whole. The way there is no part of it. Null: it does not add up, and nobody guesses. */
function paidFor(one: Thing, codes: string): InboundWebhookEvent['paid'] {
  const each = new Map<string, number>(), counts = new Map<string, number>(); let full = 0, cuts = 0
  for (const line of (Array.isArray(one.line_items) ? one.line_items : []) as Thing[]) {
    const [{ sku }] = linesIn([line]) as [InboundOrderLine], price = dong(line.price), n = Number(line.quantity), cut = dong(line.total_discount ?? 0)
    // A code that stands there twice costs the most of the two here. What it was cheaper comes off the whole.
    each.set(sku, Math.max(each.get(sku) ?? 0, cut <= price * n && cut % n === 0 ? price - cut / n : price)); counts.set(sku, (counts.get(sku) ?? 0) + n); full += price * n; cuts += cut
  }
  const said = one.total_discounts ?? undefined, off = said === undefined ? cuts : dong(said), all = one.total_price === null || one.total_price === undefined ? full - off : dong(one.total_price) - shipOf(one)
  const less = [...each].reduce((n, [sku, price]) => n + price * counts.get(sku)!, 0) - all
  if (![all, less].every((n) => Number.isSafeInteger(n) && n >= 0) || all > full - cuts || (said !== undefined && all !== full - off)) return null
  return { each: Object.fromEntries(each), ...(less ? { off: { cents: less, code: `Haravan ${codes}`.trim().slice(0, 40) } } : {}) }
}
/** One order as Haravan has it, as an event of ours. Nothing: there is nothing to do about it. `since`: older ones were taken by whoever sold here before. */
export function eventOf(said: unknown, { topic = '', since, lang = 'vi' }: { topic?: string; since: number; lang?: string }): InboundWebhookEvent | null {
  if (!said || typeof said !== 'object') throw wrong('No order.')
  const one = said as Thing, alone = topic.startsWith('refunds/') && one.order_id !== undefined, id = text(alone ? one.order_id : one.id, 60)
  if (!/^\d+$/.test(id)) throw wrong('An order without its number.')
  const refunds: Thing[] = alone ? [one] : Array.isArray(one.refunds) ? one.refunds : [], made = momentOf(one.created_at), gone = momentOf(one.cancelled_at)
  const eventType = gone !== undefined || topic === 'orders/cancelled' ? 'order_cancelled' as const : refunds.length ? 'order_refunded' as const : 'order_created' as const
  if (made === undefined) throw wrong('An order without its day.')
  if (eventType === 'order_created' && made < since) return null
  const back = eventType === 'order_refunded' ? linesIn(refunds.flatMap((each) => each.refund_line_items ?? [])) : [], lines = back.length ? back : linesIn(one.line_items)
  if (!lines.length) { if (eventType === 'order_created') throw wrong('An order of nothing.'); lines.push({ sku: '?', quantity: 1n }) }
  // The same news has the same name, under whichever topic and however often it comes.
  const same = createHash('sha256').update(JSON.stringify([lines.map(({ sku, quantity }) => [sku, String(quantity)]), refunds.map((each) => text(each.id))])).digest('hex').slice(0, 24)
  const { customer = {}, shipping_address: ship, billing_address: bill } = one, at: Thing = ship ?? bill ?? customer?.default_address ?? {}, t = WORDS[lang === 'vi' ? 'vi' : 'en']
  const name = text(at.name, 80) || [customer?.first_name, customer?.last_name].map((each) => text(each, 40)).filter(Boolean).join(' '), phone = text(at.phone, 24) || text(customer?.phone, 24), email = text(customer?.email ?? one.email, 120)
  const address = [at.address1, at.ward, at.district, at.province].map((each) => text(each, 100)).filter(Boolean).join(', ').slice(0, 200), total = Number(one.total_price)
  const paid = one.financial_status === 'paid' ? t.paid : one.financial_status === 'partially_paid' ? t.partly : t.open, codes = (Array.isArray(one.discount_codes) ? one.discount_codes : []).map((each: Thing) => text(each?.code, 40)).filter(Boolean).join(', ')
  const dongs = (n: number) => `${n.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB')} ${text(one.currency, 3) || 'VND'}`, fare = shipOf(one), money = [Number.isFinite(total) ? dongs(total) : '', paid].filter(Boolean).join(', '), created = eventType === 'order_created'
  const about = [`Haravan ${text(one.name, 40) || id}`, ...(alone ? [] : [`${t.on}: ${[money, text(one.gateway, 60)].filter(Boolean).join(', ')}. ${t.look}`]), fare > 0 && t.ship.replace('{n}', dongs(fare)), codes && `${t.code}: ${codes}`, text(one.note, 500) && `${t.said}: ${text(one.note, 500)}`].filter(Boolean).join('\n')
  return { eventId: `${id}:${eventType}:${same}${created ? `:${paid === t.paid ? 'paid' : paid === t.partly ? 'partly' : 'open'}:${text(one.total_price, 20)}` : ''}`, channelId: 'haravan', eventType, orderId: id, occurredAtMs: eventType === 'order_cancelled' ? gone ?? made : made, lines, about,
    ...(created ? { paid: paidFor(one, codes), news: { at: momentOf(one.updated_at) ?? made, sum: text(one.total_price, 20), words: `${t.now}: ${money}.` } } : {}), ...(name || phone ? { buyer: { name, ...(phone ? { phone } : {}), ...(email ? { email } : {}), ...(address ? { address } : {}) } } : {}) }
}

/** What came in at our door: null when it is genuine and none of our business. */
export function readSaid(headers: Headers, raw: Uint8Array, keys: { secret: string; since: string } | null, lang?: string): InboundWebhookEvent | null {
  if (!keys || !sealed(keys.secret, headers.get('x-haravan-hmacsha256'), raw)) throw new StorefrontWebhookError('WEBHOOK_SIGNATURE_INVALID', 'Not sealed by this Haravan shop.')
  const topic = headers.get('x-haravan-topic') ?? ''; if (!/^(?:orders|refunds)\//.test(topic) || topic === 'orders/delete') return null
  let said: unknown; try { said = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)) } catch { throw wrong('No JSON.') }
  return eventOf(said, { topic, since: sinceOf(keys.since), lang })
}
/** Without a day nothing old is let in: a day nobody can read is one that never comes. */
export const sinceOf = (typed: string | undefined) => momentOf(typed) ?? Infinity

export type Ask = (path: string, init: { method?: string; body?: unknown; signal: AbortSignal }) => Promise<Thing>
/** Asks Haravan one thing. A clear no is `Refused`; whatever may have arrived all the same is `Unsure`. */
export function askerOf({ token, api = API, fetch: way = globalThis.fetch }: { token?: string; api?: string; fetch?: typeof fetch }): Ask {
  return async (path, { method = 'GET', body, signal }) => {
    if (!token || !API_SHAPE.test(api)) throw new Refused('Haravan is not set up.')
    let got: Response
    try { got = await way(`${api.replace(/\/$/, '')}${path}`, { method, redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]), headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }) } catch { throw new Unsure('Haravan did not answer.') }
    if (got.status === 429) { const said = got.headers.get('retry-after') ?? '', until = Number(said) * 1000 || Date.parse(said) - Date.now(); throw new Unsure('Haravan: 429', Math.min(3_600_000, Math.max(1_000, until || 60_000))) }
    if (got.status >= 500) throw new Unsure(`Haravan: ${got.status}`)
    if (!got.ok) throw new Refused(`Haravan: ${got.status}`)
    return (await got.json().catch(() => ({}))) ?? {}
  }
}

/** Sets the number and the price of what stands there already, by its code. It never makes, hides or publishes a product. */
export function haravanWay(open: () => Promise<{ ask: Ask; location: string }>): Outway {
  const find = async (ask: Ask, code: string, signal: AbortSignal) => { const { products } = await ask(`/products.json?sku=${encodeURIComponent(code)}`, { signal }), all = (Array.isArray(products) ? products : []).flatMap((one: Thing) => one.variants ?? []).filter((one: Thing) => one.sku === code); if (all.length > 1) throw new Refused(`Two products there have the code ${code}.`); return all[0] as Thing | undefined }
  const change = async ({ code, currency, cents, n }: { code: string; currency: string; cents?: number; n?: number | null }, signal: AbortSignal) => {
    if (currency !== 'VND') throw new Refused('Haravan counts in đồng.')
    const { ask, location } = await open(), one = await find(ask, code, signal); if (!one) throw new Refused(`Haravan has no ${code}.`)
    // What is left first: selling what is gone is worse than an old price for a moment.
    if (n !== undefined && n !== null) { if (!/^\d+$/.test(location)) throw new Refused('Which place counts the goods is not set.'); await ask('/inventories/adjustorset.json', { method: 'POST', signal, body: { location_id: Number(location), type: 'set', reason: 'correction', line_items: [{ product_variant_id: Number(one.id), quantity: Math.max(0, Math.floor(n)) }] } }) }
    if (cents !== undefined && Number(one.price) !== cents) await ask(`/variants/${encodeURIComponent(String(one.id))}.json`, { method: 'PUT', signal, body: { variant: { id: Number(one.id), price: cents } } })
  }
  return {
    id: 'shop', name: ['Haravan', 'Haravan'],
    send: ({ code, currency, cents, n }, signal) => change({ code, currency, cents, n }, signal),
    sendFields: ({ code, currency, cents, n }, signal) => change({ code, currency, cents, n }, signal),
    async readBack(code, signal): Promise<Theirs | null> { const one = await find((await open()).ask, code, signal); return one ? { n: one.inventory_quantity === null || one.inventory_quantity === undefined ? null : Number(one.inventory_quantity), cents: Math.round(Number(one.price)) } : null },
  }
}

const PAGE = 50, MOST_PAGES = 20, WINDOW = 7 * 86_400_000
/** The orders that changed there lately: what was sent while nobody listened here. */
export async function* lately(ask: Ask, since: number, signal: AbortSignal, now = Date.now()): AsyncGenerator<Thing> {
  const from = Math.max(since, now - WINDOW); if (from > now) return
  for (let page = 1; page <= MOST_PAGES; page += 1) {
    const { orders } = await ask(`/orders.json?${new URLSearchParams({ status: 'any', order: 'updated_at asc', updated_at_min: new Date(from).toISOString(), limit: String(PAGE), page: String(page) })}`, { signal }), all: Thing[] = Array.isArray(orders) ? orders : []
    yield* all; if (all.length < PAGE) return
  }
  // The job goes wrong with this, and the watch tells the owners: these are not fetched, and nobody else would say so.
  throw new Error(`More than a thousand Haravan orders changed in a week: not all of them were looked at. Compare the newest ones there with the orders here.`)
}

export interface HaravanProductPhoto {
  key: string
  productId: number
  variantId: number | null
  sku: string
  productTitle: string
  variantTitle: string
  src: string
  position: number
  imageId: number | null
}

export interface HaravanPhotoFault {
  kind: 'rate_limited' | 'unreachable' | 'unconfigured' | 'refused'
  waitMs?: number
  status?: number
  message: { en: string; vi: string }
}

export interface HaravanProductsResult {
  photos: HaravanProductPhoto[]
  pagesRead: number
  nextPage: number
  complete: boolean
  truncated: boolean
  fault?: HaravanPhotoFault
}

const PHOTO_MOST_PAGES = 100
const httpUrl = (value: unknown): string => {
  if (typeof value !== 'string') return ''
  const raw = value.trim()
  if (!raw || !URL.canParse(raw)) return ''
  const url = new URL(raw)
  return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password ? url.href : ''
}

/** Extract variant-linked product photos from Haravan `/products.json` payloads using the same SKU/variant link used for stock and price. */
export function photosOfProducts(products: unknown[]): HaravanProductPhoto[] {
  const out: HaravanProductPhoto[] = []
  const seen = new Set<string>()
  for (const raw of products) {
    if (!raw || typeof raw !== 'object') continue
    const product = raw as Thing
    const productId = Number(product.id)
    if (!Number.isSafeInteger(productId) || productId <= 0) continue
    const productTitle = text(product.title, 200)
    const rawImages: Thing[] = Array.isArray(product.images) ? product.images.filter((each: unknown): each is Thing => !!each && typeof each === 'object') : []
    const images = [...rawImages].sort((a, z) => (Number(a.position) || 0) - (Number(z.position) || 0))
    const imageById = new Map<number, Thing>()
    for (const img of images) {
      const id = Number(img.id)
      if (Number.isSafeInteger(id) && id > 0) imageById.set(id, img)
    }
    const primary = product.image && typeof product.image === 'object' ? (product.image as Thing) : undefined
    const fallbackImages = images.length ? images : primary ? [primary] : []

    const variants: Thing[] = Array.isArray(product.variants) ? product.variants.filter((each: unknown): each is Thing => !!each && typeof each === 'object') : []
    for (const variant of variants) {
      const sku = text(variant.sku, 100)
      if (!sku) continue
      const variantId = Number.isSafeInteger(Number(variant.id)) && Number(variant.id) > 0 ? Number(variant.id) : null
      const variantTitle = text(variant.title, 120)
      const linked = variantId !== null
        ? images.filter((img) => Array.isArray(img.variant_ids) && img.variant_ids.some((id: unknown) => Number(id) === variantId))
        : []
      const byVariantImageId = variant.image_id !== undefined && variant.image_id !== null ? imageById.get(Number(variant.image_id)) : undefined
      const chosen = linked.length ? linked : byVariantImageId ? [byVariantImageId] : fallbackImages
      for (let i = 0; i < chosen.length; i += 1) {
        const img = chosen[i]!
        const src = httpUrl(img.src)
        if (!src) continue
        const dedupe = `${sku}\0${src}`
        if (seen.has(dedupe)) continue
        seen.add(dedupe)
        const imageId = Number.isSafeInteger(Number(img.id)) && Number(img.id) > 0 ? Number(img.id) : null
        out.push({
          key: `${productId}:${variantId ?? 0}:${imageId ?? i}:${sku}`,
          productId,
          variantId,
          sku,
          productTitle,
          variantTitle,
          src,
          position: Number(img.position) || i + 1,
          imageId,
        })
      }
    }
  }
  return out
}

function photoFaultOf(error: unknown): HaravanPhotoFault {
  if (error instanceof Unsure) {
    if (error.wait !== undefined) {
      const secs = Math.max(1, Math.ceil(error.wait / 1000))
      return {
        kind: 'rate_limited',
        waitMs: error.wait,
        status: 429,
        message: {
          en: `Haravan is rate limiting requests. Kept what was read; try again in ${secs} s.`,
          vi: `Haravan đang giới hạn lượt gọi. Đã giữ lại những ảnh đọc được; thử lại sau ${secs} giây.`,
        },
      }
    }
    const status = /^Haravan:\s*(\d{3})$/.exec(error.message)?.[1]
    return {
      kind: 'unreachable',
      ...(status ? { status: Number(status) } : {}),
      message: {
        en: 'Could not reach the Haravan shop. Kept what was read; you can continue later.',
        vi: 'Không kết nối được cửa hàng Haravan. Đã giữ lại những ảnh đọc được; có thể đọc tiếp sau.',
      },
    }
  }
  if (error instanceof Refused) {
    if (error.message === 'Haravan is not set up.') {
      return {
        kind: 'unconfigured',
        message: {
          en: 'Haravan access token is not set up yet.',
          vi: 'Chưa cài mã truy cập Haravan.',
        },
      }
    }
    const status = /^Haravan:\s*(\d{3})$/.exec(error.message)?.[1]
    return {
      kind: 'refused',
      ...(status ? { status: Number(status) } : {}),
      message: {
        en: 'Haravan refused the request to read product photos.',
        vi: 'Haravan từ chối yêu cầu đọc ảnh sản phẩm.',
      },
    }
  }
  return {
    kind: 'unreachable',
    message: {
      en: 'Could not reach the Haravan shop. Kept what was read; you can continue later.',
      vi: 'Không kết nối được cửa hàng Haravan. Đã giữ lại những ảnh đọc được; có thể đọc tiếp sau.',
    },
  }
}

/** Read-only scan of Haravan products and their photos (GET only; never sends write requests). Keeps pages read before any fault. */
export async function readProductPhotos(
  ask: Ask,
  { startPage = 1, maxPages = PHOTO_MOST_PAGES, signal }: { startPage?: number; maxPages?: number; signal: AbortSignal },
): Promise<HaravanProductsResult> {
  const photos: HaravanProductPhoto[] = []
  const begin = Math.max(1, Math.floor(startPage))
  const limitPages = Math.max(1, Math.min(PHOTO_MOST_PAGES, Math.floor(maxPages)))
  let pagesRead = 0
  let page = begin
  for (; page < begin + limitPages; page += 1) {
    if (signal.aborted) {
      return {
        photos,
        pagesRead,
        nextPage: page,
        complete: false,
        truncated: false,
        fault: {
          kind: 'unreachable',
          message: {
            en: 'Photo reading was paused. Kept what was read; you can continue later.',
            vi: 'Đã tạm dừng đọc ảnh. Đã giữ lại những ảnh đọc được; có thể đọc tiếp sau.',
          },
        },
      }
    }
    let got: Thing
    try {
      const params = new URLSearchParams({ limit: String(PAGE), page: String(page) })
      got = await ask(`/products.json?${params}`, { method: 'GET', signal })
    } catch (error) {
      return { photos, pagesRead, nextPage: page, complete: false, truncated: false, fault: photoFaultOf(error) }
    }
    const all: unknown[] = Array.isArray(got.products) ? got.products : []
    photos.push(...photosOfProducts(all))
    pagesRead += 1
    if (all.length < PAGE) {
      return { photos, pagesRead, nextPage: 1, complete: true, truncated: false }
    }
  }
  return { photos, pagesRead, nextPage: page, complete: false, truncated: true }
}
