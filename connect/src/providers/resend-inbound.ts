// origin: siso build. Resend inbound email webhook provider: Svix HMAC-SHA256 verification, real received-email API fetch,
// on-demand attachment download with host/size/redirect guards, and payload normalization.
import { equalBytes, fromBase64, hmacSha256 } from '../crypto.ts'
import { classifyHttpStatus, readSafeJsonResponse, type HttpErrorClass } from '../http.ts'
import type { ProviderSpec } from '../provider.ts'
import type { VerifyResult } from '../webhook.ts'

export const resendInboundProvider: ProviderSpec = {
  id: 'resend-inbound',
  name: 'Resend Inbound',
  auth: 'webhook',
  capabilities: ['inbound-email', 'webhooks'],
  docsUrl: 'https://resend.com/docs/webhooks/emails/received',
  fields: [
    { id: 'secret', label: ['Webhook signing secret', 'Khoá ký webhook'], secret: true, shape: /^whsec_[A-Za-z0-9+/=_-]{16,200}$/, like: 'whsec_…' },
  ],
}

export const RESEND_API_BASE = 'https://api.resend.com'
export const MAX_RESEND_ATTACHMENT_BYTES = 25 * 1024 * 1024

export interface InboundAttachment {
  readonly id?: string
  readonly filename: string
  readonly contentType: string
  readonly contentBase64?: string
  readonly url?: string
  readonly contentId?: string
  readonly contentDisposition?: string
  readonly size?: number
}

export interface OmittedAttachment {
  readonly filename: string
  readonly contentType: string
  readonly size: number
}

export interface EmailAuthentication {
  readonly spf?: string
  readonly dkim?: string
  readonly dmarc?: string
  readonly dmarcFail?: boolean
}

export interface NormalizedInboundEmail {
  readonly id: string
  readonly messageId: string
  readonly from: string
  readonly fromName?: string
  readonly to: readonly string[]
  readonly cc?: readonly string[]
  readonly subject: string
  readonly text?: string
  readonly html?: string
  readonly headers: Record<string, string>
  readonly attachments: readonly InboundAttachment[]
  readonly omittedAttachments?: readonly OmittedAttachment[]
  readonly auth?: EmailAuthentication
  readonly at: number
}

export interface ResendWebhookNotice {
  readonly emailId: string
  readonly messageId: string
  readonly from: string
  readonly to: readonly string[]
  readonly cc?: readonly string[]
  readonly subject: string
  readonly attachments: readonly InboundAttachment[]
  readonly at: number
}

export type ResendWebhookParsed =
  | { readonly kind: 'ignore' }
  | { readonly kind: 'received'; readonly notice: ResendWebhookNotice }

export type ResendFetchResult =
  | { readonly ok: true; readonly email: NormalizedInboundEmail }
  | { readonly ok: false; readonly kind: 'forbidden'; readonly status: number; readonly errorClass?: HttpErrorClass; readonly retryable?: false }
  | { readonly ok: false; readonly kind: 'permanent'; readonly status?: number; readonly errorClass: HttpErrorClass; readonly retryable: false }
  | { readonly ok: false; readonly kind: 'retry'; readonly status?: number; readonly errorClass?: HttpErrorClass; readonly retryable?: true; readonly retryAfterMs?: number }

function decodeSvixSecret(secret: string): Uint8Array<ArrayBuffer> | null {
  const clean = secret.startsWith('whsec_') ? secret.slice(6) : secret
  if (!clean) return null
  try { return fromBase64(clean) } catch { return null }
}

/** Verifies Resend/Svix webhook headers (`svix-id`, `svix-timestamp`, `svix-signature`) before parsing body. */
export async function verifyResendInbound(
  request: Request,
  raw: Uint8Array<ArrayBuffer>,
  signingSecret: string,
): Promise<VerifyResult> {
  const svixId = request.headers.get('svix-id')?.trim() ?? ''
  const svixTs = request.headers.get('svix-timestamp')?.trim() ?? ''
  const svixSig = request.headers.get('svix-signature')?.trim() ?? ''
  if (!svixId || !/^\d+$/.test(svixTs) || !svixSig || !signingSecret) {
    return { ok: false, reason: 'signature', status: 401 }
  }
  const keyBytes = decodeSvixSecret(signingSecret)
  if (!keyBytes) return { ok: false, reason: 'signature', status: 401 }

  const bodyText = new TextDecoder().decode(raw)
  const expected = await hmacSha256(keyBytes, `${svixId}.${svixTs}.${bodyText}`)

  const candidates = svixSig.split(/\s+/).filter(Boolean)
  let matched = false
  for (const part of candidates) {
    const [version, b64] = part.split(',')
    if (version !== 'v1' || !b64) continue
    try {
      if (equalBytes(fromBase64(b64), expected)) { matched = true; break }
    } catch { /* ignore malformed candidate */ }
  }
  if (!matched) return { ok: false, reason: 'signature', status: 401 }

  return { ok: true, event: { id: svixId, timestampMs: Number(svixTs) * 1000, type: 'email.received' } }
}

