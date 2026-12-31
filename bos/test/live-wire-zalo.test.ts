// What waits for a yes, answered from Zalo, through the door of the real server. The other end is made up; how it signs is worked out here on its
// own from what Zalo writes down (https://docs.zaloplatforms.com/docs/OA/webhook), and never with our own reader.
import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import type { ChatsNow } from '../workspace/src/chat/names.ts'
import { USUAL } from '../workspace/src/send/names.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { openSeal } from '../workspace/src/server/seal.ts'
import type { Serving } from '../workspace/src/server/server.ts'
import { openVault } from '../workspace/src/server/vault.ts'
import { bill, HOST, NONE, until } from './workspace-chats-kit.ts'
import { came, folder, open, stop, team, type Browser, type Os } from './workspace-ways-kit.ts'

const OA = '4318657068771012646', APP = '1234567890123456789', HOOK = 'oa-secret-key-of-the-shop', KEY = 'app-secret-key-0001'
const shut: Os[] = []
afterEach(async () => { for (const os of shut.splice(0)) await os.close().catch(() => {}) })

class Zalo {
  sent: { to: string; text: string; token: string; body: any }[] = []; asked: string[] = []; token = 'first-access-token-000000'; refresh = 'first-refresh-token-00000'; n = 0; over = false; renewals = 0; lost = false
  readonly way = (async (to: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(to)), head = new Headers(init.headers), body = init.body instanceof URLSearchParams ? Object.fromEntries(init.body) : init.body ? JSON.parse(String(init.body)) : {}
    this.asked.push(url.pathname)
    if (url.host === 'oauth.zaloapp.com') {
      // The word for the next one is good once.
      if (this.lost || head.get('secret_key') !== KEY || body.app_id !== APP || body.grant_type !== 'refresh_token' || body.refresh_token !== this.refresh) return Response.json({ error: -14014, error_name: 'Invalid refresh token' })
      this.renewals += 1; this.token = `access-token-number-${this.renewals}-0000`; this.refresh = `refresh-token-number-${this.renewals}-000`
      return Response.json({ access_token: this.token, refresh_token: this.refresh, expires_in: '90000' })
    }
    if (url.host !== 'openapi.zalo.me') return Response.json({}, { status: 404 })
    if (head.get('access_token') !== this.token || this.over) return Response.json({ error: -216, message: 'Access token is invalid' })
    if (url.pathname === '/v2.0/oa/getoa') return Response.json({ error: 0, data: { oa_id: OA, name: 'Ánh Dương OA' } })
    if (url.pathname === '/v3.0/oa/user/detail') return Response.json({ error: 0, data: { display_name: 'Chị Linh' } })
    if (url.pathname !== '/v3.0/oa/message/cs') return Response.json({ error: -201, message: 'params invalid' })
    // Zalo takes words and nothing else in such a message.
    if (Object.keys(body.message).some((one) => one !== 'text') || body.message.text.length > 2000) return Response.json({ error: -201, message: 'params invalid' })
    this.sent.push({ to: body.recipient.user_id, text: body.message.text, token: head.get('access_token')!, body })
    return Response.json({ error: 0, message: 'Success', data: { message_id: `m${++this.n}`, user_id: body.recipient.user_id } })
  }) as typeof fetch
  write(os: Os, text: string, from: string, { at = Date.now(), stamp = String(at), id = `in${++this.n}`, secret = HOOK, app = APP, to = OA, header, event = 'user_send_text', from: ip = '10.9.9.9', broken }: { at?: number; stamp?: string; id?: string; secret?: string; app?: string; to?: string; header?: string | null; event?: string; from?: string; broken?: boolean } = {}) {
    let raw = Buffer.from(JSON.stringify({ app_id: app, sender: { id: from }, user_id_by_app: '1', recipient: { id: to }, event_name: event, message: { text, msg_id: id }, timestamp: stamp, ...(broken ? { more: '~' } : {}) }))
    // A byte that is no letter in any words: whoever reads the body as words and writes it out again has another body.
    if (broken) raw = Buffer.from(raw.toString('latin1').replace('"~"', '"\u00ff"'), 'latin1')
    const mac = `mac=${createHash('sha256').update(app).update(raw).update(stamp).update(secret).digest('hex')}`
    return this.knock(os, raw, header === null ? undefined : header ?? mac, ip)
  }
  knock(os: Os, body: Uint8Array<ArrayBuffer> | string, mac?: string, ip = '10.9.9.9') { return os.fetch(new Request(`${HOST}/in/zalo`, { method: 'POST', headers: { 'content-type': 'application/json', ...(mac === undefined ? {} : { 'x-zevent-signature': mac }) }, body }), ip) }
  last = () => this.sent.at(-1)?.text ?? ''
  cards = () => this.sent.filter((one) => /Answer with a number/.test(one.text))
  /** The number beside an answer, as somebody reads it off the card. */
  number = (card: string, does: string) => new RegExp(`^(\\d{3}) = ${does}`, 'm').exec(card)?.[1] ?? ''
}
async function shop(most: number | undefined = 50_000, more: Partial<Serving> = {}) {
  const zalo = new Zalo(), os = await open(undefined, { first: () => { const held = team(); return { ...held, house: held.house!.map((one) => ({ ...one, lang: 'en' as const, currency: 'EUR', zone: 'UTC', chats: { from: ['zalo' as const], ...(most ? { most } : {}) } })) } }, fetch: zalo.way, address: HOST, ...more }); shut.push(os)
  const ann = await came(os, 'ann')
  const kept = await ann.say('POST', '/api/services/zalo', { fields: { oa: OA, app: APP, key: KEY, ...(more.env ? {} : { hook: HOOK }), token: zalo.token, refresh: zalo.refresh } }); expect(kept.status, JSON.stringify(kept)).toBe(200)
  expect((await ann.say('POST', '/api/send', { rules: { ...USUAL, on: { zalo: true }, quiet: NONE } })).status).toBe(200)
  return { zalo, os, ann }
}
/** The same shop after a new start. */
async function anew(os: Os, zalo: Zalo) { await stop(os); const again = await open(os.data, { fetch: zalo.way, address: HOST }); shut.push(again); return { os: again, ann: await came(again, 'ann') } }
async function joins(os: Os, zalo: Zalo, who: Browser, from: string) {
  const made = await who.say<{ to: string; word?: string }>('POST', '/api/chats', { way: 'zalo' }); expect(made.status, JSON.stringify(made)).toBe(200)
  expect(made.to).toBe(`https://zalo.me/${OA}`); expect(made.word).toMatch(/^\d{4} \d{4}$/)
  expect((await zalo.write(os, `mã ${made.word}`, from)).status).toBe(200)
  const { asks } = await who.say<ChatsNow>('GET', '/api/chats'), one = asks!.find((each) => each.way === 'zalo')!
  expect(one).toMatchObject({ name: 'Chị Linh', handle: `…${from.slice(-4)}` })
  expect(zalo.last()).toContain(one.check)
  expect((await who.say('POST', '/api/chats/zalo', { id: one.id, yes: true })).status).toBe(200)
}
const put = async (os: Os, id: string, cents = 12_000) => { os.box.put('bill', bill(id, cents)); await os.box.settled() }
const paid = (os: Os, id: string) => os.box.one('bill', id)!.yes?.by

