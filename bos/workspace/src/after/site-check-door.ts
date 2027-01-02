// origin: siso build. Signed HMAC-SHA256 public door for pre-delivery site-readiness photo uploads (/s/<token>).
// Server-only: never imported by browser code. Strict allowlist, real magic-byte image checks, per-IP rate limiting.
/// <reference path="../base/raw.d.ts" />
import { createHmac, timingSafeEqual } from 'node:crypto'
import { wornTag } from '@siso-blocks/bos'
import tokens from '@siso-blocks/ui/tokens/default.css?raw'
import looks from '@siso-blocks/bos/looks.css?raw'
import type { Box } from '../base/box.ts'
import type { World } from '../base/line.ts'
import { newId } from '../base/model.ts'
import type { SiteCheck } from './kinds.ts'
import { safe } from '../docs/html.ts'
import { dayKey } from '../fields/values.ts'
import { SITE_CHECK_CSS, siteCheckSheet, type PublicSiteCheck } from '../outside/site-check.ts'
import { sniff } from '../server/bytes.ts'
import { houseAt } from '../server/outside.ts'
import { openSigningKey, type SigningKeyKeep } from '../server/signing-key.ts'
import type { Keep } from '../server/sql.ts'
import { allPhotosIn, DEFAULT_LINK_DAYS } from './site-check.ts'

const KEY_NAME = 'after/site-check-key'
/** Where a link opens. Not under `/s/`: that is the web shop, and it would shut its front page. */
export const SITE_CHECK_AT = '/check/'
const HOUR = 3_600_000
const DAY_MS = 86_400_000
const DEFAULT_PER_IP_HOUR = 60
const MAX_PHOTO_BYTES = 500_000
const MAX_BODY_BYTES = 4_000_000
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

const RULES = "default-src 'none'; img-src 'self' data:; font-src 'self' data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
const HEADERS = {
  'cache-control': 'no-store',
  'referrer-policy': 'same-origin',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'x-robots-tag': 'noindex',
  'content-security-policy': RULES,
}

/** 132-bit base64url HMAC-SHA256 MAC for one site-check link `<checkId>.<gen>`. */
export function siteCheckMac(key: string, checkId: string, gen: number): string {
  return createHmac('sha256', key).update(`site-check:v1:${checkId}:${gen}`).digest('base64url').slice(0, 22)
}

export function signSiteCheckToken(key: string, checkId: string, gen: number): string {
  return `${checkId}.${gen}.${siteCheckMac(key, checkId, gen)}`
}

export function verifySiteCheckToken(key: string, raw: string): { id: string; gen: number } | null {
  const m = /^([A-Za-z0-9_-]{1,80})\.(\d{1,6})\.([A-Za-z0-9_-]{22})$/.exec(raw ?? '')
  if (!m) return null
  const id = m[1]!, gen = Number(m[2]!), sig = m[3]!
  if (!Number.isSafeInteger(gen) || gen < 1) return null
  const expected = Buffer.from(siteCheckMac(key, id, gen))
  const given = Buffer.from(sig)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  return { id, gen }
}

/** Strictly allowlisted public view of one site-readiness check (zero PII/order/staff/price fields). */
export function publicSiteCheckView(world: Pick<World, 'one'>, check: SiteCheck, now = Date.now()): PublicSiteCheck {
  const house = world.one('house', 'house')
  const missing = allPhotosIn(check)
  return {
    shopName: house?.name ?? '',
    until: dayKey(check.linkUntil),
    items: check.items.map((item) => ({
      id: item.id,
      label: item.label,
      ...(item.spec ? { spec: item.spec } : {}),
      slots: item.slots.map((slot) => ({
        id: slot.id,
        label: slot.label,
        ...(slot.hint ? { hint: slot.hint } : {}),
        uploaded: Boolean(slot.photo?.trim()),
      })),
    })),
    allUploaded: missing.length === 0,
    approved: Boolean(check.approved && check.approved.until > now && missing.length === 0),
    ...(check.rejected?.why ? { rejectedWhy: check.rejected.why } : {}),
  }
}

interface Side {
  keep: SigningKeyKeep & Pick<Keep, 'putFile'>
  box: Box
  inTurn: <T>(run: () => Promise<T>) => Promise<T>
  body: (request: Request, most: number) => Promise<Uint8Array<ArrayBuffer> | null>
  ours: (request: Request) => boolean
  fonts?: string
  limitPerHour?: number
}