/** Signs a payload with Svix headers for tests against 127.0.0.1. */
export async function signResendInbound(
  raw: string,
  signingSecret: string,
  svixId: string,
  timestampSec: number,
): Promise<Record<string, string>> {
  const keyBytes = decodeSvixSecret(signingSecret)!
  const mac = await hmacSha256(keyBytes, `${svixId}.${timestampSec}.${raw}`)
  let bin = ''
  for (const b of mac) bin += String.fromCharCode(b)
  return {
    'svix-id': svixId,
    'svix-timestamp': String(timestampSec),
    'svix-signature': `v1,${btoa(bin)}`,
  }
}

export function parseEmailAddress(input: string): { email: string; name?: string } {
  const trimmed = input.trim()
  const match = /^(?:"?([^"<]+?)"?\s*)?<([^<>\s]+@[^<>\s]+)>$/.exec(trimmed)
  if (match) {
    const name = match[1]?.trim().replace(/^"|"$/g, '')
    return { email: match[2]!.trim().toLowerCase(), ...(name ? { name } : {}) }
  }
  return { email: trimmed.toLowerCase() }
}

function readHeaders(raw: unknown): Record<string, string> {
  const headers: Record<string, string> = {}
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (item && typeof item === 'object' && 'name' in item && 'value' in item) {
        const key = String((item as { name: unknown }).name).toLowerCase()
        const val = String((item as { value: unknown }).value)
        headers[key] = headers[key] ? `${headers[key]}, ${val}` : val
      }
    }
  } else if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (v === undefined || v === null) continue
      headers[k.toLowerCase()] = Array.isArray(v) ? v.map(String).join(', ') : String(v)
    }
  }
  return headers
}

function readAttachments(raw: unknown, emailId?: string): InboundAttachment[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((item): InboundAttachment[] => {
    if (!item || typeof item !== 'object') return []
    const a = item as Record<string, unknown>
    const id = typeof a.id === 'string' && a.id.trim() ? a.id.trim() : undefined
    const filename = String(a.filename ?? a.name ?? 'attachment')
    const contentType = String(a.content_type ?? a.contentType ?? 'application/octet-stream').split(';')[0]!.trim()
    const contentBase64 = typeof a.content === 'string' ? a.content : undefined
    const explicitUrl = typeof a.url === 'string' ? a.url : undefined
    const url = explicitUrl ?? (emailId && id ? `resend:${emailId}/${id}` : undefined)
    const contentId = typeof a.content_id === 'string' && a.content_id.trim() ? a.content_id.trim() : undefined
    const contentDisposition = typeof a.content_disposition === 'string' && a.content_disposition.trim()
      ? a.content_disposition.trim().toLowerCase()
      : undefined
    const size = typeof a.size === 'number' && Number.isFinite(a.size) ? a.size : undefined
    return [{
      ...(id ? { id } : {}),
      filename,
      contentType,
      ...(contentBase64 ? { contentBase64 } : {}),
      ...(url ? { url } : {}),
      ...(contentId ? { contentId } : {}),
      ...(contentDisposition ? { contentDisposition } : {}),
      ...(size !== undefined ? { size } : {}),
    }]
  })
}

function readAuthentication(raw: unknown): EmailAuthentication | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const a = raw as Record<string, unknown>
  const spf = typeof a.spf === 'string' ? a.spf.toLowerCase() : undefined
  const dkim = typeof a.dkim === 'string' ? a.dkim.toLowerCase() : undefined
  const dmarc = typeof a.dmarc === 'string' ? a.dmarc.toLowerCase() : undefined
  if (!spf && !dkim && !dmarc) return undefined
  return {
    ...(spf ? { spf } : {}),
    ...(dkim ? { dkim } : {}),
    ...(dmarc ? { dmarc } : {}),
    ...(dmarc === 'fail' ? { dmarcFail: true } : {}),
  }
}