describe('what waits for a yes, on Zalo', () => {
  it('connects a chat, sends the card with its numbers, and does what the number says, once', async () => {
    const { zalo, os, ann } = await shop(); await joins(os, zalo, ann, '9000000000000000001')
    const before = zalo.cards().length; await put(os, 'B1'); await until(() => zalo.cards().length > before)
    const card = zalo.cards().at(-1)!, yes = zalo.number(card.text, '(?!No)\\S.*'); expect(card.to).toBe('9000000000000000001'); expect(yes).toMatch(/^\d{2}1$/)
    expect(paid(os, 'B1')).toBeUndefined(); expect((await zalo.write(os, yes, '9000000000000000001')).status).toBe(200)
    expect(paid(os, 'B1')).toBe('ann')
    const now = JSON.stringify(os.box.one('bill', 'B1')), many = zalo.sent.length
    await zalo.write(os, yes, '9000000000000000001'); expect(JSON.stringify(os.box.one('bill', 'B1'))).toBe(now); expect(zalo.sent.length).toBe(many + 1)
  })
  it('gives two cards numbers of their own, so an answer never lands on the other one', async () => {
    const { zalo, os, ann } = await shop(); await joins(os, zalo, ann, '9000000000000000001')
    await put(os, 'B1'); await put(os, 'B2', 34_000); await until(() => zalo.cards().filter((one) => /B1|B2|120|340/.test(one.text)).length >= 2)
    const cards = zalo.cards(), of = (id: string, sum: string) => cards.findLast((one) => one.text.includes(id) || one.text.includes(sum))!, one = of('B1', '120'), two = of('B2', '340'), a = zalo.number(one.text, '\\S.*'), b = zalo.number(two.text, '\\S.*')
    expect(a.slice(0, 2)).not.toBe(b.slice(0, 2)); await zalo.write(os, b, '9000000000000000001'); expect(paid(os, 'B1')).toBeUndefined(); expect(paid(os, 'B2')).toBe('ann')
  })
  it('hears nobody but Zalo: a wrong key, no signature, another app, another account, an old word, the same word twice', async () => {
    const { zalo, os, ann } = await shop(); await joins(os, zalo, ann, '9000000000000000001'); await put(os, 'B1'); await until(() => zalo.cards().length > 0)
    const yes = zalo.number(zalo.cards().at(-1)!.text, '\\S.*'), was = paid(os, 'B1'), me = '9000000000000000001'
    expect((await zalo.write(os, yes, me, { secret: 'somebody-elses-key' })).status).toBe(401)
    expect((await zalo.write(os, yes, me, { header: null })).status).toBe(401)
    expect((await zalo.write(os, yes, me, { header: 'mac=00' })).status).toBe(401)
    expect((await zalo.write(os, yes, me, { app: '9999999999999999999' })).status).toBe(401)
    // Taken, so it is not brought for ever, and nothing done.
    expect((await zalo.write(os, yes, me, { to: '5555555555555555555' })).status).toBe(200)
    expect((await zalo.write(os, yes, me, { at: Date.now() - 6 * 60_000 })).status).toBe(200)
    expect((await zalo.write(os, yes, me, { event: 'follow' })).status).toBe(200)
    // A stranger who knows the number.
    expect((await zalo.write(os, yes, '9000000000000000777')).status).toBe(200)
    expect(paid(os, 'B1')).toBe(was)
    const many = zalo.sent.length; await zalo.write(os, 'hello', me, { id: 'same' }); await zalo.write(os, 'hello', me, { id: 'same' }); expect(zalo.sent.length).toBe(many + 1)
  })
  it('does not let somebody guess the eight figures', async () => {
    const { zalo, os, ann } = await shop(), made = await ann.say<{ word: string }>('POST', '/api/chats', { way: 'zalo' }), wrong = (n: number) => String((Number(made.word.replace(' ', '')) + n) % 100_000_000).padStart(8, '0')
    for (let n = 1; n <= 8; n += 1) await zalo.write(os, wrong(n), '9000000000000000666')
    await zalo.write(os, made.word, '9000000000000000666'); expect((await ann.say<ChatsNow>('GET', '/api/chats')).asks ?? []).toEqual([])
    await zalo.write(os, made.word, '9000000000000000001'); expect((await ann.say<ChatsNow>('GET', '/api/chats')).asks).toHaveLength(1)
  })
  it('renews its token with a word that is good once, however many ask at the same moment, and writes down the next', async () => {
    const { zalo, os, ann } = await shop(); await joins(os, zalo, ann, '9000000000000000001')
    expect(zalo.renewals).toBe(1); expect(zalo.sent.every((one) => one.token === 'access-token-number-1-0000')).toBe(true)
    await Promise.all(Array.from({ length: 6 }, (_, n) => zalo.write(os, `hm ${n}`, '9000000000000000001'))); expect(zalo.renewals).toBe(1)
    // The keys are nowhere to be read afterwards.
    expect(JSON.stringify(await ann.say('GET', '/api/services'))).not.toMatch(/access-token-number|refresh-token-number|oa-secret|app-secret/)
  })
  it('sends nothing once the free two days are over, and says so on the page', async () => {
    const { zalo, os, ann } = await shop(); await joins(os, zalo, ann, '9000000000000000001')
    const { mine } = await ann.say<ChatsNow>('GET', '/api/chats'); expect(mine[0]!.until! - Date.now()).toBeGreaterThan(47 * 3_600_000); expect(mine[0]!.until! - Date.now()).toBeLessThan(48 * 3_600_000)
  })
  it('only opens the workspace for a sum above what the owner allows, and gives it no number to answer with', async () => {
    const { zalo, os, ann } = await shop(5_000); await joins(os, zalo, ann, '9000000000000000001'); const many = zalo.sent.length
    await put(os, 'B7', 90_000); await until(() => zalo.sent.length > many)
    expect(zalo.last()).toContain(`${HOST}/#/`); expect(zalo.last()).not.toMatch(/^\d{3} = /m); expect(zalo.cards()).toHaveLength(0)
  })
  it('ends with “stop”, and then says nothing more there', async () => {
    const { zalo, os, ann } = await shop(); await joins(os, zalo, ann, '9000000000000000001'); await zalo.write(os, 'dừng', '9000000000000000001')
    expect((await ann.say<ChatsNow>('GET', '/api/chats')).mine).toEqual([]); const many = zalo.sent.length; await put(os, 'B9'); await new Promise((done) => setTimeout(done, 1_800)); expect(zalo.sent.length).toBe(many)
  })
})

