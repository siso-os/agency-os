// origin: siso build. Inbound email wire (Resend Inbound & Cloudflare Email Routing): verified webhooks through createWebhookHandler,
// real Resend received-email fetch & on-demand attachment download, threading headers, quote folding, signature stripping,
// safe HTML (no scripts, outside pictures blocked until pressed), inline layout picture filter, DMARC unsure flag, bounce/auto-reply & anti-loop.
import {
  createWebhookHandler,
  fetchResendAttachment,
  fetchResendReceivedEmail,
  fromBase64,
  parseCloudflareEmail,
  parseResendWebhookNotice,
  verifyCloudflareEmail,
  verifyResendInbound,
  type InboundAttachment,
  type NormalizedInboundEmail,
  type OnceGate,
  type OmittedAttachment,
} from '@siso-blocks/connect'
import type { Lang } from '../base/model.ts'
import { plainly, type Attached, type Came, type Mail, type WireOut } from './wire.ts'

export interface EmailWireKeys {
  /** Resend Inbound webhook signing secret (whsec_...). Optional if only Cloudflare is used. */
  resendSecret?: string
  /** Cloudflare Email Routing worker shared secret. Optional if only Resend is used. */
  cloudflareSecret?: string
  /** The address customers forward or write to (e.g. hello@shop.example). */
  address?: string
}

/** Inline pictures referenced by `cid:` in the HTML and smaller than this are layout art, not thread files. */
const LAYOUT_IMAGE_MAX_BYTES = 15 * 1024

export const SENDING_ONLY_NOTE: Record<Lang, string> = {
  en: 'This message arrived at Resend, but its text could not be read. Give the Resend key full access in Settings, Outside services.',
  vi: 'Thư này đã đến Resend nhưng không đọc được nội dung. Hãy cấp toàn quyền cho khoá Resend trong Cài đặt, Dịch vụ bên ngoài.',
}

/** Strips Re:/Fwd:/Fw:/Trả lời:/Chuyển tiếp: prefixes repeatedly so replies match the same thread. */
export function normalizeSubject(subject: string): string {
  let s = subject.trim()
  const prefix = /^(?:(?:re|fwd?|aw|sv|antw|trả lời|tra loi|chuyển tiếp|chuyen tiep)\s*(?:\[\d+\])?:\s*|\[external\]\s*)+/i
  let prev = ''
  while (s !== prev) {
    prev = s
    s = s.replace(prefix, '').trim()
  }
  return s.replace(/\s+/g, ' ').toLowerCase()
}

/** Extracts RFC 5322 `<message-id>` tokens in order. */
export function parseMessageIds(header: string | undefined): string[] {
  if (!header) return []
  const matches = header.match(/<[^<>\s]+>/g)
  return matches ? [...new Set(matches.map((m) => m.trim()))] : []
}

const AUTO_FROM = /^(?:mailer-daemon|postmaster|no-?reply|donotreply|bounce|bounces|auto-?reply|notifications?)@/i
const AUTO_SUBJECT = /^(?:automatic reply|auto-?reply|out of office|ooo:|undeliverable|delivery status notification|mail delivery failed|returned mail|failure notice|trả lời tự động|ngoài văn phòng)\b/i

/** Recognises out-of-office auto-replies and delivery bounces so they are never answered automatically. */
export function isAutoOrBounce(email: Pick<NormalizedInboundEmail, 'from' | 'subject' | 'headers'>): boolean {
  const h = email.headers
  const autoSubmitted = (h['auto-submitted'] ?? '').trim().toLowerCase()
  if (autoSubmitted && autoSubmitted !== 'no') return true
  const precedence = (h.precedence ?? '').trim().toLowerCase()
  if (['bulk', 'junk', 'list', 'auto_reply', 'auto-reply'].includes(precedence)) return true
  if (h['x-auto-response-suppress'] || h['x-autoreply'] || h['x-autorespond'] || h['x-failed-recipients']) return true
  const returnPath = (h['return-path'] ?? '').trim()
  if (returnPath === '<>' || returnPath === '""') return true
  const contentType = (h['content-type'] ?? '').toLowerCase()
  if (contentType.includes('multipart/report') || contentType.includes('delivery-status')) return true
  if (AUTO_FROM.test(email.from)) return true
  if (AUTO_SUBJECT.test(email.subject.trim())) return true
  return false
}

/** Prevents mail loops: refuses anything carrying our own loop header or sent from one of our own addresses. */
export function isMailLoop(email: Pick<NormalizedInboundEmail, 'from' | 'headers'>, ourAddresses: readonly string[]): boolean {
  if (email.headers['x-inbox-loop']) return true
  const from = email.from.trim().toLowerCase()
  return ourAddresses.some((addr) => addr && addr.trim().toLowerCase() === from)
}