/** Parses a verified Resend webhook notice. Only `type === 'email.received'` is processed; all other types are ignored. */
export function parseResendWebhookNotice(payload: Record<string, unknown>, fallbackId: string): ResendWebhookParsed {
  if (payload.type !== 'email.received') return { kind: 'ignore' }
  const data = (payload.data && typeof payload.data === 'object' ? payload.data : null) as Record<string, unknown> | null
  if (!data) return { kind: 'ignore' }
  const emailId = typeof data.email_id === 'string' && data.email_id.trim() ? data.email_id.trim() : ''
  const fromRaw = typeof data.from === 'string' ? data.from : ''
  if (!emailId || !fromRaw) return { kind: 'ignore' }
  const from = parseEmailAddress(fromRaw).email
  const to = Array.isArray(data.to) ? data.to.map((one) => parseEmailAddress(String(one)).email) : typeof data.to === 'string' ? [parseEmailAddress(data.to).email] : []
  const cc = Array.isArray(data.cc) ? data.cc.map((one) => parseEmailAddress(String(one)).email).filter(Boolean) : undefined
  const messageId = (typeof data.message_id === 'string' && data.message_id.trim()) || `<${fallbackId}@resend.inbound>`
  const created = typeof data.created_at === 'string' ? Date.parse(data.created_at) : NaN
  return {
    kind: 'received',
    notice: {
      emailId,
      messageId,
      from,
      to,
      ...(cc?.length ? { cc } : {}),
      subject: typeof data.subject === 'string' ? data.subject : '',
      attachments: readAttachments(data.attachments, emailId),
      at: Number.isFinite(created) ? created : Date.now(),
    },
  }
}

/** Normalizes a Resend received-email JSON object (from `GET /emails/receiving/{id}` or legacy payload) into `NormalizedInboundEmail`. */
export function parseResendInbound(payload: Record<string, unknown>, fallbackId: string): NormalizedInboundEmail | null {
  const data = (payload.data && typeof payload.data === 'object' ? payload.data : payload) as Record<string, unknown>
  const headers = readHeaders(data.headers)
  const fromRaw = headers.from || (typeof data.from === 'string' ? data.from : '')
  if (!fromRaw) return null
  const fromParsed = parseEmailAddress(fromRaw)
  const bareFrom = typeof data.from === 'string' && data.from.trim() ? parseEmailAddress(data.from).email : fromParsed.email
  const toList = Array.isArray(data.to) ? data.to.map((one) => parseEmailAddress(String(one)).email) : typeof data.to === 'string' ? [parseEmailAddress(data.to).email] : []
  const ccList = Array.isArray(data.cc) ? data.cc.map((one) => parseEmailAddress(String(one)).email).filter(Boolean) : undefined
  const emailId = String(data.email_id ?? data.id ?? fallbackId)
  const messageId = (typeof data.message_id === 'string' && data.message_id.trim()) || headers['message-id'] || `<${fallbackId}@resend.inbound>`
  const attachments = readAttachments(data.attachments, emailId)
  const auth = readAuthentication(data.authentication)
  const created = typeof data.created_at === 'string' ? Date.parse(data.created_at) : NaN
  return {
    id: emailId,
    messageId: messageId.trim(),
    from: bareFrom,
    ...(fromParsed.name ? { fromName: fromParsed.name } : {}),
    to: toList,
    ...(ccList?.length ? { cc: ccList } : {}),
    subject: typeof data.subject === 'string' ? data.subject : '',
    ...(typeof data.text === 'string' ? { text: data.text } : {}),
    ...(typeof data.html === 'string' ? { html: data.html } : {}),
    headers,
    attachments,
    ...(auth ? { auth } : {}),
    at: Number.isFinite(created) ? created : Date.now(),
  }
}

