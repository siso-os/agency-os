// @vitest-environment node
// The keys of outside services: taken in once, kept sealed, given to nobody, used by what they are for at once.
import { afterEach, describe, expect, it } from 'vitest'
import { SERVICES } from '../workspace/src/keys/services.ts'
import type { OwnDoor } from '../workspace/src/server/own.ts'
import { openSeal } from '../workspace/src/server/seal.ts'
import type { Serving } from '../workspace/src/server/server.ts'
import { openVault } from '../workspace/src/server/vault.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { Browser, KEY, came, folder, open, shutAll, stop } from './workspace-ways-kit.ts'

afterEach(shutAll)
const TOKEN = '7000000001:AAthis-is-a-made-up-token-of-a-bot', OTHER = '7000000002:AAanother-made-up-token-of-a-bot'
/** The outside: knows two tokens, and writes down whom it was asked for. */
function world() { const asked: string[] = []; const way = async (to: string) => { asked.push(new URL(to).pathname); return to.includes(TOKEN) || to.includes(OTHER) ? Response.json({ ok: true, result: { username: 'hearth_bot' } }) : new Response(JSON.stringify({ ok: false }), { status: 401 }) }; return { asked, way: way as unknown as typeof fetch } }
const start = async (more: Partial<Serving> = {}, data?: string) => { const out = world(), os = await open(data, { fetch: out.way, ...more }); return { os, out, ann: await came(os, 'ann') } }
interface Kept { ready: boolean; all: { id: string; on: boolean; why?: string; line?: string; fields: { id: string; set: boolean; end?: string; from?: string }[] }[]; why?: string }
const list = (one: Browser) => one.say<Kept>('GET', '/api/services'), put = (one: Browser, fields: unknown, id = 'telegram') => one.say<{ on?: boolean; why?: string; line?: string }>('POST', `/api/services/${id}`, { fields }), of = async (one: Browser, id = 'telegram') => (await list(one)).all.find((each) => each.id === id)!

