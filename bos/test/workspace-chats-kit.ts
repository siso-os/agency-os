// A made-up Telegram and a made-up WhatsApp behind a real server, and the few steps every test of the chats begins with.
import { expect } from 'vitest'
import type { ChatRules, ChatsNow } from '../workspace/src/chat/names.ts'
import type { Bill, Held } from '../workspace/src/base/model.ts'
import { USUAL } from '../workspace/src/send/names.ts'
import { came, open, team, type Browser, type Os } from './workspace-ways-kit.ts'

export const HOST = 'https://os.team.test', TOKEN = '123456789:madeup_token_that_is_long_enough_00'
export const NONE = { from: '00:00', until: '00:00' }
export const bill = (id: string, cents: number, more: Partial<Bill> = {}): Bill => ({ id, way: 'out', number: id, who: 'The Mill', lines: [{ words: 'Flour', count: '1', price: cents }], tax: '0', state: 'sent', sent: '2026-12-01', due: '2027-01-30', currency: 'EUR', by: 'bob', at: 1, ...more }) as unknown as Bill
export interface Sent { method: string; body: any }
/** What stands at the other end. `press` and `write` come from there, signed as Telegram signs them. */
export class Bot {
  sent: Sent[] = []; n = 100; knocks = 0; hook = ''; secret = ''; late = false; dead = false; blocked = false; /** So many changes of a card get lost on the way. */ deaf = 0; /** Telegram takes its time over a press until this is done. */ slow: Promise<void> | undefined
  readonly way = (async (to: string | URL, init?: RequestInit) => {
    const path = String(to), method = path.split('/').at(-1)!, body = init?.body ? JSON.parse(String(init.body)) : {}
    if (path.startsWith('https://graph.facebook.com/')) { if (method === 'messages') { this.sent.push({ method, body }); return Response.json({ messages: [{ id: `wamid.${++this.n}` }] }) } return Response.json({ display_phone_number: '+49 170 5550000', verified_name: 'x' }) }
    if (method === 'getMe') return Response.json({ ok: true, result: { username: 'hearth_bot' } })
    if (method === 'getWebhookInfo') return Response.json({ ok: true, result: { url: this.hook } })
    if (method === 'setWebhook') { this.hook = body.url; this.secret = body.secret_token; return Response.json({ ok: true, result: true }) }
    if (method === 'answerCallbackQuery' && this.slow) await this.slow
    if (method === 'answerCallbackQuery' && this.late) return Response.json({ ok: false, description: 'query is too old' }, { status: 400 })
    if (method === 'editMessageText' && this.deaf > 0) { this.deaf--; throw new DOMException('late', 'TimeoutError') }
    this.sent.push({ method, body })
    if (method === 'sendMessage' && this.dead) throw new DOMException('late', 'TimeoutError')
    if (method === 'sendMessage' && this.blocked) return Response.json({ ok: false }, { status: 403 })
    return Response.json({ ok: true, result: { message_id: ++this.n } })
  }) as typeof fetch
  cards = () => this.sent.filter((one) => one.method === 'sendMessage' && one.body.reply_markup?.inline_keyboard?.[0]?.[0]?.callback_data)
  edits = () => this.sent.filter((one) => one.method === 'editMessageText').map((one) => one.body)
  knock(os: Os, body: unknown, secret = this.secret) { return os.fetch(new Request(`${HOST}/in/telegram`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': secret }, body: JSON.stringify(body) }), '10.7.7.7') }
  press(os: Os, data: string, from: number, more: object = {}, secret?: string) { return this.knock(os, { update_id: ++this.knocks, callback_query: { id: '77', from: { id: from }, message: { message_id: 101, chat: { id: from, type: 'private' } }, data, ...more } }, secret) }
  write(os: Os, text: string, from: number, more: object = {}) { return this.knock(os, { update_id: ++this.knocks, message: { message_id: 5, date: Math.floor(Date.now() / 1000), chat: { id: from, type: 'private' }, from: { id: from }, text, ...more } }) }
}
export const until = async (does: () => boolean, ms = 20_000) => { const end = Date.now() + ms; while (!does() && Date.now() < end) await new Promise((done) => { setTimeout(done, 25) }); expect(does()).toBe(true) }
export const rest = (ms = 1_900) => new Promise((done) => { setTimeout(done, ms) })
export async function shop(rules: ChatRules | null = { from: ['telegram', 'whatsapp'], most: 50_000 }, more: Partial<Held> = {}) {
  const bot = new Bot(), os = await open(undefined, { first: () => { const held = team(); return { ...held, house: held.house!.map((one) => ({ ...one, lang: 'en' as const, currency: 'EUR', zone: 'UTC', ...(rules ? { chats: rules } : {}) })), ...more } }, fetch: bot.way, address: HOST }), ann = await came(os, 'ann')
  expect((await ann.say('POST', '/api/services/telegram', { fields: { token: TOKEN, chat: '4200' } })).status).toBe(200); expect((await ann.say('POST', '/api/send', { rules: { ...USUAL, on: { whatsapp: true, telegram: true }, quiet: NONE } })).status).toBe(200)
  return { bot, os, ann }
}
/** Asks for a word and sends it from a chat, which then only waits. */
export async function sends(os: Os, bot: Bot, who: Browser, from: number, more: object = {}) { const made = await who.say<{ to: string }>('POST', '/api/chats', { way: 'telegram' }); expect(made.status, JSON.stringify(made)).toBe(200); const word = new URL(made.to).searchParams.get('start')!; expect((await bot.write(os, `/start ${word}`, from, more)).status).toBe(200); return word }
/** "Is this you?" Yes, for the chat that waits. */
export async function isMe(who: Browser, way: 'telegram' | 'whatsapp' = 'telegram', yes = true) { const { asks } = await who.say<ChatsNow>('GET', '/api/chats'), one = asks!.find((each) => each.way === way)!; expect(one).toBeTruthy(); expect((await who.say('POST', `/api/chats/${way}`, { id: one.id, yes })).status).toBe(200); return one }
export async function joins(os: Os, bot: Bot, who: Browser, from: number) { const word = await sends(os, bot, who, from); if ((await who.say<ChatsNow>('GET', '/api/chats')).asks?.length) await isMe(who); return word }
export const put = async (os: Os, one: Bill) => { os.box.put('bill', one); await os.box.settled() }
export const buttonsOf = (one: Sent) => (one.body.reply_markup.inline_keyboard as { text: string; callback_data?: string; url?: string }[][]).flat()
