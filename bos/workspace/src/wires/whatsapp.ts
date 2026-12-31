// origin: siso build. WhatsApp, as Meta's Cloud API speaks it. Who somebody is and which addresses a file may come from are after
// ArnasDon/wacrm (MIT, LICENSE-wacrm.txt). https://developers.facebook.com/documentation/business-messaging/whatsapp
import { touchFrom } from '../came/route.ts'
import { blanksOf } from '../inbox/threads.ts'
import { digits } from '../base/phones.ts'
import { plainly, type Attached, type Became, type Came, type Mail, type Out, type Sender, type Sent, type WireOut } from './wire.ts'

/** The newest one on 4 November 2026. Meta keeps each for about two years. */
export const GRAPH = 'https://graph.facebook.com/v27.0'
/** `number` and `account` are Meta's ids; `key` sends, `secret` signs what comes, `check` is our own word for the first knock. */
export interface Keys { number: string; account: string; key: string; secret: string; check: string }
type Fetch = (input: string, init?: RequestInit) => Promise<Response>

const words = new TextEncoder()
/** As long for a wrong one as for a right one, so nobody can guess it letter by letter. */
export function equal(a: Uint8Array, z: Uint8Array): boolean {
  let off = a.length ^ z.length
  for (let n = 0; n < z.length; n += 1) off |= (a[n % (a.length || 1)] ?? 0) ^ z[n]!
  return off === 0
}
/** Meta signs the body as it was sent, byte for byte: read it as words first and a right one looks wrong. */
export async function signed(raw: Uint8Array<ArrayBuffer>, header: string | null, secret: string): Promise<boolean> {
  const hex = /^sha256=([0-9a-f]{64})$/i.exec(header ?? '')?.[1]
  if (!hex || !secret) return false
  const key = await crypto.subtle.importKey('raw', words.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return equal(Uint8Array.from(hex.match(/../g)!, (two) => parseInt(two, 16)), new Uint8Array(await crypto.subtle.sign('HMAC', key, raw)))
}

/** Meta's own name for somebody in this business: "US.1349…", "US.ENT.1181…". A number never has a dot. */
const USER = /^[a-z]{2}\.(?:ENT\.)?[a-z0-9]{4,}$/i
const user = (said: unknown) => (typeof said === 'string' && USER.test(said.trim()) ? said.trim() : undefined)
type Json = Record<string, any>
export function whoIs(message: Json, contact?: Json): Sender {
  const phone = digits(String(message.from ?? contact?.wa_id ?? '')), id = user(message.from_user_id) ?? user(contact?.user_id), handle = String(contact?.profile?.username ?? '').trim().replace(/^@/, ''), name = String(contact?.profile?.name ?? '').trim()
  return { ...(phone ? { phone } : {}), ...(id ? { user: id } : {}), ...(handle ? { handle } : {}), ...(name ? { name } : {}) }
}

const FILES = ['image', 'video', 'audio', 'document', 'sticker']
/** Something they sent, or nothing when there is nobody or nothing in it. */
function cameOf(message: Json, contact: Json | undefined): Came | null {
  const who = whoIs(message, contact), kind = String(message.type ?? ''), id = String(message.id ?? '')
  if (!id || (!who.phone && !who.user)) return null
  const base = { id, at: Number(message.timestamp) * 1000 || Date.now(), who, words: '', ...((touch) => (touch ? { touch } : {}))(touchFrom(message.referral, Number(message.timestamp) * 1000 || Date.now())), ...(message.context?.id ? { to: String(message.context.id) } : {}) }
  if (kind === 'text') return { ...base, words: String(message.text?.body ?? '') }
  if (FILES.includes(kind)) { const file = message[kind] ?? {}; return { ...base, words: String(file.caption ?? ''), files: [{ at: String(file.id ?? ''), type: String(file.mime_type ?? 'application/octet-stream').split(';')[0]!.trim(), ...(file.filename ? { name: String(file.filename) } : {}) }] } }
  if (kind === 'location') { const { latitude, longitude, name, address } = message.location ?? {}; return { ...base, place: { lat: Number(latitude), lng: Number(longitude), ...(name ? { name: String(name) } : {}), ...(address ? { address: String(address) } : {}) } } }
  if (kind === 'contacts') return { ...base, card: (message.contacts as Json[] ?? []).map((one) => { const phone = String(one.phones?.[0]?.wa_id ?? one.phones?.[0]?.phone ?? ''); return { name: String(one.name?.formatted_name ?? phone), ...(phone ? { phone: digits(phone) } : {}) } }) }
  // A button of a ready message, a button or a line of a list: what was on it is what they say.
  if (kind === 'button') return { ...base, words: String(message.button?.text ?? '') }
  if (kind === 'interactive') { const one = message.interactive?.button_reply ?? message.interactive?.list_reply; return { ...base, words: String(one?.title ?? ''), ...(one?.id ? { press: String(one.id) } : {}) } }
  if (kind === 'order') return { ...base, words: [message.order?.text, ...(message.order?.product_items as Json[] ?? []).map((one) => `${one.quantity} × ${one.product_retailer_id}`)].filter(Boolean).join('\n') }
  // What WhatsApp itself cannot hand over (a poll, a picture seen once) still means that somebody wrote.
  return { ...base, words: kind === 'system' ? '' : '…' }
}
/** Meta's name for a number: digits, and nothing else goes into an address of theirs. */
const NUMBER = /^\d{5,25}$/
const STATES = new Set(['sent', 'delivered', 'read', 'failed'])
/** All that is in one knock. Meta packs several together, sends some twice, and in no order it promises. */
export function open(body: Json, number: string, ours: (shown: string) => boolean = () => false): Omit<Mail, 'answer'> {
  const came: Came[] = [], became: Became[] = [], marks: NonNullable<Mail['marks']> = [], moved: NonNullable<Mail['moved']> = []
  if (body.object !== 'whatsapp_business_account') return { came, became, marks, moved }
  for (const { field, value } of (body.entry as Json[] ?? []).flatMap((one) => (one.changes as Json[]) ?? [])) {
    // Another number of the same business knocks at the same door: it is let in when one of our accounts answers on it.
    const here = String(value?.metadata?.phone_number_id ?? ''), shown = digits(String(value?.metadata?.display_phone_number ?? '')), line = here === number ? undefined : here
    if (field !== 'messages' || !value || (line !== undefined && !(NUMBER.test(line) && shown && ours(shown)))) continue
    const contacts = (value.contacts as Json[]) ?? []
    for (const message of (value.messages as Json[]) ?? []) {
      const contact = contacts.find((one) => (message.from && one.wa_id === message.from) || (message.from_user_id && one.user_id === message.from_user_id)) ?? (contacts.length === 1 ? contacts[0] : undefined)
      if (message.type === 'reaction') { marks.push({ on: String(message.reaction?.message_id ?? ''), who: whoIs(message, contact), mark: String(message.reaction?.emoji ?? '') }); continue }
      if (message.type === 'system') {
        const { type, wa_id, user_id, previous_user_id } = message.system ?? {}, was: Sender = { ...(message.from ? { phone: digits(String(message.from)) } : {}), ...(user(previous_user_id) ? { user: user(previous_user_id) } : {}) }, now: Sender = { ...(wa_id ? { phone: digits(String(wa_id)) } : {}), ...(user(user_id) ? { user: user(user_id) } : {}) }
        if (/^user_changed_/.test(String(type)) && (was.phone || was.user) && (now.phone || now.user)) moved.push({ was, now })
        continue
      }
      const one = cameOf(message, contact)
      if (one) came.push({ ...one, ...(shown ? { number: shown } : {}), ...(line ? { line, ...(one.files ? { files: one.files.map((file) => ({ ...file, line })) } : {}) } : {}) })
    }
    // "played" is a voice note they listened to: read, for us.
    for (const one of (value.statuses as Json[]) ?? []) { const state = one.status === 'played' ? 'read' : String(one.status); if (one.id && STATES.has(state)) became.push({ id: String(one.id), state: state as Became['state'], ...(one.biz_opaque_callback_data ? { key: String(one.biz_opaque_callback_data) } : {}), ...(state === 'failed' ? { error: String(one.errors?.[0]?.code ?? '') } : {}) }) }
  }
  return { came, became, marks, moved }
}

/** What WhatsApp takes as itself, and how big; everything else goes as a file. */
const TAKES: [test: RegExp, as: string, most: number][] = [[/^image\/(jpeg|png)$/, 'image', 5e6], [/^video\/(mp4|3gpp)$/, 'video', 16e6], [/^audio\/(aac|amr|mpeg|mp4|ogg)$/, 'audio', 16e6]]
export const goesAs = (type: string, size: number) => TAKES.find(([test, , most]) => test.test(type) && size <= most)?.[1] ?? (size <= 100e6 ? 'document' : null)
/** The message as Meta wants it. `biz_opaque_callback_data` is our own name for it, and comes back with everything that becomes of it. */
export function shaped({ turn, thread, to, ready }: Pick<Out, 'turn' | 'thread' | 'to' | 'ready'>, media?: { id: string; as: string; name: string }): Json | null {
  const { phone, user: id } = thread.who
  if (!phone && !id) return null
  const base = { messaging_product: 'whatsapp', recipient_type: 'individual', ...(phone ? { to: phone } : { recipient: id }), biz_opaque_callback_data: turn.id, ...(to ? { context: { message_id: to } } : {}) }
  if (ready) {
    const names = blanksOf(ready.words), filled = turn.ready?.blanks ?? [], counted = names.every((one) => /^\d+$/.test(one))
    return { ...base, type: 'template', template: { name: ready.name, language: { code: ready.lang }, ...(names.length ? { components: [{ type: 'body', parameters: names.map((name, n) => ({ type: 'text', ...(counted ? {} : { parameter_name: name }), text: filled[n] ?? '' })) }] } : {}) } }
  }
  if (media) return { ...base, type: media.as, [media.as]: { id: media.id, ...(turn.words && media.as !== 'audio' ? { caption: turn.words } : {}), ...(media.as === 'document' ? { filename: media.name } : {}) } }
  return { ...base, type: 'text', text: { body: turn.words, preview_url: /https?:\/\//.test(turn.words) } }
}
const MEDIA = /^\d{1,32}$/, HOSTS = ['.fbsbx.com', '.fbcdn.net', '.whatsapp.net']
/** Only Meta's own shelves are ever asked, with our key in the hand. */
export function shelf(address: string, from?: string): URL | null {
  if (!URL.canParse(address, from)) return null
  const url = new URL(address, from)
  return url.protocol === 'https:' && !url.username && !url.password && !url.port && HOSTS.some((host) => url.hostname.toLowerCase().endsWith(host)) ? url : null
}

const MOST = 100e6
export function whatsapp(keys: Keys, ask: Fetch = fetch, ours?: (shown: string) => boolean): WireOut & { ready(): Promise<{ name: string; lang: string; words: string; state: 'asked' | 'yes' | 'no'; why?: string }[]> } {
  const auth = { authorization: `Bearer ${keys.key}` }
  const get = async (path: string) => { const answer = await ask(`${GRAPH}/${path}`, { headers: auth, signal: AbortSignal.timeout(20_000) }); const body = (await answer.json()) as Json; if (!answer.ok) throw new Error(String(body.error?.code ?? answer.status)); return body }
  const from = (line: string | undefined) => (line && NUMBER.test(line) ? line : keys.number)
  return {
    async read(request, raw) {
      const { searchParams: said } = new URL(request.url)
      if (request.method === 'GET') return { answer: said.get('hub.mode') === 'subscribe' && keys.check && equal(words.encode(said.get('hub.verify_token') ?? ''), words.encode(keys.check)) ? plainly(said.get('hub.challenge') ?? '') : plainly('No.', 403) }
      if (!(await signed(raw, request.headers.get('x-hub-signature-256'), keys.secret))) return { answer: plainly('No.', 401) }
      let body: unknown
      try { body = JSON.parse(new TextDecoder().decode(raw)) } catch { return { answer: plainly('No.', 400) } }
      return { answer: plainly('ok'), ...open((body ?? {}) as Json, keys.number, ours) }
    },
    async send(out): Promise<Sent> {
      let media: { id: string; as: string; name: string } | undefined
      try {
        if (out.file) {
          const as = goesAs(out.file.type, out.file.bytes.length)
          if (!as) return { error: 'big', sure: true }
          const form = new FormData()
          form.set('messaging_product', 'whatsapp'); form.set('type', out.file.type); form.set('file', new Blob([out.file.bytes], { type: out.file.type }), out.file.name)
          const answer = await ask(`${GRAPH}/${from(out.thread.line)}/media`, { method: 'POST', headers: auth, body: form, signal: AbortSignal.timeout(60_000) }), body = (await answer.json().catch(() => ({}))) as Json
          if (!answer.ok || !body.id) return { error: String(body.error?.code ?? answer.status), sure: true }
          media = { id: String(body.id), as, name: out.file.name }
        }
      } catch { return { error: '131016', sure: true } }
      const body = shaped(out, media)
      if (!body) return { error: 'nobody', sure: true }
      try {
        const answer = await ask(`${GRAPH}/${from(out.thread.line)}/messages`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000) }), said = (await answer.json().catch(() => ({}))) as Json, id = said.messages?.[0]?.id
        if (answer.ok && id) return { id: String(id) }
        // Meta said no: it did not go. A broken answer of its machines says nothing either way.
        return said.error?.code ? { error: String(said.error.code), sure: true } : { error: 'unsure', sure: false }
      } catch { return { error: 'unsure', sure: false } }
    },
    async bring(file: Attached) {
      if (!MEDIA.test(file.at)) return null
      const { url, mime_type } = await get(`${file.at}?phone_number_id=${from(file.line)}`)
      let at = shelf(String(url ?? ''))
      // Followed by hand, so our key never goes to an address that is not Meta's.
      for (let hop = 0; at && hop < 4; hop += 1) {
        const answer: Response = await ask(at.toString(), { headers: auth, redirect: 'manual', signal: AbortSignal.timeout(60_000) })
        if (answer.status >= 300 && answer.status < 400) { at = shelf(answer.headers.get('location') ?? '', at.toString()); continue }
        if (!answer.ok || Number(answer.headers.get('content-length') ?? 0) > MOST) return null
        return { bytes: new Uint8Array(await answer.arrayBuffer()), type: String(mime_type ?? file.type).split(';')[0]!.trim() }
      }
      return null
    },
    async state() { try { const one = await get(`${keys.number}?fields=display_phone_number,verified_name`); return { line: String(one.display_phone_number ?? '') } } catch (error) { return { why: error instanceof Error && /^\d+$/.test(error.message) ? error.message : '131016' } } },
    /** The ready messages of the account that are words with blanks. One with a picture on top is left out: we could not fill it. */
    async ready() {
      const out: Awaited<ReturnType<ReturnType<typeof whatsapp>['ready']>> = []
      for (let after = '', page = 0; page < 10; page += 1) {
        const body = await get(`${keys.account}/message_templates?fields=name,language,status,rejected_reason,components&limit=100${after ? `&after=${encodeURIComponent(after)}` : ''}`)
        for (const one of (body.data as Json[]) ?? []) {
          const parts = (one.components as Json[]) ?? [], text = String(parts.find((part) => part.type === 'BODY')?.text ?? ''), others = parts.filter((part) => part.type !== 'BODY')
          if (!text || others.some((part) => (part.type === 'HEADER' && (part.format !== 'TEXT' || /\{\{/.test(String(part.text)))) || JSON.stringify(part.buttons ?? '').includes('{{'))) continue
          const state = String(one.status).toUpperCase(), why = String(one.rejected_reason ?? 'NONE')
          out.push({ name: String(one.name), lang: String(one.language), words: text, state: state === 'APPROVED' ? 'yes' : state === 'PENDING' || state === 'IN_APPEAL' ? 'asked' : 'no', ...(why === 'NONE' ? {} : { why }) })
        }
        after = body.paging?.next ? String(body.paging.cursors?.after ?? '') : ''
        if (!after) break
      }
      return out
    },
  }
}