const QUOTE_CUTS = [
  /^On .+ wrote:\s*$/m,
  /^Vào .+ đã viết:\s*$/m,
  /^-{2,}\s*Original Message\s*-{2,}\s*$/im,
  /^-{2,}\s*Forwarded message\s*-{2,}\s*$/im,
  /^From:\s.+\r?\n(?:Sent|Date):\s.+$/m,
  /^_{10,}\s*$/m,
]

const SIG_CUTS = [
  /\r?\n-- \r?\n[\s\S]*$/,
  /\r?\n--\r?\n[\s\S]*$/,
  /\r?\nSent from my (?:iPhone|iPad|Android|Galaxy|Pixel|Mobile)[^\n]*\s*$/i,
  /\r?\nGet Outlook for (?:iOS|Android|Windows|Mac)[^\n]*\s*$/i,
  /\r?\nĐã gửi từ (?:iPhone|iPad|điện thoại)[^\n]*\s*$/i,
]

/** Folds quoted replies away and leaves standard email signatures out. */
export function splitBodyAndQuote(rawText: string): { body: string; quoted: string } {
  const normalized = rawText.replace(/\r\n/g, '\n')
  let cutAt = -1
  for (const re of QUOTE_CUTS) {
    const m = re.exec(normalized)
    if (m && (cutAt === -1 || m.index < cutAt)) cutAt = m.index
  }
  // Also fold trailing block of `> ` lines if no explicit header matched.
  if (cutAt === -1) {
    const lines = normalized.split('\n')
    let firstQuote = -1
    for (let i = 0; i < lines.length; i += 1) {
      if (/^\s*>/.test(lines[i]!)) {
        if (firstQuote === -1) firstQuote = i
      } else if (lines[i]!.trim() !== '') {
        firstQuote = -1
      }
    }
    if (firstQuote > 0) {
      const body = stripSignature(lines.slice(0, firstQuote).join('\n'))
      const quoted = lines.slice(firstQuote).join('\n').trim()
      return { body, quoted }
    }
  }
  const head = cutAt >= 0 ? normalized.slice(0, cutAt) : normalized
  const quoted = cutAt >= 0 ? normalized.slice(cutAt).trim() : ''
  return { body: stripSignature(head), quoted }
}

function stripSignature(text: string): string {
  let out = text
  for (const re of SIG_CUTS) out = out.replace(re, '')
  return out.trim()
}

