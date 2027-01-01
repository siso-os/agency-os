// origin: siso build. Messenger and Instagram through Meta's official Graph API (`object: "page"` / `"instagram"`).
// Webhook signature check, echo skip, and 24-hour messaging rule follow Chatwoot (MIT, LICENSE-chatwoot.txt).
// No account is created here; the shop supplies its own Meta Page/IG ID, token, app secret, and verify token.

import { isFree } from '../inbox/threads.ts'
import { GRAPH, equal, signed } from './whatsapp.ts'
import { plainly, type Attached, type Became, type Came, type Mail, type Out, type Sent, type WireOut } from './wire.ts'

export type MetaChannel = 'messenger' | 'instagram'
/** `pageId`: Facebook Page ID (Messenger) or Instagram Professional Account ID (Instagram). `key`: Page/IG access token. `secret`: App Secret. `check`: webhook verify token. */
export interface MetaKeys { pageId: string; key: string; secret: string; check: string }
type Fetch = (input: string, init?: RequestInit) => Promise<Response>
type Json = Record<string, any>

const words = new TextEncoder()
const ID = /^\d{5,32}$/
const MEDIA_HOSTS = ['.fbsbx.com', '.fbcdn.net', '.cdninstagram.com', '.instagram.com', '.facebook.com']
const KIND_MIME: Record<string, string> = {
  image: 'image/jpeg',
  video: 'video/mp4',
  audio: 'audio/mp4',
  file: 'application/octet-stream',
}

/** Ensures attachment downloads only hit Meta's own CDNs over HTTPS. */
export function metaShelf(address: string): URL | null {
  if (!URL.canParse(address)) return null
  const url = new URL(address)
  return url.protocol === 'https:' && !url.username && !url.password && !url.port && MEDIA_HOSTS.some((host) => url.hostname.toLowerCase().endsWith(host)) ? url : null
}

/** Parses one recorded Messenger (`object: "page"`) or Instagram (`object: "instagram"`) webhook payload. */
export function openMeta(body: Json, channel: MetaChannel, pageId: string): Omit<Mail, 'answer'> {
  const came: Came[] = [], became: Became[] = [], marks: NonNullable<Mail['marks']> = [], moved: NonNullable<Mail['moved']> = []
  const expected = channel === 'messenger' ? 'page' : 'instagram'
  if (body?.object !== expected) return { came, became, marks, moved }

  for (const entry of (body.entry as Json[]) ?? []) {
    const entryId = String(entry?.id ?? '')
    for (const event of (entry?.messaging as Json[]) ?? []) {
      const senderId = String(event?.sender?.id ?? '').trim()
      const recipientId = String(event?.recipient?.id ?? entryId).trim()
      if (!ID.test(senderId)) continue
      // Skip echoes of our own outgoing messages and events sent by our own Page/IG account.
      if (event?.message?.is_echo === true || senderId === pageId || (entryId && senderId === entryId)) continue

      const at = Number(event?.timestamp) || Date.now()
      const line = ID.test(recipientId) && recipientId !== pageId ? recipientId : undefined
      const who = { user: senderId }

      if (event?.reaction?.mid) {
        marks.push({ on: String(event.reaction.mid), who, mark: event.reaction.action === 'unreact' ? '' : String(event.reaction.emoji ?? '') })
        continue
      }

      if (event?.delivery?.mids && Array.isArray(event.delivery.mids)) {
        for (const mid of event.delivery.mids) {
          if (typeof mid === 'string' && mid) became.push({ id: mid, state: 'delivered' })
        }
        continue
      }

      if (event?.postback) {
        const title = String(event.postback.title ?? event.postback.payload ?? '').trim()
        const mid = String(event.postback.mid ?? `pb-${senderId}-${at}`)
        if (title) {
          came.push({ id: mid, at, who, words: title, ...(event.postback.payload ? { press: String(event.postback.payload) } : {}), ...(line ? { line } : {}) })
        }
        continue
      }

      const message = event?.message as Json | undefined
      if (!message || message.is_deleted || message.is_unsupported) continue
      const mid = String(message.mid ?? '').trim()
      if (!mid) continue

      const files: Attached[] = []
      let place: Came['place'] | undefined
      for (const att of (message.attachments as Json[]) ?? []) {
        const kind = String(att?.type ?? '')
        const payload = att?.payload ?? {}
        if (kind === 'location' && payload.coordinates) {
          place = { lat: Number(payload.coordinates.lat), lng: Number(payload.coordinates.long), ...(att.title ? { name: String(att.title) } : {}) }
        } else if (kind in KIND_MIME && typeof payload.url === 'string' && metaShelf(payload.url)) {
          files.push({ at: payload.url, type: KIND_MIME[kind]!, ...(payload.title ? { name: String(payload.title) } : {}) })
        }
      }

      const text = String(message.text ?? '')
      if (!text && !files.length && !place) continue
      came.push({
        id: mid,
        at,
        who,
        words: text,
        ...(files.length ? { files } : {}),
        ...(place ? { place } : {}),
        ...(message.quick_reply?.payload ? { press: String(message.quick_reply.payload) } : {}),
        ...(message.reply_to?.mid ? { to: String(message.reply_to.mid) } : {}),
        ...(line ? { line } : {}),
      })
    }
  }
  return { came, became, marks, moved }
}