describe('getting at a key', () => {
  it('is nobody\'s but an owner\'s, and not even an owner gets it back', async () => {
    const { os, ann } = await start(); expect((await put(ann, { token: TOKEN, chat: '4200' })).on).toBe(true)
    for (const who of ['bob', 'gus']) { const one = await came(os, who); expect((await list(one)).status).toBe(403); expect((await put(one, { token: OTHER })).status).toBe(403); expect((await one.say('DELETE', '/api/services/telegram')).status).toBe(403) }
    expect((await list(new Browser(os))).status).toBe(401)
    const { key } = await ann.say<{ key: string }>('POST', '/api/keys', { agent: 'scout', name: 'x' }); expect((await new Browser(os).ask('GET', '/api/services', undefined, { authorization: `Bearer ${key}` })).status).toBe(401)
    const all = JSON.stringify([await list(ann), await (await ann.ask('GET', '/api/all')).json(), await (await ann.ask('GET', '/api/ground')).json()]); expect(all).not.toContain(TOKEN); expect(all).not.toContain('made-up')
  })
  it('finds it sealed in the store, and a sealed one moved to another name opens nothing', async () => {
    const { os, ann } = await start(); await put(ann, { token: TOKEN, chat: '4200' }); const kept = await os.keep.secrets.list('service/'), text = JSON.stringify([kept, await os.keep.all(), await os.keep.since(0, 9_999)])
    expect(kept.length).toBeGreaterThan(0); expect(text).not.toContain(TOKEN); expect(text).not.toContain('made-up'); expect(text).toContain('v1:')
    const sealed = kept.find(([key]) => key.endsWith('/token'))![1]; await stop(os)
    const keep = sqliteKeep(os.data), vault = await openVault({ keep, seal: openSeal(KEY) }); expect((await vault.get('telegram'))?.token).toBe(TOKEN)
    await keep.secrets.put('service/sms/token', sealed); await keep.secrets.put('service/sms/account', sealed); await keep.secrets.put('service/sms/from', sealed); expect(await (await openVault({ keep, seal: openSeal(KEY) })).get('sms')).toBeNull()
    expect(await (await openVault({ keep, seal: openSeal(`${KEY}, but another`) })).get('telegram')).toBeNull(); await keep.close()
  })
  it('says so when the server has another key now, and is on again when it is pasted again', async () => {
    const { os, ann } = await start(); await put(ann, { token: TOKEN, chat: '4200' }); await stop(os)
    const out = world(), again = await open(os.data, { seal: `${KEY}, but another`, fetch: out.way }), one = await came(again, 'ann'); expect(await of(one)).toMatchObject({ on: false, why: 'lost' })
    await put(one, { token: TOKEN, chat: '4200' }); expect(await of(one)).toMatchObject({ on: true })
  })
  it('a server without a key of its own takes nothing in', async () => {
    const { os, ann } = await start({ seal: undefined }); expect((await list(ann)).ready).toBe(false); expect((await put(ann, { token: TOKEN, chat: '4200' })).status).toBe(503); expect(await os.keep.secrets.list('service/')).toEqual([])
  })
})
describe('pasting one', () => {
  it('is tried before it is kept: a wrong one changes nothing', async () => {
    const { ann, out } = await start(); expect(await put(ann, { token: '7000000003:AAwrong-made-up-token-of-a-bot-x', chat: '4200' })).toMatchObject({ status: 422 }); expect((await of(ann)).on).toBe(false)
    await put(ann, { token: TOKEN, chat: '4200' }); expect(await of(ann)).toMatchObject({ on: true, line: '@hearth_bot' }); await put(ann, { token: 'not a token' }); expect((await of(ann)).on).toBe(true)
    expect(out.asked.every((path) => path.endsWith('/getMe'))).toBe(true)
  })
  it('an empty field leaves what is there, and only what was typed is changed', async () => {
    const { ann } = await start(); await put(ann, { token: TOKEN, chat: '4200' }); expect((await put(ann, { token: '   ', chat: '-100777' })).on).toBe(true)
    expect((await of(ann)).fields).toEqual([{ id: 'token', set: true, end: '-bot' }, { id: 'chat', set: true, says: '-100777' }]); await put(ann, { token: OTHER }); expect((await of(ann)).fields[1]).toMatchObject({ set: true, says: '-100777' })
  })
  it('half of what is needed is not on', async () => { const { ann } = await start(); expect((await put(ann, { token: TOKEN })).status).toBe(422); expect((await of(ann)).on).toBe(false) })
  it('takes words of one line and no more than a key is long; nothing it does not know', async () => {
    const { ann } = await start()
    for (const token of [`${TOKEN}\nX-Other: 1`, 'x'.repeat(9_000), 7, { a: 1 }]) expect((await put(ann, { token, chat: '4200' })).status).toBe(422)
    expect((await put(ann, { token: TOKEN, chat: '4200', more: 'x' })).status).toBe(422); expect((await put(ann, {}, 'nothing')).status).toBe(404); expect((await put(ann, [], 'telegram')).status).toBe(422)
  })
  it('the other owners hear who changed it, and never what', async () => {
    const { os, ann } = await start(); await put(ann, { token: TOKEN, chat: '4200' }); const said = os.box.all('notice').filter((one) => one.to === 'olga').map((one) => one.words); expect(said).toHaveLength(1); expect(said[0]).toContain('Telegram'); expect(said[0]).not.toContain('-bot')
  })
  it('is gone when it is taken away', async () => { const { os, ann } = await start(); await put(ann, { token: TOKEN, chat: '4200' }); await ann.say('DELETE', '/api/services/telegram'); expect((await of(ann)).on).toBe(false); expect(await os.keep.secrets.list('service/telegram')).toEqual([]) })
  it('what stands in the server\'s own surroundings goes first, and is only named', async () => {
    const { os, ann } = await start({ env: (name) => ({ TELEGRAM_TOKEN: OTHER, TELEGRAM_CHAT: ' ' })[name] }); await put(ann, { token: TOKEN, chat: '4200' })
    expect((await of(ann)).fields).toEqual([{ id: 'token', set: true, from: 'server' }, { id: 'chat', set: true, says: '4200' }]); expect(os).toBeTruthy()
  })
})
describe('what it is for', () => {
  it('a block of their own has its own key at once, and nobody else\'s', async () => {
    const got: unknown[] = [], block: OwnDoor = { keys: { name: 'Library', fields: [{ id: 'word', label: ['Word', 'Từ'], secret: true }] }, open: async (_request, _who, _box, keys) => { got.push(await keys()); return new Response('ok') } }
    const { os, ann } = await start({ own: { library: block } }), bob = await came(os, 'bob'); await put(ann, { token: TOKEN, chat: '4200' }); await bob.ask('GET', '/api/own/library/a'); expect((await put(ann, { word: 'rye and barley' }, 'own-library')).on).toBe(true); await bob.ask('GET', '/api/own/library/a')
    expect(got).toEqual([null, { word: 'rye and barley' }])
  })
  it('a key for WhatsApp that was kept in the open is sealed when the server starts', async () => {
    const data = folder(), keep = sqliteKeep(data), plain = { number: '1234567', account: '7654321', key: 'EAAmade-up-key', secret: 'made-up-secret', check: 'word' }; await keep.secrets.put('wire/whatsapp', JSON.stringify(plain)); await keep.close()
    const { os, ann } = await start({}, data), kept = await os.keep.secrets.get('wire/whatsapp'); expect(kept).toMatch(/^v1:/); expect((await ann.say<{ wire: string; on: boolean }[]>('GET', '/api/wires'))).toMatchObject({ 0: { wire: 'whatsapp', on: true, check: 'word' } })
  })
  it('the page asks for no more than this server can use, and each says where to find it', () => { for (const one of SERVICES) { expect(one.fields.some((each) => each.secret), one.id).toBe(true); expect(one.where, one.id).toMatch(/^https:\/\//); expect(one.steps.length, one.id).toBeGreaterThan(1) } })
})
