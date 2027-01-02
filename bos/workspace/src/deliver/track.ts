// origin: siso build. Signed HMAC-SHA256 public parcel tracking links (/d/<token>).
// Server-only: never imported by browser code. Enforces strict allowlist, constant-time HMAC verification, and per-IP rate limiting.
/// <reference path="../base/raw.d.ts" />
import { createHmac, timingSafeEqual } from 'node:crypto'
import { wornTag } from '@siso-blocks/bos'
import tokens from '@siso-blocks/ui/tokens/default.css?raw'
import looks from '@siso-blocks/bos/looks.css?raw'
import type { Box } from '../base/box.ts'
import type { World } from '../base/line.ts'
import type { Parcel } from '../base/model.ts'
import { safe } from '../docs/html.ts'
import { PARCEL_CSS, parcelSheet, type PublicParcel, type PublicParcelStep } from '../outside/parcel.ts'
import { houseAt } from '../server/outside.ts'
import { openSigningKey, type SigningKeyKeep } from '../server/signing-key.ts'
import { carrierOf, ownName } from './parcel.ts'

const KEY_NAME = 'deliver/track-key'
const HOUR = 3_600_000
const DEFAULT_PER_IP_HOUR = 60
const RULES = "default-src 'none'; img-src 'self' data:; font-src 'self' data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
const HEADERS = {
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'x-robots-tag': 'noindex',
  'content-security-policy': RULES,
}

/** 132-bit base64url HMAC-SHA256 MAC for one parcel id. */
export function parcelMac(key: string, parcelId: string): string {
  return createHmac('sha256', key).update(`parcel-track:v1:${parcelId}`).digest('base64url').slice(0, 22)
}

/** Build a tamper-proof signed tracking token `<parcelId>.<mac>`. */
export function signParcelToken(key: string, parcelId: string): string {
  return `${parcelId}.${parcelMac(key, parcelId)}`
}

/** Constant-time verification of a signed parcel tracking token. Returns the parcel id or null. */
export function verifyParcelToken(key: string, raw: string): string | null {
  const m = /^([A-Za-z0-9_-]{1,80})\.([A-Za-z0-9_-]{22})$/.exec(raw ?? '')
  if (!m) return null
  const parcelId = m[1]!, sig = m[2]!
  const expected = Buffer.from(parcelMac(key, parcelId))
  const given = Buffer.from(sig)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  return parcelId
}

/** Build the strictly allowlisted public view of a parcel (zero PII, zero internal codes, zero notes). */
export function publicParcelView(world: Pick<World, 'one'>, parcel: Parcel): PublicParcel {
  const house = world.one('house', 'house')
  const lang = house?.lang ?? 'en'
  const carrier = parcel.carrier === 'own' ? ownName(lang, carrierOf(house, 'own').name) : carrierOf(house, parcel.carrier).name
  const steps: PublicParcelStep[] = []
  for (const step of parcel.steps) {
    if (steps.length && steps.at(-1)!.state === step.to) continue
    steps.push({ state: step.to, on: step.on })
  }
  const hasCod = parcel.cod > 0 && parcel.state !== 'off'
  return {
    shopName: house?.name ?? '',
    carrier,
    state: parcel.state,
    codToPay: hasCod ? parcel.cod : null,
    currency: hasCod ? parcel.currency : null,
    steps,
  }
}

export async function openParcelTrack({ keep, box, fonts = '', limitPerHour }: { keep: SigningKeyKeep; box: Box; fonts?: string; limitPerHour?: number }) {
  const keys = await openSigningKey(keep, KEY_NAME)

  const hits = new Map<string, number[]>()
  const overLimit = (ip: string, now: number): boolean => {
    const cap = limitPerHour ?? box.one('house', 'house')?.parcelTrackLimit ?? DEFAULT_PER_IP_HOUR
    const subnet = houseAt(ip) || 'local'
    const list = (hits.get(subnet) ?? []).filter((t) => now - t < HOUR)
    list.push(now)
    hits.set(subnet, list)
    return list.length > cap
  }

  const renderHtml = (title: string, body: string, status: number): Response => {
    const house = box.one('house', 'house')!
    const html = `<!doctype html><html lang="${house.lang}" ${wornTag(house.look, house.letters, house)}${house.mode === 'system' ? '' : ` data-mode="${safe(house.mode)}"`}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${safe(title)}</title><style>${fonts}${tokens}${looks}${PARCEL_CSS}</style></head><body>${body}</body></html>`
    return new Response(html, { status, headers: { ...HEADERS, 'content-type': 'text/html; charset=utf-8' } })
  }

  return {
    async tokenFor(parcelId: string): Promise<string | null> {
      const signingKey = await keys.get()
      return signingKey ? signParcelToken(signingKey, parcelId) : null
    },
    async handle(request: Request, rawPath: string, from: string): Promise<Response> {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response(null, { status: 405, headers: { ...HEADERS, allow: 'GET, HEAD' } })
      }
      const url = new URL(request.url)
      const wantsJson = url.searchParams.get('format') === 'json' || (request.headers.get('accept') ?? '').includes('application/json')
      if (overLimit(from, Date.now())) {
        if (wantsJson) return new Response(JSON.stringify({ detail: 'Too many requests' }), { status: 429, headers: { ...HEADERS, 'content-type': 'application/json; charset=utf-8', 'retry-after': '60' } })
        return new Response('Too many requests', { status: 429, headers: { ...HEADERS, 'content-type': 'text/plain; charset=utf-8', 'retry-after': '60' } })
      }

      const signingKey = await keys.get()
      if (!signingKey) {
        if (wantsJson) return new Response(JSON.stringify({ detail: 'Service unavailable' }), { status: 503, headers: { ...HEADERS, 'content-type': 'application/json; charset=utf-8', 'retry-after': '10' } })
        return new Response('Service unavailable', { status: 503, headers: { ...HEADERS, 'content-type': 'text/plain; charset=utf-8', 'retry-after': '10' } })
      }

      const rawToken = rawPath.split('/')[0] ?? ''
      let decoded = ''
      try { decoded = decodeURIComponent(rawToken) } catch { decoded = '' }
      const parcelId = rawPath.includes('/') ? null : verifyParcelToken(signingKey, decoded)
      const parcel = parcelId ? box.one('parcel', parcelId) : undefined

      if (!parcel) {
        if (wantsJson) return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404, headers: { ...HEADERS, 'content-type': 'application/json; charset=utf-8' } })
        const page = parcelSheet(box.one('house', 'house')!, null)
        return renderHtml(page.title, request.method === 'HEAD' ? '' : page.html, 404)
      }

      const view = publicParcelView(box, parcel)
      if (wantsJson) {
        return new Response(request.method === 'HEAD' ? null : JSON.stringify(view), { status: 200, headers: { ...HEADERS, 'content-type': 'application/json; charset=utf-8' } })
      }
      const page = parcelSheet(box.one('house', 'house')!, view)
      return renderHtml(page.title, request.method === 'HEAD' ? '' : page.html, 200)
    },
  }
}