/** Shapes the outbound Graph API send payload for Messenger or Instagram (standard 24h RESPONSE). */
export function shapedMeta({ turn, thread }: Pick<Out, 'turn' | 'thread'>): Json | null {
  const user = thread.who.user?.trim()
  if (!user || !ID.test(user)) return null
  if (!turn.words.trim()) return null
  return {
    recipient: { id: user },
    messaging_type: 'RESPONSE',
    message: { text: turn.words.slice(0, 2_000) },
  }
}

export function metaWire(channel: MetaChannel, keys: MetaKeys, ask: Fetch = fetch): WireOut {
  const auth = { authorization: `Bearer ${keys.key}` }
  const target = ID.test(keys.pageId) ? keys.pageId : 'me'
  const fields = channel === 'instagram' ? 'id,username,name' : 'id,name'

  return {
    async read(request, raw) {
      const { searchParams: said } = new URL(request.url)
      if (request.method === 'GET') {
        const ok = said.get('hub.mode') === 'subscribe' && !!keys.check && equal(words.encode(said.get('hub.verify_token') ?? ''), words.encode(keys.check))
        return { answer: ok ? plainly(said.get('hub.challenge') ?? '') : plainly('No.', 403) }
      }
      if (!(await signed(raw, request.headers.get('x-hub-signature-256'), keys.secret))) {
        return { answer: plainly('No.', 401) }
      }
      let body: unknown
      try { body = JSON.parse(new TextDecoder().decode(raw)) } catch { return { answer: plainly('No.', 400) } }
      return { answer: plainly('ok'), ...openMeta((body ?? {}) as Json, channel, keys.pageId) }
    },

    async send(out): Promise<Sent> {
      if (!isFree(out.thread)) return { error: '2018278', sure: true }
      const body = shapedMeta(out)
      if (!body) return { error: 'nobody', sure: true }
      try {
        const answer = await ask(`${GRAPH}/${target}/messages`, {
          method: 'POST',
          headers: { ...auth, 'content-type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(30_000),
        })
        const said = (await answer.json().catch(() => ({}))) as Json
        const id = said.message_id ?? said.messages?.[0]?.id
        if (answer.ok && id) return { id: String(id) }
        return said.error?.code ? { error: String(said.error.code), sure: true } : { error: 'unsure', sure: false }
      } catch {
        return { error: 'unsure', sure: false }
      }
    },

    async bring(file: Attached) {
      const at = metaShelf(file.at)
      if (!at) return null
      const answer = await ask(at.toString(), { redirect: 'manual', signal: AbortSignal.timeout(60_000) })
      if (!answer.ok || Number(answer.headers.get('content-length') ?? 0) > 25e6) return null
      const type = String(answer.headers.get('content-type') ?? file.type).split(';')[0]!.trim()
      return { bytes: new Uint8Array(await answer.arrayBuffer()), type }
    },

    async state() {
      try {
        const answer = await ask(`${GRAPH}/${target}?fields=${fields}`, { headers: auth, signal: AbortSignal.timeout(20_000) })
        const body = (await answer.json().catch(() => ({}))) as Json
        if (!answer.ok) return { why: String(body.error?.code ?? answer.status) }
        return { line: String(body.username ? `@${body.username}` : body.name ?? keys.pageId) }
      } catch {
        return { why: '131016' }
      }
    },
  }
}
