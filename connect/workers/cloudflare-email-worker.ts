// origin: siso build. Cloudflare Email Routing worker: parses full MIME mail (nested multiparts, encodings, charsets, RFC 2047,
// attachments, forwarded message/rfc822), enforces our door's 3 MB size cap by keeping words + omitted file names/sizes, signs, and POSTs.
// Deploy on Cloudflare Workers with env vars: INBOUND_URL (https://your-app/in/email/cloudflare) and INBOUND_SECRET.
import { toBase64 } from '../src/crypto.ts'
import { signCloudflareEmail } from '../src/providers/cloudflare-email.ts'
import { parseMimeEmail, type ParsedMimeEmail } from './mime.ts'

export interface EmailMessage {
  readonly from: string
  readonly to: string
  readonly headers: Headers
  readonly raw: ReadableStream<Uint8Array>
  readonly rawSize: number
}

export interface WorkerEnv {
  readonly INBOUND_URL: string
  readonly INBOUND_SECRET: string
}

/** Leaves comfortable headroom under `MOST_KNOCK` (3,000,000 bytes) in `inbox/post.ts`. */
export const MAX_FORWARD_BYTES = 2_700_000

/** Parses raw RFC 5322 / MIME bytes or text (re-exported wrapper over `parseMimeEmail`). */
export function parseRawEmail(raw: Uint8Array<ArrayBuffer> | string): ParsedMimeEmail {
  return parseMimeEmail(raw)
}

interface OutAttachment {
  readonly filename: string
  readonly contentType: string
  readonly contentBase64: string
  readonly contentDisposition?: string
  readonly contentId?: string
  readonly size: number
}

interface OmittedFile {
  readonly filename: string
  readonly contentType: string
  readonly size: number
}

/** Builds the JSON payload while staying under `maxBytes`: keeps the words, packs attachments that fit, and lists omitted file names + sizes. */
export function buildCloudflareForwardPayload(
  parsed: ParsedMimeEmail,
  envelope: { from: string; to: string; extraHeaders?: Record<string, string>; now?: number; eventId?: string },
  maxBytes = MAX_FORWARD_BYTES,
): { eventId: string; body: string } {
  const headers: Record<string, string> = { ...parsed.headers }
  if (envelope.extraHeaders) {
    for (const [k, v] of Object.entries(envelope.extraHeaders)) {
      const key = k.toLowerCase()
      if (!headers[key]) headers[key] = v
      else if (key === 'authentication-results' && !headers[key]!.includes(v)) {
        headers[key] = `${headers[key]}; ${v}`
      }
    }
  }
  const eventId = envelope.eventId || headers['message-id'] || crypto.randomUUID()
  const basePayload = {
    id: eventId,
    messageId: headers['message-id'] || eventId,
    from: headers.from || envelope.from,
    to: [envelope.to],
    subject: headers.subject ?? '',
    text: parsed.text,
    ...(parsed.html ? { html: parsed.html } : {}),
    headers,
    at: envelope.now ?? Date.now(),
  }

  const encoder = new TextEncoder()
  const attachments: OutAttachment[] = []
  const omittedAttachments: OmittedFile[] = []

  // First check baseline size; if HTML alone blows past the cap, drop HTML and keep plain text words.
  let core: Record<string, unknown> = { ...basePayload }
  if (encoder.encode(JSON.stringify(core)).byteLength > maxBytes && core.html) {
    const { html: _drop, ...withoutHtml } = core
    core = withoutHtml
  }
  let usedBytes = encoder.encode(JSON.stringify({ ...core, attachments: [], omittedAttachments: [] })).byteLength

  for (const att of parsed.attachments) {
    // Base64 expands 3 bytes into 4 characters plus ~160 bytes of JSON framing.
    const estBytes = Math.ceil(att.size / 3) * 4 + att.filename.length + att.contentType.length + 180
    if (usedBytes + estBytes <= maxBytes) {
      const packed: OutAttachment = {
        filename: att.filename,
        contentType: att.contentType,
        contentBase64: toBase64(att.bytes),
        ...(att.contentDisposition ? { contentDisposition: att.contentDisposition } : {}),
        ...(att.contentId ? { contentId: att.contentId } : {}),
        size: att.size,
      }
      const nextUsed = usedBytes + encoder.encode(JSON.stringify(packed)).byteLength + 1
      if (nextUsed <= maxBytes) {
        attachments.push(packed)
        usedBytes = nextUsed
        continue
      }
    }
    omittedAttachments.push({ filename: att.filename, contentType: att.contentType, size: att.size })
  }

  const finalObj = {
    ...core,
    ...(attachments.length ? { attachments } : {}),
    ...(omittedAttachments.length ? { omittedAttachments } : {}),
  }
  return { eventId, body: JSON.stringify(finalObj) }
}

export default {
  async email(message: EmailMessage, env: WorkerEnv): Promise<void> {
    const rawBytes = new Uint8Array(await new Response(message.raw).arrayBuffer())
    const parsed = parseMimeEmail(rawBytes)
    const extraHeaders: Record<string, string> = {}
    message.headers.forEach((value, key) => { extraHeaders[key.toLowerCase()] = value })
    const { eventId, body } = buildCloudflareForwardPayload(parsed, {
      from: message.from,
      to: message.to,
      extraHeaders,
    })
    const ts = Math.floor(Date.now() / 1000)
    const sigHeaders = await signCloudflareEmail(body, env.INBOUND_SECRET, ts, eventId)
    const res = await fetch(env.INBOUND_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...sigHeaders },
      body,
      signal: AbortSignal.timeout(25_000),
    })
    // Throw on anything other than 200 so Cloudflare returns a temporary failure and the sender retries.
    if (res.status !== 200) throw new Error(`Inbound forward failed: ${res.status}`)
  },
}