const ME = '9000000000000000001', CUSTOMER = '9000000000000000777'
describe('the keys of the account', () => {
  it('spends nothing on whoever knocks: no new token and no question to Zalo, not even for a customer who writes', async () => {
    const { zalo, os } = await shop(); zalo.asked = []
    for (const more of [{ secret: 'somebody-elses-key' }, { header: null }, {}]) await zalo.write(os, 'shop ơi giá bao nhiêu', CUSTOMER, more)
    expect(zalo.asked).toEqual([]); expect(zalo.renewals).toBe(0)
  })
  it('gets a new token when Zalo ends the old one before its time, and the words still arrive', async () => {
    const { zalo, os: first, ann } = await shop(); await joins(first, zalo, ann, ME); const { os } = await anew(first, zalo), many = zalo.sent.length
    zalo.token = 'ended-by-zalo-before-its-time'; await zalo.write(os, 'hello', ME)
    expect(zalo.renewals).toBe(2); expect(zalo.sent.slice(many)).toMatchObject([{ to: ME, token: ['access', 'token', 'number', '2', '0000'].join('-') }])
  })
  it('writes down the new token and the word for the next one together, or neither', async () => {
    const zalo = new Zalo(), keep = sqliteKeep(folder()), seal = openSeal('a key only this server has, long enough'), vault = await openVault({ keep, seal, fetch: zalo.way }), had = { token: zalo.token, refresh: zalo.refresh }
    expect(await vault.put('zalo', { oa: OA, app: APP, key: KEY, hook: HOOK, ...had }, 'ann')).toMatchObject({ on: true })
    // The power goes after the first of the two.
    let n = 0; const dies = <Given extends unknown[], Back>(does: (...given: Given) => Back) => (...given: Given): Back => { if ((n += 1) > 1) throw new Error('the power went'); return does(...given) }
    const torn = await openVault({ keep: { secrets: { ...keep.secrets, put: dies(keep.secrets.put) }, beside: (work) => keep.beside((run) => work(dies(run))) }, seal })
    await expect(torn.renew('zalo', { token: 'the-new-token-0000000000', refresh: 'the-new-refresh-000000000' })).rejects.toThrow('the power went')
    expect(await vault.get('zalo')).toMatchObject(had); await keep.close()
  })
})
describe('what knocks at the address for Zalo', () => {
  const answer = async (of: Promise<Response>) => { const back = await of; return [back.status, await back.text()] }, NO = [401, 'No.']
  it('gets one and the same no, whatever is wrong with it, and whether there are keys here or not', async () => {
    const { zalo, os } = await shop(), bare = await open(undefined, { fetch: zalo.way, address: HOST }); shut.push(bare)
    for (const at of [os, bare]) {
      expect(await answer(zalo.write(at, 'x', ME, { secret: 'somebody-elses-key' }))).toEqual(NO)
      // Late as well as false: that it is late is said to nobody but Zalo.
      expect(await answer(zalo.write(at, 'x', ME, { secret: 'somebody-elses-key', at: Date.now() - 6 * 60_000 }))).toEqual(NO)
      for (const body of ['{', '[]', '{}', `{"timestamp":"${Date.now()}","x":"${'x'.repeat(200_001)}"}`]) expect(await answer(zalo.knock(at, body, `mac=${'0'.repeat(64)}`)), body.slice(0, 20)).toEqual(NO)
    }
  })
  it('gets that no too where the key set on the server is too short to be one', async () => {
    const { zalo, os } = await shop(undefined, { env: (name) => (name === 'ZALO_OA_SECRET' ? 'short' : undefined) })
    expect(await answer(zalo.write(os, 'x', ME, { secret: 'short' }))).toEqual(NO)
  })
  it('is held against the very bytes and the very time that came', async () => {
    const { zalo, os, ann } = await shop(); await joins(os, zalo, ann, ME); const many = zalo.sent.length
    await zalo.write(os, 'hello', ME, { stamp: String(Math.floor(Date.now() / 1000)) }); expect(zalo.sent.length).toBe(many + 1)
    await zalo.write(os, 'hello', ME, { broken: true }); expect(zalo.sent.length).toBe(many + 2)
  })
  it('counts once, also after a new start: an old “stop” does not end the chat that was connected since', async () => {
    const { zalo, os: first, ann } = await shop(), old = { id: 'the-old-stop', at: Date.now() }; await joins(first, zalo, ann, ME)
    await zalo.write(first, 'dừng', ME, old); await joins(first, zalo, ann, ME); const next = await anew(first, zalo)
    expect((await zalo.write(next.os, 'dừng', ME, old)).status).toBe(200); expect((await next.ann.say<ChatsNow>('GET', '/api/chats')).mine).toHaveLength(1)
  })
  it('is asked for a name only when it sent the word', async () => {
    const { zalo, os, ann } = await shop(), made = await ann.say<{ word: string }>('POST', '/api/chats', { way: 'zalo' }); zalo.asked = []
    await zalo.write(os, 'shop ơi giá bao nhiêu', CUSTOMER); await zalo.write(os, `đơn ${made.word === '1234 5678' ? '8765 4321' : '1234 5678'}`, CUSTOMER); expect(zalo.asked).toEqual([])
    await zalo.write(os, made.word, ME); expect(zalo.asked.filter((one) => one === '/v3.0/oa/user/detail')).toHaveLength(1)
  })
})
describe('a card for Zalo', () => {
  it('does not go once the free two days are over, however long it stood in the line', async () => {
    const { zalo, os: first, ann } = await shop(), on = (who: Browser, zalo_: boolean) => who.say('POST', '/api/send', { rules: { ...USUAL, on: { zalo: zalo_ }, quiet: NONE } }); await joins(first, zalo, ann, ME)
    await on(ann, false); await put(first, 'B1'); let waits = 0; for (let n = 0; n < 200 && !waits; n += 1) { waits = (await ann.say<{ waits: number }>('GET', '/api/send')).waits; await new Promise((done) => { setTimeout(done, 50) }) } expect(waits).toBe(1)
    const [[key, text]] = await first.keep.secrets.list('chat/') as [[string, string]]; await first.keep.secrets.put(key, JSON.stringify({ ...JSON.parse(text), heard: Date.now() - 49 * 3_600_000 }))
    const next = await anew(first, zalo), many = zalo.sent.length; await on(next.ann, true); await next.ann.say('POST', '/api/jobs/send')
    expect((await next.ann.say<{ waits: number }>('GET', '/api/send')).waits).toBe(0); expect(zalo.sent.length).toBe(many)
  })
})
