// origin: siso build. Cloudflare Email Routing inbound webhook provider: HMAC-SHA256 verification, Authentication-Results DMARC check, and normalization.
import { encodeUtf8, equalBytes, fromHex, hmacSha256 } from '../crypto.ts'
import type { ProviderSpec } from '../provider.ts'
import type { VerifyResult } from '../webhook.ts'
import {
  parseEmailAddress,
  type EmailAuthentication,
  type InboundAttachment,
  type NormalizedInboundEmail,
  type OmittedAttachment,
} from './resend-inbound.ts'

export const cloudflareEmailProvider: ProviderSpec = {
  id: 'cloudflare-email',
  name: 'Cloudflare Email Routing',
  auth: 'webhook',
  capabilities: ['inbound-email', 'webhooks'],
  docsUrl: 'https://developers.cloudflare.com/email-routing/email-workers/',
  fields: [
    { id: 'secret', label: ['Shared webhook secret', 'Khoá bí mật dùng chung'], secret: true, shape: /^[\w-]{20,200}$/ },
  ],
}

/** Verifies a Cloudflare Email Worker webhook (`x-email-timestamp`, `x-email-signature: sha256=<hex>`, `x-email-id`). */
export async function verifyCloudflareEmail(
  request: Request,
  raw: Uint8Array<ArrayBuffer>,
  secret: string,
): Promise<VerifyResult> {
  const tsHeader = request.headers.get('x-email-timestamp')?.trim() ?? ''
  const sigHeader = request.headers.get('x-email-signature')?.trim() ?? ''
  const idHeader = request.headers.get('x-email-id')?.trim() ?? ''
  const hex = /^sha256=([0-9a-f]{64})$/i.exec(sigHeader)?.[1]
  if (!/^\d+$/.test(tsHeader) || !hex || !secret) {
    return { ok: false, reason: 'signature', status: 401 }
  }

  const prefix = encodeUtf8(`${tsHeader}.`)
  const signedPayload = new Uint8Array(new ArrayBuffer(prefix.byteLength + raw.byteLength))
  signedPayload.set(prefix, 0)
  signedPayload.set(raw, prefix.byteLength)

  const expected = await hmacSha256(secret, signedPayload)
  const given = fromHex(hex)
  if (!given || !equalBytes(given, expected)) {
    return { ok: false, reason: 'signature', status: 401 }
  }

  let id = idHeader
  if (!id) {
    try {
      const parsed = JSON.parse(new TextDecoder().decode(raw)) as { id?: unknown; messageId?: unknown }
      if (typeof parsed.id === 'string' && parsed.id) id = parsed.id
      else if (typeof parsed.messageId === 'string' && parsed.messageId) id = parsed.messageId
    } catch {
      return { ok: false, reason: 'format', status: 400 }
    }
  }
  if (!id) return { ok: false, reason: 'format', status: 400 }
  return { ok: true, event: { id, timestampMs: Number(tsHeader) * 1000, type: 'email.received' } }
}

/** Signs a Cloudflare Email Worker POST body (used by the worker and by tests). */
export async function signCloudflareEmail(
  raw: Uint8Array<ArrayBuffer> | string,
  secret: string,
  timestampSec: number,
  eventId: string,
): Promise<Record<string, string>> {
  const rawBytes = typeof raw === 'string' ? encodeUtf8(raw) : raw
  const prefix = encodeUtf8(`${timestampSec}.`)
  const signedPayload = new Uint8Array(new ArrayBuffer(prefix.byteLength + rawBytes.byteLength))
  signedPayload.set(prefix, 0)
  signedPayload.set(rawBytes, prefix.byteLength)
  const mac = await hmacSha256(secret, signedPayload)
  let hex = ''
  for (const b of mac) hex += b.toString(16).padStart(2, '0')
  return {
    'x-email-id': eventId,
    'x-email-timestamp': String(timestampSec),
    'x-email-signature': `sha256=${hex}`,
  }
}