/** Fetches the full received email (body, headers, authentication, attachments metadata) from Resend. */
export async function fetchResendReceivedEmail(options: {
  readonly emailId: string
  readonly apiKey: string
  readonly apiBase?: string
  readonly fetch?: (input: string, init?: RequestInit) => Promise<Response>
}): Promise<ResendFetchResult> {
  const way = options.fetch ?? fetch
  const base = (options.apiBase ?? RESEND_API_BASE).replace(/\/$/, '')
  const url = `${base}/emails/receiving/${encodeURIComponent(options.emailId)}?html_format=cid`
  let res: Response
  try {
    res = await way(url, {
      method: 'GET',
      headers: { authorization: `Bearer ${options.apiKey}`, accept: 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
    })
  } catch {
    return { ok: false, kind: 'retry', errorClass: 'upstream_timeout', retryable: true }
  }
  if (!res.ok) {
    const info = classifyHttpStatus(res.status, { retryAfterHeader: res.headers.get('retry-after') })
    if (res.status === 401 || res.status === 403) {
      return { ok: false, kind: 'forbidden', status: res.status, errorClass: info.errorClass, retryable: false }
    }
    if (info.retryable) {
      return {
        ok: false,
        kind: 'retry',
        status: res.status,
        errorClass: info.errorClass,
        retryable: true,
        ...(info.retryAfterMs !== undefined ? { retryAfterMs: info.retryAfterMs } : {}),
      }
    }
    return { ok: false, kind: 'permanent', status: res.status, errorClass: info.errorClass, retryable: false }
  }
  const jsonRes = await readSafeJsonResponse(res, { maxBytes: 1_000_000 })
  if (!jsonRes.ok) {
    return { ok: false, kind: 'permanent', status: res.status, errorClass: 'malformed_body', retryable: false }
  }
  const email = parseResendInbound(jsonRes.data, options.emailId)
  if (!email) return { ok: false, kind: 'permanent', status: res.status, errorClass: 'malformed_body', retryable: false }
  return { ok: true, email }
}

/** Allows only HTTPS URLs on Resend's own hosts (or the explicit test `apiBase` origin for local 127.0.0.1 runs). */
export function isAllowedResendDownloadUrl(rawUrl: string, apiBase?: string): boolean {
  let parsed: URL
  try { parsed = new URL(rawUrl) } catch { return false }
  if (apiBase) {
    try {
      const base = new URL(apiBase)
      if (parsed.origin === base.origin) return true
    } catch { /* ignore invalid apiBase */ }
  }
  if (parsed.protocol !== 'https:') return false
  const host = parsed.hostname.toLowerCase()
  return host === 'resend.com' || host.endsWith('.resend.com') || host === 'resend.app' || host.endsWith('.resend.app')
}

async function readBoundedBytes(res: Response, maxBytes: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const lenHeader = res.headers.get('content-length')
  if (lenHeader && Number(lenHeader) > maxBytes) return null
  if (!res.body) {
    const buf = new Uint8Array(await res.arrayBuffer())
    return buf.byteLength > maxBytes ? null : buf
  }
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel().catch(() => {})
      return null
    }
    chunks.push(value)
  }
  const out = new Uint8Array(new ArrayBuffer(total))
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

/** Fetches a fresh signed attachment download URL from Resend and downloads the bytes under strict host, redirect, and 25 MB guards. */
export async function fetchResendAttachment(options: {
  readonly emailId: string
  readonly attachmentId: string
  readonly apiKey: string
  readonly apiBase?: string
  readonly fetch?: (input: string, init?: RequestInit) => Promise<Response>
  readonly maxBytes?: number
}): Promise<{ bytes: Uint8Array<ArrayBuffer>; type: string } | null> {
  const way = options.fetch ?? fetch
  const base = (options.apiBase ?? RESEND_API_BASE).replace(/\/$/, '')
  const maxBytes = options.maxBytes ?? MAX_RESEND_ATTACHMENT_BYTES

  // List attachments (with pagination) to obtain a fresh, non-expired `download_url`.
  let after: string | undefined
  let found: { downloadUrl: string; contentType: string; size?: number } | null = null
  for (let page = 0; page < 5 && !found; page += 1) {
    const qs = new URLSearchParams({ limit: '100', ...(after ? { after } : {}) })
    const listUrl = `${base}/emails/receiving/${encodeURIComponent(options.emailId)}/attachments?${qs.toString()}`
    let listRes: Response
    try {
      listRes = await way(listUrl, {
        method: 'GET',
        headers: { authorization: `Bearer ${options.apiKey}`, accept: 'application/json' },
        redirect: 'manual',
        signal: AbortSignal.timeout(20_000),
      })
    } catch {
      return null
    }
    if (!listRes.ok) return null
    let body: { data?: unknown[]; has_more?: boolean }
    try { body = (await listRes.json()) as { data?: unknown[]; has_more?: boolean } } catch { return null }
    const items = Array.isArray(body.data) ? body.data : []
    for (const raw of items) {
      if (!raw || typeof raw !== 'object') continue
      const item = raw as Record<string, unknown>
      if (String(item.id ?? '') === options.attachmentId && typeof item.download_url === 'string') {
        found = {
          downloadUrl: item.download_url,
          contentType: String(item.content_type ?? 'application/octet-stream').split(';')[0]!.trim(),
          ...(typeof item.size === 'number' ? { size: item.size } : {}),
        }
        break
      }
    }
    if (!found && body.has_more && items.length > 0) {
      const last = items.at(-1) as Record<string, unknown> | undefined
      if (typeof last?.id === 'string' && last.id) { after = last.id; continue }
    }
    break
  }

  if (!found) return null
  if (found.size !== undefined && found.size > maxBytes) return null
  if (!isAllowedResendDownloadUrl(found.downloadUrl, options.apiBase)) return null

  let dlRes: Response
  try {
    dlRes = await way(found.downloadUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    return null
  }
  // Never follow redirects to other hosts, and reject non-200 responses.
  if (dlRes.status !== 200) return null
  const bytes = await readBoundedBytes(dlRes, maxBytes)
  if (!bytes) return null
  const type = dlRes.headers.get('content-type')?.split(';')[0]?.trim() || found.contentType
  return { bytes, type }
}
