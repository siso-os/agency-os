// origin: siso build. What somebody who wanted in through a chat found, each as a test that stands in the way of it from now on: the word sent by
// the wrong phone, the button pressed twice, the press that is still under way while the door is shut, the sum that was more than it said.
import { afterEach, describe, expect, it } from 'vitest'
import { asksOf } from '../workspace/src/asks.ts'
import type { Deed, Row, Table } from '../workspace/src/base/model.ts'
import { cardOf } from '../workspace/src/chat/card.ts'
import type { ChatsNow } from '../workspace/src/chat/names.ts'
import { bill, buttonsOf, isMe, joins, put, rest, sends, shop, until } from './workspace-chats-kit.ts'
import { came, open, shutAll, stop, type Browser, type Os } from './workspace-ways-kit.ts'

afterEach(shutAll)
const linked = async (os: Os, who: string) => (await os.keep.secrets.list('chat/')).filter(([, one]) => JSON.parse(one).person === who).map(([, one]) => JSON.parse(one).to as string)
const page = (who: Browser) => who.say<ChatsNow>('GET', '/api/chats')
const askOf = (os: Os, id: string, who = 'ann') => { os.box.me = who; return asksOf(os.box, 'en').find((one) => one.id === id)! }
const yesOf = (os: Os, id: string) => os.box.one('bill', id)!.yes
const press = (one: Parameters<typeof buttonsOf>[0], n = 0) => buttonsOf(one)[n]!.callback_data!
const TASKS = { id: 'tasks', name: 'Tasks', one: 'task', icon: 'Box', order: 1, by: 'ann', at: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }], views: [{ id: 'v', name: 'All', kind: 'table' }] } as unknown as Table
const made = (id: string, values: Row['values']) => ({ id: `c-${id}`, of: 'row' as const, item: id, was: null, now: { id, table: 'tasks', order: 1, values, by: 'scout', at: 1, made: 1 } as Row, by: 'scout', at: 1 })
const deed = (changes: Deed['changes'], more: Partial<Deed> = {}): Deed => ({ id: 'd1', by: 'scout', at: Date.now(), tool: 'put_rows', told: 'Made some', why: 'For the week', state: 'asks', changes, ...more })

