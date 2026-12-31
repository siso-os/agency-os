// origin: partner. How a message leaves, one entry for each outside service. An answer is one of four: it took it, it will never take it, not
// now, or nobody can say. A service that can be asked whether it has a message already is asked; what it says is never written down.
import { basic } from './try-key.ts'
import { buildZaloOaEnvelope } from '../comms-router/index.ts'
import { GRAPH } from '../wires/whatsapp.ts'
import type { Values } from './vault.ts'
import { tokenOver, withToken } from './zalo.ts'

export interface Parcel { /** Its own name, the same however often it is tried. */ id: string; to: string; head?: string; words: string; /** The same laid out, for a mail program that draws it. */ html?: string; /** Whom it is from, as people know it. */ house: string; /** The page behind its one button. */ link?: { words: string; to: string }; /** Buttons that answer here: the name each comes back with (`server/chats.ts`), and what stands on it. */ buttons?: [name: string, words: string][]; /** Where they say that they want no more of these. */ stop?: string; /** Extra email headers (In-Reply-To, References, Message-ID, X-Inbox-Loop). */ headers?: Record<string, string>; /** Base64 file attachments sent with an email (e.g. CSV or XLSX reports). */ files?: { name: string; content: string; type?: string }[] }
export type Went = { ref: string } | { no: true; /** They told the service themselves that they want nothing from us. */ stops?: true } | { later: 'busy' | 'keys' | /** It never left our own house, so it was no try. */ 'away' } | { unsure: true }
export interface Carry {
  send(one: Parcel, values: Values, way: typeof fetch): Promise<Went>
  /** Does it have this one? Only said when it could look through all of them. */
  has?(one: Parcel, values: Values, since: number, way: typeof fetch): Promise<{ ref: string } | 'no' | 'unsure'>
  /** The same name sent again within so long is one message there, so asking is sending. */
  once?: number
}
const LASTS = 15_000, HOUR = 3_600_000
/** It never got as far as them: no name found, no way there, or nobody picked up. A line that broke after that may have carried it, so that is not in here. */
const NOT_OUT = new Set(['ENOTFOUND', 'ECONNREFUSED', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'ENETDOWN', 'EHOSTDOWN', 'UND_ERR_CONNECT_TIMEOUT'])
const notOut = (error: unknown): boolean => {
  const cause = (error as { cause?: { code?: string; syscall?: string; errors?: { syscall?: string }[] } }).cause
  if (!cause?.code) return false
  // Tried on each of their addresses at once, it is one error that holds the others.
  const calls = cause.errors?.length ? cause.errors.map((one) => one.syscall) : [cause.syscall]
  return NOT_OUT.has(cause.code) || (cause.code === 'ETIMEDOUT' && calls.every((call) => call === 'connect'))
}
type Body = Record<string, unknown>
async function talk(way: typeof fetch, to: string, init: RequestInit): Promise<{ status: number; body: Body } | { later: 'away' } | { unsure: true }> {
  try {
    const answer = await way(to, { ...init, redirect: 'manual', signal: AbortSignal.timeout(LASTS) }), text = (await answer.text()).slice(0, 2_000_000)
    let body: unknown = null
    try { body = JSON.parse(text) } catch { /* what is no JSON says nothing we know */ }
    return { status: answer.status, body: (body && typeof body === 'object' ? body : {}) as Body }
  } catch (error) { return notOut(error) ? { later: 'away' } : { unsure: true } }
}
/** What every one of them means by its number, where it says nothing better. */
const means = (status: number): Went => (status === 401 || status === 403 ? { later: 'keys' } : status === 429 || status === 408 || status === 425 ? { later: 'busy' } : status >= 400 && status < 500 ? { no: true } : { unsure: true })
const json = (body: unknown, more: Record<string, string> = {}): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json', ...more }, body: JSON.stringify(body) })
const oneLine = (words: string) => words.replace(/[\r\n\t]+/g, ' ').trim()

/** What stands under a message on Telegram: its answers beside each other, and the page behind it. */
export const underneath = ({ buttons, link }: Pick<Parcel, 'buttons' | 'link'>) => ({ inline_keyboard: [...(buttons?.length ? [buttons.map(([name, text]) => ({ text, callback_data: name }))] : []), ...(link ? [[{ text: link.words, url: link.to }]] : [])] })
/** A message with something to press, as WhatsApp wants it: three answers at most, or one page. */
export const pressable = (words: string, { buttons, link }: Pick<Parcel, 'buttons' | 'link'>): Body => (buttons?.length ? { type: 'interactive', interactive: { type: 'button', body: { text: words.slice(0, 1024) }, action: { buttons: buttons.slice(0, 3).map(([id, title]) => ({ type: 'reply', reply: { id, title: title.slice(0, 20) } })) } } }
  : link ? { type: 'interactive', interactive: { type: 'cta_url', body: { text: words.slice(0, 1024) }, action: { name: 'cta_url', parameters: { display_text: link.words.slice(0, 20), url: link.to } } } } : { type: 'text', text: { body: words } })

