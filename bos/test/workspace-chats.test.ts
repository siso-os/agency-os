// origin: siso build. A yes from somebody's chat, at a real server with a made-up Telegram and a made-up WhatsApp behind it: what is written
// there, what a press does, and everything a press must not do. No account anywhere, and nothing leaves this machine.
import { createHmac } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import { asksOf } from '../workspace/src/asks.ts'
import { cardOf } from '../workspace/src/chat/card.ts'
import { worthOf } from '../workspace/src/chat/worth.ts'
import type { ChatsNow } from '../workspace/src/chat/names.ts'
import { bill, buttonsOf, HOST, isMe, joins, put, rest, shop, until } from './workspace-chats-kit.ts'
import { came, shutAll, type Os } from './workspace-ways-kit.ts'

afterEach(shutAll)
describe('what a card says', () => {
  it('has the sum on it, and over what the owner set only a way in', async () => {
    const { os } = await shop(), { box } = os; await put(os, bill('b1', 12_000)); await put(os, bill('b2', 60_000)); await put(os, bill('b3', 100, { currency: 'USD' }))
    box.me = 'ann'; const card = (id: string, most?: number) => cardOf(box, asksOf(box, 'en').find((one) => one.id === id)!, 'en', { most })
    expect(card('b1', 50_000)).toMatchObject({ yes: 'Yes', no: 'No' }); expect(card('b1', 50_000).words).toMatch(/bob: Pay The Mill .*120/); expect(card('b2', 50_000)).toMatchObject({ open: 'Open to answer' }); expect(card('b2', 50_000).yes).toBeUndefined()
    // Another currency cannot be held against the limit, and with none set every sum is over it.
    expect(card('b3', 50_000).open).toBeTruthy(); expect(card('b1').open).toBeTruthy(); expect(worthOf(box, [{ of: 'person', was: null, now: box.one('person', 'bob')! }])).toBe(Infinity)
  })
})
describe('off until somebody wants it', () => {
  it('is not there before the owner switches it on, nor for a guest or an agent', async () => {
    const { os, ann, bot } = await shop(null); expect(await ann.say<ChatsNow>('GET', '/api/chats')).toMatchObject({ ways: [], mine: [] }); expect((await ann.say('POST', '/api/chats', { way: 'telegram' })).status).toBe(403)
    await put(os, bill('b1', 100)); await rest(); expect(bot.cards()).toEqual([]); expect((await (await came(os, 'gus')).say('GET', '/api/chats')).status).toBe(404); expect((await bot.knock(os, {}, 'anything')).status).toBe(401)
  })
  it('a bot that answers another program is left to it', async () => { const { ann, bot } = await shop(); bot.hook = 'https://elsewhere.test/hook'; expect((await ann.say('POST', '/api/chats', { way: 'telegram' })).status).toBe(409); expect(bot.hook).toBe('https://elsewhere.test/hook') })
})
describe('on Telegram', () => {
  it('goes there once with two buttons; a yes is theirs, and the card says so', async () => {
    const { os, ann, bot } = await shop(); await joins(os, bot, ann, 501); await put(os, bill('b1', 12_000)); await until(() => bot.cards().length === 1)
    const [card] = bot.cards(), [yes, no] = buttonsOf(card!); expect(card!.body).toMatchObject({ chat_id: '501' }); expect([yes!.text, no!.text]).toEqual(['Yes', 'No']); expect(Buffer.byteLength(yes!.callback_data!)).toBeLessThanOrEqual(64); expect(card!.body.text).not.toContain('b1')
    await ann.say('POST', '/api/jobs/send'); await rest(); expect(bot.cards()).toHaveLength(1)
    expect((await bot.press(os, yes!.callback_data!, 501)).status).toBe(200); expect(os.box.one('bill', 'b1')!.yes).toMatchObject({ by: 'ann' }); expect(bot.edits().at(-1).text).toMatch(/Yes · Ann, \d\d:\d\d/); expect(bot.edits().at(-1).reply_markup.inline_keyboard.flat().every((one: any) => one.url)).toBe(true)
    // Pressed again, and no after it: it stays as it was answered.
    const at = os.box.one('bill', 'b1')!; await bot.press(os, no!.callback_data!, 501); expect(os.box.one('bill', 'b1')).toEqual(at)
  })
  it('a card that could not be changed is changed a little later, and never back to how it stood', async () => {
    const { os, ann, bot } = await shop(); await joins(os, bot, ann, 501); await put(os, bill('b1', 12_000)); await until(() => bot.cards().length === 1); const [yes] = buttonsOf(bot.cards()[0]!)
    bot.deaf = 1; await bot.press(os, yes!.callback_data!, 501); expect(os.box.one('bill', 'b1')!.yes).toMatchObject({ by: 'ann' }); expect(bot.edits()).toEqual([])
    await until(() => bot.edits().length > 0); expect(bot.edits().at(-1).text).toMatch(/Yes · Ann, /)
    await put(os, bill('b2', 12_000)); await until(() => bot.cards().length === 2); const [, no] = buttonsOf(bot.cards()[1]!), had = bot.edits().length
    // The question why is lost, and the reason comes before it is asked again: the old question does not come after the answer.
    bot.deaf = 1; await bot.press(os, no!.callback_data!, 501); await bot.write(os, 'We have flour for a month', 501); await rest(2_500); expect(bot.edits().slice(had).map((one) => one.text).filter((one) => one.includes('Write why not'))).toEqual([])
    // Somebody who may not answer from a chat any more hears nothing more either, also not what was lost before.
    await put(os, bill('b3', 12_000)); await until(() => bot.cards().length === 3); const [ok] = buttonsOf(bot.cards()[2]!); bot.deaf = 1; await bot.press(os, ok!.callback_data!, 501); const so = bot.edits().length
    os.box.patch('person', 'ann', { access: 'guest' }); await rest(2_500); expect(bot.edits()).toHaveLength(so)
  })
  it('a no asks why, and the next words are the reason', async () => {
    const { os, ann, bot } = await shop(); await joins(os, bot, ann, 501); await put(os, bill('b1', 12_000)); await until(() => bot.cards().length === 1)
    const [, no] = buttonsOf(bot.cards()[0]!); await bot.press(os, no!.callback_data!, 501); expect(bot.edits().at(-1).text).toContain('Write why not'); expect(os.box.one('bill', 'b1')!.no).toBeUndefined()
    await bot.write(os, 'We have flour for a month', 501); expect(JSON.stringify(os.box.one('bill', 'b1'))).toContain('We have flour for a month'); expect(bot.edits().at(-1).text).toContain('We have flour for a month')
  })
  it('answered by somebody else, the card says by whom, and an old press changes nothing', async () => {
    const { os, ann, bot } = await shop(), olga = await came(os, 'olga'); await joins(os, bot, ann, 501); await joins(os, bot, olga, 502); await put(os, bill('b1', 12_000)); await until(() => bot.cards().length === 2)
    const mine = buttonsOf(bot.cards().find((one) => one.body.chat_id === '501')!), hers = buttonsOf(bot.cards().find((one) => one.body.chat_id === '502')!); await bot.press(os, hers[0]!.callback_data!, 502); expect(os.box.one('bill', 'b1')!.yes).toMatchObject({ by: 'olga' })
    await bot.press(os, mine[1]!.callback_data!, 501); expect(bot.edits().at(-1)).toMatchObject({ chat_id: '501' }); expect(bot.edits().at(-1).text).toContain('Answered already, by olga'); expect(os.box.one('bill', 'b1')!.yes).toMatchObject({ by: 'olga' })
  })
  it('what has changed since is asked again, and what grew over the limit opens the workspace', async () => {
    const { os, ann, bot } = await shop(); await joins(os, bot, ann, 501); await put(os, bill('b1', 12_000)); await until(() => bot.cards().length === 1); const [yes] = buttonsOf(bot.cards()[0]!)
    os.box.patch('bill', 'b1', { lines: bill('b1', 13_000).lines }); await os.box.settled(); await bot.press(os, yes!.callback_data!, 501); expect(os.box.one('bill', 'b1')!.yes).toBeUndefined(); expect(bot.cards()).toHaveLength(2); expect(bot.cards()[1]!.body.text).toMatch(/This has changed[^]*130/); const [now] = buttonsOf(bot.cards()[1]!); expect(now!.callback_data).not.toBe(yes!.callback_data)
    os.box.patch('bill', 'b1', { lines: bill('b1', 90_000).lines }); await os.box.settled(); await bot.press(os, now!.callback_data!, 501); expect(os.box.one('bill', 'b1')!.yes).toBeUndefined(); const last = buttonsOf(bot.sent.at(-1)!); expect(last).toHaveLength(1); expect(last[0]!.url).toBe(`${HOST}/#/money/b1`)
    expect(bot.edits().some((one) => one.message_id > 101)).toBe(true)
    const keptCards = (await os.keep.secrets.list('card/')).map(([, text]) => JSON.parse(text) as { newer?: string; ref?: string })
    const replacedCard = keptCards.find((one) => one.newer)
    expect(replacedCard?.ref).toBeTruthy()
    expect(keptCards.every((one) => typeof one.ref === 'string' && one.ref.length > 0)).toBe(true)
  })
  it('takes no press from anybody else: a wrong word, another chat, a group, a card of somebody else, a press from long ago', async () => {
    const { os, ann, bot } = await shop(), olga = await came(os, 'olga'); await joins(os, bot, ann, 501); await put(os, bill('b1', 12_000)); await until(() => bot.cards().length === 1); const data = buttonsOf(bot.cards()[0]!)[0]!.callback_data!, still = () => expect(os.box.one('bill', 'b1')!.yes).toBeUndefined()
    expect((await bot.press(os, data, 501, {}, 'x')).status).toBe(401); expect((await bot.press(os, data, 501, {}, `${bot.secret}x`)).status).toBe(401); expect((await os.fetch(new Request(`${HOST}/in/telegram`), '10.7.7.7')).status).toBe(405); still()
    await bot.press(os, data, 999); still(); await bot.press(os, data, 501, { message: { message_id: 101, chat: { id: -5, type: 'group' } } }); still(); await joins(os, bot, olga, 502); await bot.press(os, data, 502); still()
    bot.late = true; await bot.press(os, data, 501); still(); bot.late = false; for (const odd of [null, [], 'x', { callback_query: 5 }, { message: { text: 5 } }]) expect((await bot.knock(os, odd)).status).toBe(200); still()
  })
  it('a word that connects works once, for a few minutes, and for one chat', async () => {
    const { os, ann, bot } = await shop(); const word = await joins(os, bot, ann, 501); expect((await ann.say<ChatsNow>('GET', '/api/chats')).mine).toHaveLength(1)
    await bot.write(os, `/start ${word}`, 666); await bot.write(os, `/start ${'x'.repeat(24)}`, 666); await put(os, bill('b1', 100)); await until(() => bot.cards().length === 1); expect(bot.cards()[0]!.body.chat_id).toBe('501')
    const next = await ann.say<{ to: string }>('POST', '/api/chats', { way: 'telegram' }), late = new URL(next.to).searchParams.get('start')!; await bot.write(os, `/start ${late}`, 666, { date: Math.floor(Date.now() / 1000) - 400 }); expect((await ann.say<ChatsNow>('GET', '/api/chats')).mine).toHaveLength(1); await bot.press(os, buttonsOf(bot.cards()[0]!)[0]!.callback_data!, 666); expect(os.box.one('bill', 'b1')!.yes).toBeUndefined()
  })
  it('ends with the person, their right, the switch, a word, and one press', async () => {
    const mine = async (os: Os, who: string) => (await os.keep.secrets.list('chat/')).filter(([, one]) => JSON.parse(one).person === who).length
    const { os, ann, bot } = await shop(), bob = await came(os, 'bob'), olga = await came(os, 'olga'); await joins(os, bot, ann, 501); await joins(os, bot, bob, 503); await joins(os, bot, olga, 502)
    os.box.patch('person', 'bob', { left: Date.now() }); await os.box.settled(); await until(() => true); expect((await bot.write(os, 'hello', 503)).status).toBe(200); expect(await mine(os, 'bob')).toBe(0)
    await put(os, bill('b1', 100, { by: 'cy' })); await until(() => bot.cards().length === 2); const data = buttonsOf(bot.cards().find((one) => one.body.chat_id === '502')!)[0]!.callback_data!; os.box.patch('person', 'olga', { access: 'member' }); await os.box.settled(); await bot.press(os, data, 502); expect(os.box.one('bill', 'b1')!.yes).toBeUndefined()
    await bot.write(os, 'stop', 502); expect(await mine(os, 'olga')).toBe(0); expect((await ann.say('DELETE', '/api/chats/telegram')).status).toBe(200); expect(await mine(os, 'ann')).toBe(0)
    await joins(os, bot, ann, 501); expect((await ann.put({ id: 'c', of: 'house', item: 'house', was: os.box.one('house', 'house')!, now: { ...os.box.one('house', 'house')!, chats: { from: [] } }, by: 'ann', at: 1 })).status).toBe(200); expect(await mine(os, 'ann')).toBe(0); expect(bot.sent.some((one) => one.method === 'deleteWebhook')).toBe(true); expect((await bot.write(os, 'x', 501)).status).toBe(401)
  })
  it('what may have gone is not sent again, and is not called failed; whoever shut us out is left alone', async () => {
    const { os, ann, bot } = await shop(); await joins(os, bot, ann, 501); bot.dead = true; await put(os, bill('b1', 100)); await until(() => bot.cards().length === 1); await ann.say('POST', '/api/jobs/send'); await ann.say('POST', '/api/jobs/send'); expect(bot.cards()).toHaveLength(1)
    const rows = (await ann.say<{ needs: { kind: string; state: string; to: string }[] }>('GET', '/api/send')).needs; expect(rows).toMatchObject([{ kind: 'card', state: 'unsure', to: '' }])
    // It got there after all: its buttons work, though nobody told us its number.
    await bot.press(os, buttonsOf(bot.cards()[0]!)[0]!.callback_data!, 501); expect(os.box.one('bill', 'b1')!.yes).toBeTruthy(); bot.dead = false; bot.blocked = true; await put(os, bill('b2', 100)); await until(() => bot.cards().length === 2); await put(os, bill('b3', 100)); await until(() => true); await rest(); expect(bot.cards()).toHaveLength(2)
  })
})
describe('on WhatsApp', () => {
  const PHONE = '491711234567'
  const knock = (os: Os, messages: object[], secret = 'app-secret') => { const body = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: '12345678' }, contacts: [{ wa_id: PHONE, profile: { name: 'Ann' } }], messages } }] }] }); return os.fetch(new Request(`${HOST}/in/whatsapp`, { method: 'POST', headers: { 'x-hub-signature-256': `sha256=${createHmac('sha256', secret).update(body).digest('hex')}` }, body }), '10.8.8.8') }
  const word = (id: string, more: object, ago = 0) => ({ id, from: PHONE, timestamp: String(Math.floor(Date.now() / 1000) - ago), ...more }), press = (id: string, data: string, ago = 0) => word(id, { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: data, title: 'Yes' } } }, ago)
  it('writes to the same number customers do, and none of it lands in the inbox', async () => {
    const { os, ann, bot } = await shop(), wa = () => bot.sent.filter((one) => one.method === 'messages').map((one) => one.body); expect((await ann.say<{ on: boolean }>('POST', '/api/wires/whatsapp', { number: '12345678', account: '87654321', key: 'k-made-up', secret: 'app-secret' })).on).toBe(true)
    const { to } = await ann.say<{ to: string }>('POST', '/api/chats', { way: 'whatsapp' }), said = new URL(to); expect(said.origin + said.pathname).toBe('https://wa.me/491705550000'); expect((await knock(os, [word('m1', { type: 'text', text: { body: said.searchParams.get('text') } })])).status).toBe(200); expect((await ann.say<ChatsNow>('GET', '/api/chats')).mine).toEqual([]); expect(await isMe(ann, 'whatsapp')).toMatchObject({ name: 'Ann', handle: '…4567' }); expect((await ann.say<ChatsNow>('GET', '/api/chats')).mine).toMatchObject([{ way: 'whatsapp' }])
    await put(os, bill('b1', 12_000)); await until(() => wa().some((one) => one.type === 'interactive')); const card = wa().find((one) => one.type === 'interactive')!; expect(card).toMatchObject({ to: PHONE, interactive: { type: 'button' } }); const data = card.interactive.action.buttons[0].reply.id
    await knock(os, [press('m2', data)], 'wrong'); expect(os.box.one('bill', 'b1')!.yes).toBeUndefined(); await knock(os, [press('m3', data, 600)]); expect(os.box.one('bill', 'b1')!.yes).toBeUndefined(); expect(wa().at(-1).text.body).toContain('That came late')
    await knock(os, [press('m4', data)]); expect(os.box.one('bill', 'b1')!.yes).toMatchObject({ by: 'ann' }); expect(wa().at(-1).interactive.body.text).toMatch(/Yes · Ann/); expect(os.box.all('thread')).toEqual([])
    // What is no answer is what it always was: somebody who writes to the business.
    await knock(os, [word('m5', { type: 'text', text: { body: 'Is the shop open?' } })]); expect(os.box.all('turn').map((one) => one.words)).toEqual(['Is the shop open?'])
  })
})