export async function openSiteCheck({ keep, box, inTurn, body, ours, fonts = '', limitPerHour }: Side) {
  const keys = await openSigningKey(keep, KEY_NAME)

  const hits = new Map<string, number[]>()
  const overLimit = (ip: string, now: number): boolean => {
    const cap = limitPerHour ?? box.one('house', 'house')?.siteCheck?.limitPerHour ?? DEFAULT_PER_IP_HOUR
    const subnet = houseAt(ip) || 'local'
    const list = (hits.get(subnet) ?? []).filter((t) => now - t < HOUR)
    list.push(now)
    hits.set(subnet, list)
    return list.length > cap
  }

  const renderHtml = (title: string, htmlBody: string, status: number): Response => {
    const house = box.one('house', 'house')!
    const html = `<!doctype html><html lang="${house.lang}" ${wornTag(house.look, house.letters, house)}${house.mode === 'system' ? '' : ` data-mode="${safe(house.mode)}"`}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${safe(title)}</title><style>${fonts}${tokens}${looks}${SITE_CHECK_CSS}</style></head><body>${htmlBody}</body></html>`
    return new Response(html, { status, headers: { ...HEADERS, 'content-type': 'text/html; charset=utf-8' } })
  }

  const jsonRes = (data: unknown, status: number): Response =>
    new Response(JSON.stringify(data), { status, headers: { ...HEADERS, 'content-type': 'application/json; charset=utf-8' } })

  /** Open the check if the token matches, the generation is current, the link hasn't expired, and the order still stands (not cancelled/delivered). */
  const openToken = (signingKey: string, rawToken: string, now: number): SiteCheck | null => {
    const verified = verifySiteCheckToken(signingKey, rawToken)
    if (!verified) return null
    const check = box.one('siteCheck', verified.id)
    if (!check || check.gen !== verified.gen || check.linkUntil <= now) return null
    const order = box.one('order', check.order)
    if (!order || order.state === 'cancelled' || order.state === 'over') return null
    return check
  }

  return {
    async tokenFor(check: Pick<SiteCheck, 'id' | 'gen'>): Promise<string | null> {
      const signingKey = await keys.get()
      return signingKey ? signSiteCheckToken(signingKey, check.id, check.gen) : null
    },
    async reissue(checkId: string, now = Date.now()): Promise<SiteCheck | null> {
      return inTurn(async () => {
        const check = box.one('siteCheck', checkId)
        if (!check) return null
        const order = box.one('order', check.order)
        if (!order || order.state === 'cancelled') return null
        const days = Math.max(1, box.one('house', 'house')?.siteCheck?.linkDays ?? DEFAULT_LINK_DAYS)
        box.patch('siteCheck', check.id, {
          gen: check.gen + 1,
          linkUntil: now + days * DAY_MS,
          approved: undefined,
          rejected: undefined,
        })
        await box.settled()
        return box.one('siteCheck', check.id) ?? null
      })
    },
    async handle(request: Request, rawPath: string, from: string): Promise<Response> {
      if (request.method !== 'GET' && request.method !== 'HEAD' && request.method !== 'POST') {
        return new Response(null, { status: 405, headers: { ...HEADERS, allow: 'GET, HEAD, POST' } })
      }
      const now = Date.now()
      const url = new URL(request.url)
      const wantsJson = url.searchParams.get('format') === 'json' || (request.headers.get('accept') ?? '').includes('application/json')
      if (overLimit(from, now)) {
        return wantsJson
          ? jsonRes({ error: 'too_many_requests' }, 429)
          : new Response('Too many requests', { status: 429, headers: { ...HEADERS, 'retry-after': '60', 'content-type': 'text/plain; charset=utf-8' } })
      }

      const house = box.one('house', 'house')
      if (!house) return new Response(null, { status: 404, headers: HEADERS })
      const signingKey = await keys.get()
      if (!signingKey) {
        if (wantsJson) return jsonRes({ error: 'unavailable' }, 503)
        return new Response('Service unavailable', { status: 503, headers: { ...HEADERS, 'retry-after': '10', 'content-type': 'text/plain; charset=utf-8' } })
      }
      const rawToken = decodeURIComponent(rawPath.split('/')[0] ?? '')
      const check = openToken(signingKey, rawToken, now)
      if (!check) {
        if (wantsJson) return jsonRes({ error: 'not_found' }, 404)
        const notFound = siteCheckSheet(house, null)
        return renderHtml(notFound.title, notFound.html, 404)
      }

      const actionPath = `${SITE_CHECK_AT}${encodeURIComponent(rawToken)}`
      if (request.method === 'GET' || request.method === 'HEAD') {
        const view = publicSiteCheckView(box, check, now)
        if (wantsJson) return jsonRes(view, 200)
        const sheet = siteCheckSheet(house, view, actionPath)
        return renderHtml(sheet.title, sheet.html, 200)
      }

      // POST: validate same-origin if Origin/Referer is sent by a browser
      if (!ours(request)) return jsonRes({ error: 'forbidden' }, 403)
      const ctype = request.headers.get('content-type') ?? ''
      if (!ctype.startsWith('multipart/form-data')) {
        return jsonRes({ error: 'multipart_required' }, 415)
      }
      const rawBytes = await body(request, MAX_BODY_BYTES)
      if (!rawBytes) return jsonRes({ error: 'too_large' }, 413)
      const form = await new Response(rawBytes, { headers: { 'content-type': ctype } }).formData().catch(() => null)
      if (!form) return jsonRes({ error: 'invalid_form' }, 400)

      // Match uploaded files against known item/slot pairs on this check only
      const validSlots = new Set<string>()
      for (const item of check.items) for (const slot of item.slots) validSlots.add(`slot:${item.id}:${slot.id}`)

      const accepted = new Map<string, { id: string; bytes: Uint8Array<ArrayBuffer>; type: string }>()
      for (const [field, entry] of form) {
        if (!validSlots.has(field)) continue
        if (typeof entry === 'string') continue
        if (entry.size === 0) continue
        if (entry.size > MAX_PHOTO_BYTES) return jsonRes({ error: 'photo_too_large' }, 413)
        const buf = new Uint8Array(await entry.arrayBuffer()) as Uint8Array<ArrayBuffer>
        if (buf.byteLength > MAX_PHOTO_BYTES) return jsonRes({ error: 'photo_too_large' }, 413)
        const realType = sniff(buf)
        if (!realType || !ALLOWED_IMAGE_TYPES.has(realType)) return jsonRes({ error: 'unsupported_image' }, 415)
        if (entry.type && entry.type.toLowerCase() !== 'application/octet-stream' && entry.type.toLowerCase() !== realType) {
          return jsonRes({ error: 'image_type_mismatch' }, 415)
        }
        accepted.set(field, { id: `sc-${newId()}`, bytes: buf, type: realType })
      }

      if (!accepted.size) return jsonRes({ error: 'no_photos' }, 400)

      // Persist validated image bytes, then atomically patch the siteCheck (clearing prior approval/rejection).
      for (const file of accepted.values()) {
        await keep.putFile(file.id, { bytes: file.bytes, type: file.type, by: 'customer' })
      }
      const updated = await inTurn(async () => {
        const current = openToken(signingKey, rawToken, Date.now())
        if (!current) return null
        const at = Date.now()
        const nextItems = current.items.map((item) => ({
          ...item,
          slots: item.slots.map((slot) => {
            const uploaded = accepted.get(`slot:${item.id}:${slot.id}`)
            return uploaded ? { ...slot, photo: uploaded.id, uploadedAt: at } : slot
          }),
        }))
        box.patch('siteCheck', current.id, {
          items: nextItems,
          approved: undefined,
          rejected: undefined,
        })
        await box.settled()
        return box.one('siteCheck', current.id) ?? null
      })

      if (!updated) return jsonRes({ error: 'not_found' }, 404)
      const view = publicSiteCheckView(box, updated, Date.now())
      if (wantsJson) return jsonRes({ ok: true, view }, 200)
      const msg = house.lang === 'vi' ? 'Đã tải ảnh lên. Đội ngũ cửa hàng sẽ kiểm tra trước khi giao.' : 'Photos uploaded. Our team will review them before delivery.'
      const sheet = siteCheckSheet(house, view, actionPath, { tone: 'ok', text: msg })
      return renderHtml(sheet.title, sheet.html, 200)
    },
  }
}