/** What Zalo says by its number when it is too much just now. The rest, but for a token that is over, will never get there. */
const ZALO_BUSY = new Set([-32, -200, -211, -218])
export const CARRY: Record<'email' | 'sms' | 'telegram' | 'whatsapp' | 'zalo', Carry> = {
  // Only to our own people, from `server/chats.ts`. A word to somebody who wrote to the account has no buttons and no card: what can be answered stands
  // in the words themselves (https://docs.zaloplatforms.com/docs/OA/tin-nhan/tin-tu-van/gui-tin-tu-van-dang-van-ban).
  zalo: {
    async send({ to, words, link }, values, way) {
      const text = `${words}${link ? `\n\n${link.words}: ${link.to}` : ''}`
      const said = await withToken(values, (token) => talk(way, 'https://openapi.zalo.me/v3.0/oa/message/cs', json(buildZaloOaEnvelope({ recipientUserId: to, text: text.length > 2000 ? `${text.slice(0, 1999)}…` : text }), { access_token: token })), (one) => 'status' in one && tokenOver(one.body.error))
      if (!('status' in said)) return said
      if (said.status !== 200) return means(said.status)
      const { error, data } = said.body as { error?: number; data?: { message_id?: unknown } }, id = data?.message_id
      return error === 0 && id !== undefined ? { ref: String(id) } : tokenOver(error) ? { later: 'keys' } : ZALO_BUSY.has(error!) ? { later: 'busy' } : { no: true }
    },
  },
  // Only to our own people, from `server/chats.ts`. What goes to a customer is a turn of their talk, and leaves through the inbox.
  whatsapp: {
    async send({ to, words, ...more }, { number, key }, way) {
      const said = await talk(way, `${GRAPH}/${number}/messages`, json({ messaging_product: 'whatsapp', recipient_type: 'individual', ...(to.includes('.') ? { recipient: to } : { to }), ...pressable(words, more) }, { authorization: `Bearer ${key}` }))
      if (!('status' in said)) return said
      const id = (said.body.messages as { id?: string }[] | undefined)?.[0]?.id
      return said.status === 200 && id ? { ref: id } : means(said.status)
    },
  },
  email: {
    once: 23 * HOUR,
    async send({ id, to, head, words, html, house, stop, headers: extra, files }, { key, from }, way) {
      const name = oneLine(house).replace(/["<>\\,;:@()[\]]/g, ' ').trim()
      const headers = { ...(extra ?? {}), ...(stop ? { 'List-Unsubscribe': `<${stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : {}) }
      const attachments = files?.length ? files.map((one) => ({ filename: one.name, content: one.content })) : undefined
      const said = await talk(way, 'https://api.resend.com/emails', json({ from: name ? `${name} <${from}>` : from, to: [to], subject: oneLine(head ?? house), text: words, ...(html ? { html } : {}), ...(Object.keys(headers).length ? { headers } : {}), ...(attachments ? { attachments } : {}) }, { authorization: `Bearer ${key}`, 'idempotency-key': id }))
      if (!('status' in said)) return said
      if (said.status === 200 && typeof said.body.id === 'string') return { ref: said.body.id }
      // One of this name is there already, or is just being taken.
      return said.status === 409 ? { unsure: true } : means(said.status)
    },
  },
  sms: {
    async send({ to, words }, { account, token, from }, way) {
      const said = await talk(way, `https://api.twilio.com/2010-04-01/Accounts/${account}/Messages.json`, { method: 'POST', headers: { authorization: basic(account!, token!), 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ To: to, From: from!, Body: words }).toString() })
      if (!('status' in said)) return said
      if (said.status === 201 && typeof said.body.sid === 'string') return { ref: said.body.sid }
      return said.body.code === 21610 ? { no: true, stops: true } : means(said.status)
    },
    async has({ to, words }, { account, token, from }, since, way) {
      const ask = new URLSearchParams({ To: to, From: from!, 'DateSent>': new Date(since - 24 * HOUR).toISOString().slice(0, 10), PageSize: '200' })
      const said = await talk(way, `https://api.twilio.com/2010-04-01/Accounts/${account}/Messages.json?${ask}`, { headers: { authorization: basic(account!, token!) } })
      if (!('status' in said) || said.status !== 200 || !Array.isArray(said.body.messages)) return 'unsure'
      // An account that is only tried out puts a line of its own in front.
      const one = (said.body.messages as Body[]).find((each) => typeof each.body === 'string' && each.body.endsWith(words) && Date.parse(String(each.date_created)) >= since - 60_000)
      return one ? { ref: String(one.sid) } : said.body.next_page_uri ? 'unsure' : 'no'
    },
  },
  telegram: {
    async send({ to, words, ...more }, { token, chat }, way) {
      const team = to === 'team'
      const said = await talk(way, `https://api.telegram.org/bot${token}/sendMessage`, json({ chat_id: team ? chat : to, text: words, link_preview_options: { is_disabled: true }, ...(more.link || more.buttons?.length ? { reply_markup: underneath(more) } : {}) }))
      if (!('status' in said)) return said
      if (said.status === 200 && said.body.ok === true) return { ref: String((said.body.result as { message_id?: number } | undefined)?.message_id ?? '') }
      // Somebody shut us out of their own chat: that is their no, and nothing is wrong with the key.
      return said.status === 403 && !team ? { no: true, stops: true } : said.status === 404 ? { later: 'keys' } : means(said.status)
    },
  },
}