/** Strips unsafe HTML (scripts, styles, iframes, handlers, javascript: URLs) and blocks outside pictures until pressed. */
export function sanitizeEmailHtml(rawHtml: string): { html: string; remoteImages: number; text: string } {
  let html = rawHtml
  // Remove active/dangerous elements with their content.
  html = html.replace(/<(script|style|iframe|object|embed|svg|form|head|meta|link|base|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
  html = html.replace(/<(script|style|iframe|object|embed|svg|form|input|button|meta|link|base)\b[^>]*\/?>/gi, '')
  // Remove inline event handlers (on*="...", on*='...', on*=word).
  html = html.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
  // Neutralize javascript:/vbscript:/data:text/html links.
  html = html.replace(/\b(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)[^"']*\2/gi, '$1="#"')
  // Remove Gmail / Outlook quoted blocks from primary HTML view.
  html = html.replace(/<div[^>]*class=["'][^"']*gmail_quote[^"']*["'][^>]*>[\s\S]*$/i, '')

  // Block external images (http/https) so tracking pixels and remote pictures never load until explicitly pressed.
  let remoteImages = 0
  html = html.replace(/<img\b([^>]*)>/gi, (_full, attrs: string) => {
    const srcMatch = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs)
    const src = (srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? '').trim()
    if (/^https?:\/\//i.test(src)) {
      remoteImages += 1
      const cleaned = attrs.replace(/\bsrc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, '').trim()
      const safeSrc = src.replace(/"/g, '&quot;')
      return `<img ${cleaned ? `${cleaned} ` : ''}data-blocked-src="${safeSrc}" src="">`
    }
    if (/^data:image\/(png|jpeg|gif|webp);base64,/i.test(src)) {
      return `<img${attrs}>`
    }
    return ''
  })

  // Derive plain text fallback from sanitized HTML.
  const text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return { html: html.trim(), remoteImages, text }
}

/** True when an attachment is a small (<15 KB) inline layout picture referenced by `cid:` in the HTML body. */
export function isLayoutCidPicture(att: InboundAttachment, rawHtml: string | undefined, byteSize: number | undefined): boolean {
  if (!att.contentId || !rawHtml) return false
  const cid = att.contentId.trim().replace(/^<|>$/g, '')
  if (!cid) return false
  if (byteSize === undefined || byteSize >= LAYOUT_IMAGE_MAX_BYTES) return false
  const escaped = cid.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`cid:${escaped}(?=["'\\s>]|$)`, 'i').test(rawHtml)
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${bytes} B`
}

function omittedNote(omitted: readonly OmittedAttachment[] | undefined, lang: Lang): string {
  if (!omitted?.length) return ''
  const list = omitted.map((f) => `${f.filename} (${formatSize(f.size)})`).join(', ')
  return lang === 'vi'
    ? `Tệp không đính kèm được (quá lớn): ${list}`
    : `Files not attached (too large): ${list}`
}

/** Converts a normalized inbound email into a workspace `Came` message, or null when it is a mail loop. */
export function emailToCame(email: NormalizedInboundEmail, ourAddresses: readonly string[] = [], lang: Lang = 'en'): Came | null {
  if (isMailLoop(email, ourAddresses)) return null
  const inReplyTo = parseMessageIds(email.headers['in-reply-to'])[0]
  const refs = [
    ...parseMessageIds(email.headers.references),
    ...(inReplyTo ? [inReplyTo] : []),
  ]
  const safeHtml = email.html ? sanitizeEmailHtml(email.html) : null
  const sourceText = email.text && email.text.trim() ? email.text : safeHtml?.text ?? ''
  const { body, quoted } = splitBodyAndQuote(sourceText)
  const auto = isAutoOrBounce(email)
  const unsure = !!email.auth?.dmarcFail

  const files: Attached[] = email.attachments.flatMap((att): Attached[] => {
    const inlineBytes = att.contentBase64 ? (() => { try { return fromBase64(att.contentBase64) } catch { return undefined } })() : undefined
    const byteSize = att.size ?? inlineBytes?.byteLength
    // Skip small inline layout images referenced by cid: in the HTML.
    if (isLayoutCidPicture(att, email.html, byteSize)) return []
    if (!inlineBytes && !att.url) return []
    return [{
      at: att.url ?? `inline:${att.filename}`,
      type: att.contentType,
      name: att.filename,
      ...(inlineBytes ? { inlineBytes } : {}),
      ...(byteSize !== undefined ? { size: byteSize } : {}),
    }]
  })

  const leftOut = omittedNote(email.omittedAttachments, lang)
  const baseWords = body || (files.length || leftOut ? '' : email.subject || '…')
  const words = [baseWords, leftOut].filter(Boolean).join('\n\n')

  return {
    id: email.messageId,
    at: email.at,
    who: {
      handle: email.from,
      ...(email.fromName ? { name: email.fromName } : {}),
    },
    words: words || '…',
    ...(inReplyTo ? { to: inReplyTo } : {}),
    ...(email.subject ? { subject: email.subject } : {}),
    ...(refs.length ? { refs: [...new Set(refs)] } : {}),
    ...(quoted ? { quoted } : {}),
    ...(safeHtml?.html ? { html: safeHtml.html } : {}),
    ...(safeHtml?.remoteImages ? { remoteImages: safeHtml.remoteImages } : {}),
    ...(auto ? { auto: true } : {}),
    ...(unsure ? { unsure: true } : {}),
    ...(files.length ? { files } : {}),
  }
}

export interface EmailWireOptions {
  ourAddresses?: () => Promise<readonly string[]> | readonly string[]
  /** Returns the Resend API key stored in the vault (`email`). */
  resendKey?: () => Promise<string | undefined> | string | undefined
  /** Override Resend API base URL (for pretend servers on 127.0.0.1). */
  resendApiBase?: string
  /** Current house language for plain notices. */
  lang?: () => Lang
  /** Persistent once-gate so `createWebhookHandler` returns 200 only after work is written down. */
  once?: OnceGate
  /** Delivers a parsed inbound email inside the webhook transaction before 200 is returned. */
  deliver?: (came: Came) => Promise<void>
  /** Records or clears a Resend key access issue (401/403 sending-only key). */
  onAccessProblem?: (problem: 'sending_only' | null) => Promise<void> | void
  fetch?: (input: string, init?: RequestInit) => Promise<Response>
  now?: () => number
}

/** Creates the inbound email wire (Resend Inbound + Cloudflare Email Routing) beside `wires/whatsapp.ts`. */
export function emailWire(keys: EmailWireKeys, options?: EmailWireOptions): WireOut {
  const clock = options?.now ?? Date.now
  const way = options?.fetch ?? fetch
  const getLang = (): Lang => options?.lang?.() ?? 'en'

  return {
    async read(request, raw): Promise<Mail> {
      if (request.method !== 'POST') return { answer: plainly('Method not allowed', 405) }
      const pathname = new URL(request.url).pathname
      const isResend = pathname.endsWith('/resend') || request.headers.has('svix-signature')
      const isCloudflare = pathname.endsWith('/cloudflare') || request.headers.has('x-email-signature')

      const provider: 'resend' | 'cloudflare' | null = isResend && keys.resendSecret
        ? 'resend'
        : isCloudflare && keys.cloudflareSecret
          ? 'cloudflare'
          : null
      if (!provider) return { answer: plainly('Invalid signature', 401) }

      const collected: Came[] = []
      const handler = createWebhookHandler<Record<string, unknown>>({
        providerId: provider === 'resend' ? 'resend-inbound' : 'cloudflare-email',
        verify: (req, bytes) =>
          provider === 'resend'
            ? verifyResendInbound(req, bytes, keys.resendSecret!)
            : verifyCloudflareEmail(req, bytes, keys.cloudflareSecret!),
        ...(options?.once ? { once: options.once } : {}),
        now: clock,
        async onEvent(event, payload) {
          const ours = [...(await options?.ourAddresses?.() ?? []), ...(keys.address ? [keys.address] : [])]
          const lang = getLang()
          let normalized: NormalizedInboundEmail | null = null

          if (provider === 'resend') {
            const parsedNotice = parseResendWebhookNotice(payload, event.id)
            if (parsedNotice.kind === 'ignore') return
            const notice = parsedNotice.notice
            const apiKey = (await options?.resendKey?.())?.trim() ?? ''
            if (!apiKey) {
              await options?.onAccessProblem?.('sending_only')
              normalized = {
                id: notice.emailId,
                messageId: notice.messageId,
                from: notice.from,
                to: notice.to,
                ...(notice.cc ? { cc: notice.cc } : {}),
                subject: notice.subject,
                text: SENDING_ONLY_NOTE[lang],
                headers: {},
                attachments: [],
                at: notice.at,
              }
            } else {
              const fetched = await fetchResendReceivedEmail({
                emailId: notice.emailId,
                apiKey,
                ...(options?.resendApiBase ? { apiBase: options.resendApiBase } : {}),
                fetch: way,
              })
              if (!fetched.ok) {
                if (fetched.kind === 'forbidden') {
                  await options?.onAccessProblem?.('sending_only')
                  normalized = {
                    id: notice.emailId,
                    messageId: notice.messageId,
                    from: notice.from,
                    to: notice.to,
                    ...(notice.cc ? { cc: notice.cc } : {}),
                    subject: notice.subject,
                    text: SENDING_ONLY_NOTE[lang],
                    headers: {},
                    attachments: [],
                    at: notice.at,
                  }
                } else {
                  // Network, 5xx, 429: throw so `createWebhookHandler` answers 500 and Resend retries.
                  throw new Error(`Resend receive fetch failed (${fetched.status ?? 'network'})`)
                }
              } else {
                await options?.onAccessProblem?.(null)
                normalized = fetched.email
              }
            }
          } else {
            normalized = parseCloudflareEmail(payload, event.id)
          }

          if (!normalized) return
          const came = emailToCame(normalized, ours, lang)
          if (!came) return
          if (options?.deliver) await options.deliver(came)
          else collected.push(came)
        },
      })

      const answer = await handler.handle(request, raw)
      return { answer, ...(collected.length ? { came: collected } : {}) }
    },

    // Outbound email replies go through existing `server/send.ts` (switches, quiet hours, stop list).
    async send() {
      return { error: 'use_send', sure: true }
    },

    async bring(file: Attached) {
      if (file.inlineBytes) return { bytes: file.inlineBytes, type: file.type }
      const match = /^resend:([^/]+)\/([^/]+)$/.exec(file.at)
      if (!match) return null
      const apiKey = (await options?.resendKey?.())?.trim() ?? ''
      if (!apiKey) return null
      return fetchResendAttachment({
        emailId: match[1]!,
        attachmentId: match[2]!,
        apiKey,
        ...(options?.resendApiBase ? { apiBase: options.resendApiBase } : {}),
        fetch: way,
      })
    },

    async state() {
      return keys.resendSecret || keys.cloudflareSecret
        ? { ...(keys.address ? { line: keys.address } : {}) }
        : { why: 'off' }
    },
  }
}