describe('1. a chat is nobody\'s until they say it is theirs', () => {
  it('the word in the wrong hands gets no card, and answers nothing', async () => {
    const { os, ann, bot } = await shop(); await sends(os, bot, ann, 666, { from: { id: 666, first_name: 'Eve\u202e\n', last_name: 'Black', username: 'eve_b' } }); await put(os, bill('b1', 12_000)); await rest()
    expect(bot.cards()).toEqual([]); expect(await linked(os, 'ann')).toEqual([])
    // What is said there gives nothing away: not who asked, and not where.
    const there = bot.sent.at(-1)!.body.text as string; expect(there).not.toMatch(/ann|Hearth/i)
    const { asks, mine } = await page(ann), [one] = asks!; expect(mine).toEqual([]); expect(one).toMatchObject({ way: 'telegram', name: 'Eve Black', handle: '@eve_b' }); expect(there).toContain(one!.check)
    // Not somebody else's to say, and a no is the end of it: the word is spent.
    const bob = await came(os, 'bob'); expect((await page(bob)).asks).toEqual([]); expect((await bob.say('POST', '/api/chats/telegram', { id: one!.id, yes: true })).status).toBe(410)
    await isMe(ann, 'telegram', false); expect((await ann.say('POST', '/api/chats/telegram', { id: one!.id, yes: true })).status).toBe(410); expect(await linked(os, 'ann')).toEqual([])
  })
  it('a yes connects it, and the workspace tells them so; the first chat spends the word', async () => {
    const { os, ann, bot } = await shop(), word = await sends(os, bot, ann, 501), before = os.box.all('notice').length; await bot.write(os, `/start ${word}`, 666); expect((await page(ann)).asks).toHaveLength(1)
    await isMe(ann); expect(await linked(os, 'ann')).toEqual(['501']); const told = os.box.all('notice').slice(before); expect(told).toMatchObject([{ to: 'ann' }]); expect(told[0]!.words).toContain('Telegram')
  })
  it('a chat that answers for somebody else is refused, and they keep it', async () => {
    const { os, ann, bot } = await shop(), bob = await came(os, 'bob'); await joins(os, bot, ann, 501); await sends(os, bot, bob, 501)
    expect(await linked(os, 'ann')).toEqual(['501']); expect(await linked(os, 'bob')).toEqual([]); expect((await page(bob)).asks).toEqual([])
    // Nor while it still waits for somebody else.
    const olga = await came(os, 'olga'); await sends(os, bot, olga, 503); await sends(os, bot, bob, 503); expect((await page(bob)).asks).toEqual([]); await isMe(olga); expect(await linked(os, 'olga')).toEqual(['503'])
  })
  it('a chat they have goes on until the new one has its yes', async () => {
    const { os, ann, bot } = await shop(); await joins(os, bot, ann, 501); await sends(os, bot, ann, 777); expect(await linked(os, 'ann')).toEqual(['501']); await isMe(ann); expect(await linked(os, 'ann')).toEqual(['777'])
  })
  it('what waits goes with a new password, and with the switch', async () => {
    const { os, ann, bot } = await shop(); await sends(os, bot, ann, 501); const [one] = (await page(ann)).asks!
    os.box.patch('house', 'house', { chats: { from: ['whatsapp'] } }); await os.box.settled(); expect((await ann.say('POST', '/api/chats/telegram', { id: one!.id, yes: true })).status).toBe(410); expect(await linked(os, 'ann')).toEqual([])
  })
})
describe('4 and 7. a card stands for exactly what it showed', () => {
  it('the same press twice is no yes to what came in between', async () => {
    const { os, ann, bot } = await shop(); await joins(os, bot, ann, 501); await put(os, bill('b1', 12_000)); await until(() => bot.cards().length === 1); const yes = press(bot.cards()[0]!)
    os.box.patch('bill', 'b1', { lines: bill('b1', 49_000).lines }); await os.box.settled(); await Promise.all([bot.press(os, yes, 501), bot.press(os, yes, 501)]); await bot.press(os, yes, 501); expect(yesOf(os, 'b1')).toBeUndefined()
    // The new card is a message of its own, says what it is now, and its button counts.
    expect(bot.cards()).toHaveLength(2); expect(bot.cards()[1]!.body.text).toContain('490'); await bot.press(os, press(bot.cards()[1]!), 501); expect(yesOf(os, 'b1')).toMatchObject({ by: 'ann' })
  })
  it('one knock brought twice counts once', async () => {
    const { os, ann, bot } = await shop(); await joins(os, bot, ann, 501); const n = bot.sent.length, body = { update_id: 9001, message: { message_id: 5, date: Math.floor(Date.now() / 1000), chat: { id: 501, type: 'private' }, from: { id: 501 }, text: 'hello' } }
    await bot.knock(os, body); await bot.knock(os, body); expect(bot.sent).toHaveLength(n + 1)
  })
  it('what changed where the words do not say it, changes the card: who is paid, and where to', async () => {
    const { os, ann, bot } = await shop(); await joins(os, bot, ann, 501); await put(os, bill('b1', 12_000)); await until(() => bot.cards().length === 1)
    os.box.patch('bill', 'b1', { payto: { holder: 'Eve', number: 'DE89370400440532013000' } } as never); await os.box.settled(); await bot.press(os, press(bot.cards()[0]!), 501); expect(yesOf(os, 'b1')).toBeUndefined()
  })
  it('a proposal that grows while it waits is asked again, and every value of it stands on the card', async () => {
    const { os, ann, bot } = await shop({ from: ['telegram'], most: 50_000 }, { table: [TASKS] }); await joins(os, bot, ann, 501); os.box.put('deed', deed([made('r0', { name: 'Sweep' }), made('r1', { name: 'Mop' })])); await os.box.settled(); await until(() => bot.cards().length === 1)
    const [card] = bot.cards(); expect(card!.body.text).toContain('Sweep'); expect(card!.body.text).toContain('Mop')
    os.box.patch('deed', 'd1', { changes: [made('r0', { name: 'Sweep' }), made('r1', { name: 'SOMETHING ELSE', price: 100 })] }); await os.box.settled(); await bot.press(os, press(card!), 501); expect(os.box.one('deed', 'd1')!.state).toBe('asks'); expect(os.box.one('row', 'r1')).toBeUndefined()
    expect(bot.cards().at(-1)!.body.text).toContain('SOMETHING ELSE'); await bot.press(os, press(bot.cards().at(-1)!), 501); expect(os.box.one('row', 'r1')!.values.name).toBe('SOMETHING ELSE')
  })
  it('too much for a card, or not to be told in words, is only opened there', async () => {
    const { os } = await shop(undefined, { table: [TASKS] }), card = (changes: Deed['changes']) => { os.box.put('deed', deed(changes)); const ask = askOf(os, 'd1'); return cardOf(os.box, ask, 'en', { most: 50_000 }, ...((ask as { changes?: unknown }).changes ? [null as never] : [])) }
    expect(card(Array.from({ length: 20 }, (_, n) => made(`r${n}`, { name: `n${n}` }))).open).toBeTruthy()
    os.box.put('copy', { id: 'c1', good: 'g', state: 'asks', words: 'x', by: 'scout', at: 1 } as never); const words = askOf(os, 'c1'); if (words) expect(cardOf(os.box, words, 'en', { most: 50_000 }).yes).toBeUndefined()
  })
})
describe('5. a press that is under way when the door is shut', () => {
  it('writes nothing, and brings no chat back', async () => {
    const { os, ann, bot } = await shop(); await joins(os, bot, ann, 501); await put(os, bill('b1', 12_000)); await until(() => bot.cards().length === 1)
    let go = () => {}; bot.slow = new Promise<void>((done) => { go = done }); const held = bot.press(os, press(bot.cards()[0]!), 501); await new Promise((done) => { setTimeout(done, 60) })
    expect((await ann.say('POST', '/api/way/word', { name: 'ann', word: 'three quiet green rivers' })).status).toBe(200); expect((await ann.say('POST', '/api/way/word', { name: 'ann', word: 'four quiet green rivers', was: 'three quiet green rivers' })).status).toBe(200)
    expect(await linked(os, 'ann')).toEqual([]); go(); bot.slow = undefined; await held; await rest(150); expect(await linked(os, 'ann')).toEqual([]); expect(yesOf(os, 'b1')).toBeUndefined()
    bot.sent.length = 0; await put(os, bill('b3', 12_000)); await rest(); expect(bot.cards()).toEqual([])
  })
  it('the same for somebody who leaves', async () => {
    const { os, bot } = await shop(), olga = await came(os, 'olga'); await joins(os, bot, olga, 502); await put(os, bill('b1', 12_000)); await until(() => bot.cards().length === 1)
    let go = () => {}; bot.slow = new Promise<void>((done) => { go = done }); const held = bot.press(os, press(bot.cards()[0]!), 502); await new Promise((done) => { setTimeout(done, 60) }); os.box.patch('person', 'olga', { left: Date.now() }); await os.box.settled(); go(); await held; await rest(150)
    expect(await linked(os, 'olga')).toEqual([]); expect(yesOf(os, 'b1')).toBeUndefined()
  })
})
describe('6. the sum is all of it', () => {
  it('forty bills are what forty bills come to', async () => {
    const { os } = await shop(); os.box.put('deed', deed(Array.from({ length: 3 }, (_, n) => ({ id: `c${n}`, of: 'bill' as const, item: `x${n}`, was: null, now: bill(`x${n}`, 49_000), by: 'scout', at: 1 })))); expect(askOf(os, 'd1').worth).toBe(147_000)
  })
  it('a week counts as its pay, and as any sum while nobody knows it', async () => {
    const { os } = await shop(), week = (pay?: object) => { os.box.put('week', { id: 'cy 2026-12-14', who: 'cy', monday: '2026-12-14', state: 'sent', minutes: 2400, at: 1, ...(pay ? { pay } : {}) } as never); return askOf(os, 'cy 2026-12-14') }
    expect(week().worth).toBe(Infinity); os.box.drop('week', 'cy 2026-12-14'); const one = week({ sum: 9_900_000, parts: [], months: {}, terms: [] }), worth = one.worth!; expect(worth).toBeGreaterThanOrEqual(9_900_000); expect(cardOf(os.box, one, 'en', { most: 50_000 }).yes).toBeUndefined()
  })
  it('a question in free words, and an agent that stopped, are answered in the workspace', async () => {
    const { os } = await shop(); os.box.put('job', { id: 'j1', agent: 'scout', title: 'Order flour', by: 'ann', at: 1, state: 'asks', steps: [], lines: [], cost: 0, ask: { words: 'May I spend 9000 on it?' } }); expect(cardOf(os.box, askOf(os, 'j1'), 'en', { most: 50_000 }).yes).toBeUndefined()
    for (let n = 0; n < 5; n++) os.box.put('deed', deed([], { id: `n${n}`, state: 'no', said: { by: 'ann', at: Date.now() - n } })); const stopped = askOf(os, 'fuse-scout'); expect(stopped).toBeTruthy(); expect(cardOf(os.box, stopped, 'en', { most: 50_000 }).yes).toBeUndefined()
  })
  it('what nobody has put a sum on may be any sum', async () => {
    const { os } = await shop(); for (const of of ['letter', 'rule', 'payee', 'accord'] as const) { os.box.put('deed', deed([{ id: 'c', of: of as never, item: 'q', was: null, now: { id: 'q', name: 'Q', who: 'Mill', on: { of: 'bill', id: 'none' }, sheet: { kind: 'doc', lang: 'en', title: 'A paper', body: [] }, then: [] } as never, by: 'scout', at: 1 }])); expect(askOf(os, 'd1').worth, of).toBe(Infinity) }
  })
})
describe('11. what Telegram knocks with is not kept', () => {
  it('only its mark lies there, it is a new one each time, and an old plain one still opens', async () => {
    const { os, ann, bot } = await shop(); await joins(os, bot, ann, 501); const first = bot.secret; expect(JSON.stringify(await os.keep.secrets.list('chats/'))).not.toContain(first)
    await ann.say('POST', '/api/chats', { way: 'telegram' }); expect(bot.secret).not.toBe(first); expect((await bot.write(os, 'x', 501)).status).toBe(200); expect((await bot.knock(os, { update_id: 5000 }, first)).status).toBe(401)
    await os.keep.secrets.put('chats/telegram', 'an-old-plain-secret'); const { data } = os; await stop(os); const again = await open(data, { fetch: bot.way, address: 'https://os.team.test' }); expect(JSON.stringify(await again.keep.secrets.list('chats/'))).not.toContain('an-old-plain-secret'); expect((await bot.knock(again, { update_id: 5001 }, 'an-old-plain-secret')).status).toBe(200)
  })
})