/** Extracts SPF/DKIM/DMARC tokens from RFC 8601 `Authentication-Results` headers. */
export function parseAuthenticationResults(headerValue: string | undefined): EmailAuthentication | undefined {
  if (!headerValue) return undefined
  // Strip parenthesised RFC 5322 comments so comment text cannot spoof results.
  const clean = headerValue.replace(/\([^)]*\)/g, ' ')
  const spf = /(?:^|[;\s])spf\s*=\s*([a-z0-9_-]+)/i.exec(clean)?.[1]?.toLowerCase()
  const dkim = /(?:^|[;\s])dkim\s*=\s*([a-z0-9_-]+)/i.exec(clean)?.[1]?.toLowerCase()
  const dmarcMatches = [...clean.matchAll(/(?:^|[;\s])dmarc\s*=\s*([a-z0-9_-]+)/gi)].map((m) => m[1]!.toLowerCase())
  const dmarc = dmarcMatches.includes('fail') ? 'fail' : dmarcMatches[0]
  if (!spf && !dkim && !dmarc) return undefined
  return {
    ...(spf ? { spf } : {}),
    ...(dkim ? { dkim } : {}),
    ...(dmarc ? { dmarc } : {}),
    ...(dmarc === 'fail' ? { dmarcFail: true } : {}),
  }
}

/** Normalizes a verified Cloudflare Email Worker JSON payload into the shared inbound email shape. */
export function parseCloudflareEmail(payload: Record<string, unknown>, fallbackId: string): NormalizedInboundEmail | null {
  const fromRaw = typeof payload.from === 'string' ? payload.from.trim() : ''
  if (!fromRaw) return null
  const parsedFrom = parseEmailAddress(fromRaw)
  const from = parsedFrom.email
  const fromName = typeof payload.fromName === 'string' && payload.fromName.trim()
    ? payload.fromName.trim()
    : parsedFrom.name
  const to = Array.isArray(payload.to) ? payload.to.map((v) => parseEmailAddress(String(v)).email) : typeof payload.to === 'string' ? [parseEmailAddress(payload.to).email] : []
  const headers: Record<string, string> = {}
  if (payload.headers && typeof payload.headers === 'object') {
    for (const [k, v] of Object.entries(payload.headers as Record<string, unknown>)) {
      if (v === undefined || v === null) continue
      headers[k.toLowerCase()] = Array.isArray(v) ? v.map(String).join(', ') : String(v)
    }
  }
  const messageId = (typeof payload.messageId === 'string' && payload.messageId.trim()) || headers['message-id'] || `<${fallbackId}@cloudflare.inbound>`
  const attachments: InboundAttachment[] = Array.isArray(payload.attachments)
    ? payload.attachments.flatMap((one): InboundAttachment[] => {
        if (!one || typeof one !== 'object') return []
        const a = one as Record<string, unknown>
        return [{
          filename: String(a.filename ?? 'attachment'),
          contentType: String(a.contentType ?? 'application/octet-stream').split(';')[0]!.trim(),
          ...(typeof a.contentBase64 === 'string' ? { contentBase64: a.contentBase64 } : {}),
          ...(typeof a.contentId === 'string' && a.contentId.trim() ? { contentId: a.contentId.trim() } : {}),
          ...(typeof a.contentDisposition === 'string' && a.contentDisposition.trim() ? { contentDisposition: a.contentDisposition.trim().toLowerCase() } : {}),
          ...(typeof a.size === 'number' && Number.isFinite(a.size) ? { size: a.size } : {}),
        }]
      })
    : []
  const omittedAttachments: OmittedAttachment[] = Array.isArray(payload.omittedAttachments)
    ? payload.omittedAttachments.flatMap((one): OmittedAttachment[] => {
        if (!one || typeof one !== 'object') return []
        const a = one as Record<string, unknown>
        const filename = String(a.filename ?? 'attachment')
        const contentType = String(a.contentType ?? 'application/octet-stream').split(';')[0]!.trim()
        const size = typeof a.size === 'number' && Number.isFinite(a.size) ? a.size : 0
        return [{ filename, contentType, size }]
      })
    : []
  const auth = parseAuthenticationResults(headers['authentication-results'])
  const at = typeof payload.at === 'number' && Number.isFinite(payload.at) ? payload.at : Date.now()
  return {
    id: String(payload.id ?? fallbackId),
    messageId,
    from,
    ...(fromName ? { fromName } : {}),
    to,
    subject: typeof payload.subject === 'string' ? payload.subject : '',
    ...(typeof payload.text === 'string' ? { text: payload.text } : {}),
    ...(typeof payload.html === 'string' ? { html: payload.html } : {}),
    headers,
    attachments,
    ...(omittedAttachments.length ? { omittedAttachments } : {}),
    ...(auth ? { auth } : {}),
    at,
  }
}
