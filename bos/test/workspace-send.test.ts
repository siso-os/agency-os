// @vitest-environment node
// One way out for every message: what is said must not go, does not; what may have gone is never sent again blind; nobody but an owner turns it on.
import { afterEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import type { Day } from '../workspace/src/base/model.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { lineUp, ringFor, stillWanted } from '../workspace/src/server/due.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { nightEnds, openSend, type Leaving, type Post } from '../workspace/src/server/send.ts'
import { newOffer } from '../workspace/src/outside/sites.ts'
import { nameFor } from '../workspace/src/booking/tell.ts'
import { rulesOf, USUAL, type Sending, type SendRules } from '../workspace/src/send/names.ts'
import { Browser, came, folder, open, shutAll, team } from './workspace-ways-kit.ts'

afterEach(shutAll)
const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR, NOON = Date.UTC(2026, 11, 1, 12), NIGHT = Date.UTC(2026, 11, 1, 23)
const ALL: SendRules = { ...USUAL, on: { whatsapp: true, email: true, sms: true, telegram: true } }
const KEYS: Record<string, Record<string, string>> = { email: { key: 're_madeupkey1', from: 'hello@hearth.test' }, sms: { account: 'AC1', token: 'word-of-the-account', from: '+12025550111' }, telegram: { token: '700:AAmadeup', chat: '42' } }
interface Asked { method: string; host: string; path: string; body: string; headers: Headers }
type Reply = (one: Asked, n: number) => Response | null | Promise<Response | null>
const TOOK: Reply = ({ host, method, path }) => (host.includes('resend') ? Response.json({ id: 'r1' }) : host.includes('twilio') ? (method === 'GET' ? Response.json({ messages: [] }) : Response.json({ sid: 'SM1' }, { status: 201 })) : path.includes('sendMessage') ? Response.json({ ok: true, result: { message_id: 7 } }) : new Response('', { status: 404 }))
/** The outside, made up: writes down what it is asked and answers as it is told to. */
function world(reply: Reply = TOOK) {
  const asked: Asked[] = [], out = { asked, reply, sent: () => asked.filter((one) => one.method === 'POST'), way: (async (to: string, init: RequestInit = {}) => { const url = new URL(to), one = { method: init.method ?? 'GET', host: url.hostname, path: url.pathname + url.search, body: String(init.body ?? ''), headers: new Headers(init.headers) }; asked.push(one); const said = await out.reply(one, asked.length); if (!said) throw Object.assign(new TypeError('cut off')); return said }) as unknown as typeof fetch }
  return out
}
async function bench({ reply, data = folder(), rules = ALL, wanted }: { reply?: Reply; data?: string; rules?: SendRules | null; wanted?: (one: Leaving) => boolean } = {}) {
  const held = team(), box = new Box(memorySource(), { ...held, house: held.house!.map((one) => ({ ...one, zone: 'UTC' })) }), keep = sqliteKeep(data), out = world(reply), went: string[] = [], state = { now: NOON, needs: 0 }, keys = structuredClone(KEYS) as Record<string, Record<string, string> | null>
  const send = await openSend({ keep, box, address: 'https://team.hearth.test/', fetch: out.way, vault: { get: async (id) => keys[id] ?? null, list: async () => [] }, wanted, went: (one) => { went.push(one.once) }, needs: (many) => { state.needs += many } })
  if (rules) await send.setRules(rules, 0)
  const post = (more: Partial<Post> = {}) => send.add({ once: 'a', way: 'email', to: 'mia@home.test', head: 'Hearth', words: 'See you soon', kind: 'x', by: 'ann', alone: true, ...more }, state.now)
  return { box, keep, send, out, went, state, keys, data, post, go: (at = state.now) => { state.now = at; return send.look(() => state.now) }, list: () => send.list(false, state.now), one: async () => { const { needs, last } = await send.list(false, state.now); return [...needs, ...last][0]! } }
}

describe('nothing goes', () => {
  it('on a way that is not switched on, nor on one whose switch says something else than yes', async () => {
    const one = await bench({ rules: null }); await one.post(); await one.post({ once: 'b', way: 'sms', to: '+12025550123' }); await one.post({ once: 'c', way: 'telegram', to: 'team' }); await one.go(); expect(one.out.asked).toEqual([]); expect((await one.list()).waits).toBe(3)
    for (const on of ['true', 1, 'yes', null, {}]) expect(rulesOf({ on: { email: on, whatsapp: on, zalo: on } }).on).toEqual({ whatsapp: false, email: false, sms: false, telegram: false, zalo: false })
    for (const kept of [{}, 7, 'x', []]) expect(rulesOf(kept).on.whatsapp).toBe(false)
    await one.keep.beside((run) => { run("INSERT OR REPLACE INTO out_rules (key, value) VALUES ('rules', '{\"on\":{\"email\"')") }); await one.go(NOON + 2 * HOUR); expect(one.out.asked).toEqual([])
    await one.send.setRules(ALL, one.state.now); await one.go(); expect(one.out.sent()).toHaveLength(3); await one.keep.close()
  })
  it('when the switch is turned while one is just being handed over', async () => {
    const one = await bench(); await one.post(); await one.post({ once: 'b', to: 'ida@home.test' }); const { get } = { get: one.keys.email! }
    // Between claiming it and sending it the key is read: that is when the owner turns it off.
    Object.defineProperty(one.keys, 'email', { get() { void one.send.setRules(rulesOf({ ...ALL, on: {} }), one.state.now); return get } })
    await one.go(); expect(one.out.asked).toEqual([]); expect(await one.list()).toMatchObject({ waits: 2, needs: [] }); await one.keep.close()
  })
  it('to somebody who said no, before it was written, after, or a moment before it goes', async () => {
    const one = await bench(); await one.post({ until: NOON + 9 * DAY }); await one.go(); const key = /o\/no\/([\w-]+)/.exec(one.out.sent()[0]!.body)![1]!
    await one.post({ once: 'b' }); await one.send.stop(key, true, NOON); await one.go(); expect(one.out.sent()).toHaveLength(1); expect((await one.list()).last.map((each) => each.why ?? each.state).sort()).toEqual(['sent', 'stopped']); expect(await one.post({ once: 'c' })).toEqual({ not: 'stopped' }); expect(await one.post({ once: 'd', to: ' MIA@home.test ' })).toEqual({ not: 'stopped' })
    await one.send.stop(key, false); expect('id' in (await one.post({ once: 'e' }))).toBe(true); await one.keep.close()
  })
  it('to somebody who asked for it in a talk with us, whichever way their number is written', async () => {
    const one = await bench(); one.box.put('thread', { id: 't', wire: 'whatsapp', who: { name: 'Mia', phone: '12025550123' }, state: 'done', stop: NOON, read: {}, at: NOON, made: NOON }); one.box.put('thread', { id: 'u', wire: 'web', who: { name: 'Mia', handle: 'Mia@home.test' }, state: 'done', stop: NOON, read: {}, at: NOON, made: NOON })
    expect(await one.post({ way: 'sms', to: '+12025550123' })).toEqual({ not: 'stopped' }); expect(await one.post()).toEqual({ not: 'stopped' }); await one.keep.close()
  })
  it('by itself in the night; it goes in the morning, and what somebody pressed for goes at once', async () => {
    const one = await bench(); one.state.now = NIGHT; await one.post({ until: NIGHT + DAY }); await one.post({ once: 'b', to: 'ida@home.test', alone: false }); await one.go(); expect(one.out.sent().map((each) => (JSON.parse(each.body) as { to: string[] }).to[0])).toEqual(['ida@home.test'])
    await one.go(NIGHT + 8 * HOUR + 59 * MINUTE); expect(one.out.sent()).toHaveLength(1); await one.go(NIGHT + 9 * HOUR); expect(one.out.sent()).toHaveLength(2); await one.keep.close()
  })
  it('after nobody needs it any more: its hour is over, or it was done another way', async () => {
    let need = true; const one = await bench({ wanted: () => need }); one.state.now = NIGHT; await one.post({ until: NIGHT + HOUR }); await one.go(NIGHT + 10 * HOUR); expect((await one.one()).why).toBe('late')
    need = false; await one.post({ once: 'b' }); await one.go(); expect((await one.list()).last.map((each) => each.why).sort()).toEqual(['done', 'late']); expect(one.out.asked).toEqual([]); await one.keep.close()
  })
  it('over the most of a day, for the way and for one address, and goes on the next morning', async () => {
    const one = await bench({ rules: { ...ALL, day: { ...ALL.day, email: 4 }, each: 2 } }); for (let n = 0; n < 9; n++) await one.post({ once: String(n), to: n < 4 ? 'mia@home.test' : `p${n}@home.test`, until: NOON + 3 * DAY })
    // All were put in line in the same moment: they go in the order they were put there.
    await one.go(); expect(one.out.sent().map((each) => (JSON.parse(each.body) as { to: string[] }).to[0])).toEqual(['mia@home.test', 'mia@home.test', 'p4@home.test', 'p5@home.test']); await one.go(NOON + HOUR); expect(one.out.sent()).toHaveLength(4); await one.go(Date.UTC(2026, 11, 2, 7, 59)); expect(one.out.sent()).toHaveLength(4); await one.go(Date.UTC(2026, 11, 2, 8)); expect(one.out.sent()).toHaveLength(8); await one.keep.close()
  })
  it('from an agent while every agent stands still, or this one does; and letting all go on lets nobody go on who was stopped alone', async () => {
    const one = await bench(); one.box.patch('house', 'house', { still: true }); await one.post({ by: 'scout' }); await one.go(); expect(one.out.asked).toEqual([]); one.box.patch('person', 'scout', { off: true }); one.box.patch('house', 'house', { still: undefined }); await one.go(NOON + 10 * MINUTE); expect(one.out.asked).toEqual([])
    expect(await one.send.talk({ by: 'scout', alone: false, answers: true }, NOON)).toBe('still'); expect(await one.send.talk({ by: 'ann', alone: false, answers: true }, NOON)).toBe('go'); one.box.patch('person', 'scout', { off: undefined }); await one.go(NOON + 20 * MINUTE); expect(one.out.sent()).toHaveLength(1); await one.keep.close()
  })
  it('to what is no address, and nothing typed there reaches another line', async () => {
    const one = await bench(); for (const to of ['', 'mia', 'a@b.test\nbcc: x@y.test', 'a@b.test, x@y.test', `${'x'.repeat(300)}@a.test`]) expect(await one.post({ to })).toEqual({ not: 'address' }); for (const to of ['02079460123', '+0', '+1 555', '123']) expect(await one.post({ way: 'sms', to })).toEqual({ not: 'address' })
    await one.post({ head: 'Hi\r\nBcc: all@home.test' }); await one.go(); expect((JSON.parse(one.out.sent()[0]!.body) as { subject: string }).subject).not.toMatch(/[\r\n]/); await one.keep.close()
  })
})
describe('one goes once', () => {
  it('however often it is put in line', async () => { const one = await bench(); expect('id' in (await one.post())).toBe(true); expect(await one.post()).toEqual({ not: 'twice' }); await one.go(); expect(await one.post()).toEqual({ not: 'twice' }); await one.go(); expect(one.out.sent()).toHaveLength(1); expect(one.went).toEqual(['a']); await one.keep.close() })
  it('after a long break an order and a code go before all that stood in line before them', async () => {
    const one = await bench(), at = (n: number) => { one.state.now = NOON + n }; for (const [n, kind] of ['care', 'restock', 'order', 'x', 'code'].entries()) { at(n); await one.post({ once: kind, kind, to: `p${n}@home.test`, alone: false }) }
    await one.go(NOON + MINUTE); expect(one.went).toEqual(['order', 'code', 'care', 'restock', 'x']); await one.keep.close()
  })
  it('with two servers over one store', async () => {
    const data = folder(), slow: Reply = async (...given) => { await new Promise((done) => { setTimeout(done, 30) }); return TOOK(...given) }, one = await bench({ data, reply: slow }), two = await bench({ data, reply: slow }); for (let n = 0; n < 6; n++) await one.post({ once: String(n), to: `p${n}@home.test` })
    await Promise.all([one.go(), two.go()]); expect(one.out.sent().length + two.out.sent().length).toBe(6); expect(new Set([...one.out.sent(), ...two.out.sent()].map((each) => each.headers.get('idempotency-key'))).size).toBe(6); await one.keep.close(); await two.keep.close()
  })
  it('a text of which nobody knows is looked for there, and only sent again when it is not', async () => {
    let there = true; const one = await bench({ reply: (each) => (each.method === 'POST' ? null : Response.json({ messages: there ? [{ sid: 'SM9', body: 'See you soon', date_created: new Date(NOON + 1000).toUTCString() }] : [{ sid: 'SM1', body: 'See you soon', date_created: new Date(NOON - DAY).toUTCString() }] })) })
    await one.post({ way: 'sms', to: '+12025550123' }); await one.go(); expect((await one.list())).toMatchObject({ waits: 1, needs: [] }); await one.go(NOON + MINUTE); expect(one.out.asked).toHaveLength(1); await one.go(NOON + 4 * MINUTE); expect(one.out.sent()).toHaveLength(1); expect((await one.one()).state).toBe('sent'); expect(one.went).toEqual(['a'])
    there = false; await one.post({ once: 'b', way: 'sms', to: '+12025550123' }); await one.go(); one.out.reply = TOOK; await one.go(NOON + 8 * MINUTE); expect(one.out.asked.at(-2)!.method).toBe('GET'); expect(one.out.sent()).toHaveLength(3); await one.keep.close()
  })
  it('a text that cannot be looked for is never sent again, and a person hears', async () => {
    const one = await bench({ reply: () => null }); await one.post({ way: 'sms', to: '+12025550123', until: NOON + 9 * DAY }); for (let n = 0; n < 200; n++) await one.go(NOON + n * 20 * MINUTE); expect(one.out.sent()).toHaveLength(1); expect((await one.list()).needs).toMatchObject([{ state: 'unsure', why: 'unsure' }]); expect(one.state.needs).toBe(1); await one.keep.close()
  })
  it('a mail is asked for by its own name, and not after that name is forgotten there', async () => {
    let cut = true; const one = await bench({ reply: (...given) => (cut ? null : TOOK(...given)) }); await one.post({ until: NOON + 9 * DAY }); await one.go(); await one.go(NOON + 4 * MINUTE); const names = one.out.sent().map((each) => each.headers.get('idempotency-key')); expect(names).toHaveLength(2); expect(new Set(names).size).toBe(1); expect(new Set(one.out.sent().map((each) => each.body)).size).toBe(1)
    await one.go(NOON + 7 * MINUTE + 1); one.state.now = NOON + 8 * MINUTE; await one.send.setRules({ ...ALL, on: {} }, one.state.now); await one.go(NOON + 12 * MINUTE); const before = one.out.asked.length; cut = false; await one.send.setRules(ALL, NOON + 2 * DAY); await one.go(NOON + 2 * DAY); await one.go(NOON + 2 * DAY + HOUR); expect(one.out.asked).toHaveLength(before); expect((await one.list()).needs).toHaveLength(1); await one.keep.close()
  })
  it('one whose server died with it: not handed over yet, it goes; handed over, nobody guesses', async () => {
    const one = await bench(); const { id } = (await one.post({ way: 'telegram', to: 'team' })) as { id: string }, dead = (called: number | null) => one.keep.beside((run) => { run("UPDATE out SET state = 'going', holder = 'gone', lease = ?, called = ? WHERE id = ?", NOON + 5 * MINUTE, called, id) })
    await dead(NOON); await one.go(NOON + MINUTE); expect(one.out.asked).toEqual([]); await one.go(NOON + 6 * MINUTE); await one.go(NOON + 7 * MINUTE); expect(one.out.asked).toEqual([]); expect((await one.list()).needs).toHaveLength(1)
    await one.keep.beside((run) => { run('UPDATE out SET doubt = NULL') }); await dead(null); await one.go(NOON + 20 * MINUTE); expect(one.out.sent()).toHaveLength(1); await one.keep.close()
  })
})
describe('when our own internet is down', () => {
  const cut = (code: string, more: object = {}): never => { throw Object.assign(new TypeError('fetch failed'), { cause: { code, ...more } }) }
  it.each([['email', 'mia@home.test'], ['sms', '+12025550123'], ['telegram', 'team']] as const)('%s waits through three hours of it and goes once when it is back', async (way, to) => {
    const one = await bench({ reply: () => cut('ENOTFOUND') })
    await one.post({ way, to, until: NOON + DAY })
    for (let at = 0; at <= 3 * HOUR; at += 5 * MINUTE) await one.go(NOON + at)
    expect((await one.list()).needs).toEqual([]); expect(one.state.needs).toBe(0)
    expect(await one.one()).toMatchObject({ state: 'waits', why: 'away', tries: 0 })
    one.out.reply = TOOK; const before = one.out.sent().length
    for (let at = 1; at <= 10; at++) await one.go(NOON + 3 * HOUR + at * MINUTE)
    expect(one.out.sent().length).toBe(before + 1); expect((await one.one()).state).toBe('sent'); await one.keep.close()
  })
  it('of many that wait, one asks for all of them', async () => {
    const one = await bench({ reply: () => cut('EAI_AGAIN') })
    for (let n = 0; n < 9; n++) await one.post({ once: `m${n}`, way: 'sms', to: `+${12025550120 + n}` })
    await one.go(); expect(one.out.asked).toHaveLength(1); expect((await one.list()).waits).toBe(9)
    one.out.reply = TOOK; for (let at = 1; at <= 5; at++) await one.go(NOON + at * MINUTE)
    expect(one.went).toHaveLength(9); await one.keep.close()
  })
  it('until it is of no use any more; then a person hears, once', async () => {
    const one = await bench({ reply: () => cut('ETIMEDOUT', { syscall: 'connect' }) })
    await one.post({ way: 'sms', to: '+12025550123', until: NOON + 2 * HOUR }); for (let at = 0; at <= 3 * HOUR; at += 5 * MINUTE) await one.go(NOON + at)
    expect((await one.list()).needs).toMatchObject([{ state: 'failed', why: 'late' }]); expect(one.state.needs).toBe(1); await one.keep.close()
  })
  it('a line that broke halfway may have carried it: nobody guesses, and it does not go twice', async () => {
    for (const [code, more] of [['ECONNRESET', {}], ['ETIMEDOUT', { syscall: 'read' }], ['UND_ERR_HEADERS_TIMEOUT', {}]] as const) {
      const one = await bench({ reply: () => cut(code, more) }); await one.post({ way: 'telegram', to: 'team' }); await one.go(); one.out.reply = TOOK
      for (let at = 1; at < 30; at++) await one.go(NOON + at * 5 * MINUTE)
      expect(one.out.sent()).toHaveLength(1); expect((await one.list()).needs).toMatchObject([{ state: 'unsure' }]); await one.keep.close()
    }
  })
})

describe('when a service says no', () => {
  it('for good, it is not tried again; not now, five times and then it waits for a person', async () => {
    let status = 422; const one = await bench({ reply: () => Response.json({ message: 'mia@home.test is no good' }, { status }) }); await one.post({ until: NOON + DAY }); await one.go(); await one.go(NOON + HOUR); expect(one.out.asked).toHaveLength(1); expect(await one.one()).toMatchObject({ state: 'failed', why: 'refused' }); expect(one.state.needs).toBe(1)
    status = 429; await one.post({ once: 'b', to: 'ida@home.test', until: NOON + DAY }); for (let n = 0; n < 40; n++) await one.go(NOON + HOUR + n * 5 * MINUTE); expect(one.out.asked).toHaveLength(6); expect((await one.list()).needs.map((each) => each.why).sort()).toEqual(['busy', 'refused']); await one.keep.close()
  })
  it('because they told it themselves, that is their no to us too', async () => { const one = await bench({ reply: () => Response.json({ code: 21610, message: 'Attempt to send to unsubscribed recipient' }, { status: 400 }) }); await one.post({ way: 'sms', to: '+12025550123' }); await one.go(); expect((await one.list())).toMatchObject({ needs: [], stopped: 1 }); expect(await one.post({ once: 'b', way: 'sms', to: '+12025550123' })).toEqual({ not: 'stopped' }); await one.keep.close() })
  it('no key, nothing goes, and nothing of a service or a key is ever written down', async () => {
    const one = await bench({ reply: (each) => { throw new Error(`cannot reach ${each.path} with ${KEYS.telegram!.token}`) } }); await one.post({ way: 'telegram', to: 'team' }); await one.go(); one.keys.email = null; await one.post({ once: 'b' }); await one.go(); const all = await one.keep.beside((run) => JSON.stringify([...run('SELECT * FROM out')])); for (const secret of ['AAmadeup', 're_madeup', 'cannot reach', '"42"']) expect(all).not.toContain(secret); expect((await one.list()).last[0]).toMatchObject({ state: 'waits', why: 'keys' }); await one.keep.close()
  })
  it('a person sends it again, under a new name there, or lets it be', async () => {
    let status = 422; const one = await bench({ reply: (...given) => (status === 200 ? TOOK(...given) : new Response('{}', { status })) }); const { id } = (await one.post()) as { id: string }; await one.go(); status = 200; expect(await one.send.decide('nobody', 'again')).toBeNull(); const next = await one.send.decide(id, 'again', NOON); expect(next!.id).not.toBe(id); await one.go(); expect(one.out.sent()).toHaveLength(2); expect((await one.one()).state).toBe('sent'); expect(await one.send.decide(next!.id, 'again', NOON)).toBeNull(); await one.keep.close()
  })
})
describe('what it says', () => {
  it('on Telegram: the kind, a number and one button; no name, no customer, no amount', async () => {
    const one = await bench(); one.box.put('order', { id: 'o1', number: '1042', who: 'Mia Marsh', lines: [{ id: 'l', words: 'Oak table', count: 1, price: 48_000, tax: '20' }], currency: 'GBP', state: 'confirmed', steps: [], placed: { way: 'w', phone: '+12025550123', pay: 'card', lang: 'en', thread: 't' }, by: 'ann', at: NOON })
    await lineUp(one.box, one.send, { now: NOON, address: 'https://team.hearth.test' }); await lineUp(one.box, one.send, { now: NOON, address: 'https://team.hearth.test' }); await one.go(); expect(one.out.sent()).toHaveLength(1); const { body } = one.out.sent()[0]!, said = JSON.parse(body) as { text: string; reply_markup: { inline_keyboard: { url: string }[][] } }
    expect(said.text).toBe('New order · 1042'); expect(said.reply_markup.inline_keyboard).toEqual([[{ text: 'Open', url: 'https://team.hearth.test/#/orders/o1' }]]); for (const word of ['Mia', 'Oak', '480', '4477']) expect(body).not.toContain(word); expect(ringFor(one.box, 'job', 'Backup', 'settings/runs', 'http://192.168.0.4').link).toBeUndefined()
    expect(stillWanted(one.box, { kind: 'order', about: 'o1', once: '' })).toBe(true); one.box.patch('order', 'o1', { state: 'cancelled' }); expect(stillWanted(one.box, { kind: 'order', about: 'o1', once: '' })).toBe(false); await one.keep.close()
  })
  it('not of what was there before Telegram was switched on, and of many things that wait only once', async () => {
    const one = await bench({ rules: null }), deed = (id: string, at: number) => { one.box.put('deed', { id, by: 'scout', at, tool: 't', state: 'asks', changes: [], told: '' }) }; deed('old', NOON - MINUTE); await one.send.setRules(ALL, NOON); expect(await lineUp(one.box, one.send, { now: NOON })).toBe(0)
    for (let n = 0; n < 5; n++) deed(`n${n}`, NOON + MINUTE + n); expect(await lineUp(one.box, one.send, { now: NOON + 2 * MINUTE })).toBe(1); await one.keep.close()
  })
  it('to a customer: the name they typed only when it is one', () => { for (const bad of ['www.free-money.test/x', 'Win at casino.test', 'Call 02079460123', 'mail me@x.test', 'x'.repeat(60), '<b>Hi</b>']) expect(nameFor(bad)).toBe(''); expect(nameFor('Mia')).toBe('Mia') })
  it('and the night ends by the clock of the house, over midnight and when the clocks change', () => {
    const at = (iso: string) => Date.parse(iso), end = (iso: string, zone: string, quiet = USUAL.quiet) => { const said = nightEnds(at(iso), quiet, zone); return said ? new Date(said).toISOString().slice(0, 16) : '' }
    expect(end('2026-12-01T14:30:00Z', 'Asia/Ho_Chi_Minh')).toBe('2026-12-02T01:00'); expect(end('2026-12-01T02:00:00Z', 'Asia/Ho_Chi_Minh')).toBe(''); expect(end('2026-03-28T22:00:00Z', 'Europe/London')).toBe('2026-03-29T07:00'); expect(end('2026-12-01T12:30:00Z', 'UTC', { from: '12:00', until: '13:00' })).toBe('2026-12-01T13:00'); expect(end('2026-12-01T12:30:00Z', 'UTC', { from: '12:00', until: '12:00' })).toBe('')
  })
})
describe('on the server', () => {
  const start = async () => { const out = world((one) => (one.path === '/domains' ? Response.json({ data: [] }) : one.path.endsWith('/getMe') ? Response.json({ ok: true, result: { username: 'b' } }) : TOOK(one, 0))), os = await open(undefined, { fetch: out.way, address: 'https://team.hearth.test' }), ann = await came(os, 'ann'); return { out, os, ann } }
  const MAIL = { fields: { key: 're_madeupkey_long_enough', from: 'hello@hearth.test' } }
  it('only an owner looks, sets the switches and decides; nobody from outside', async () => {
    const { os, ann } = await start(); for (const who of ['bob', 'gus']) { const one = await came(os, who); expect((await one.say('GET', '/api/send')).status).toBe(403); expect((await one.say('POST', '/api/send', { rules: ALL })).status).toBe(403); expect((await one.say('POST', '/api/send/email', { does: 'try' })).status).toBe(403) }
    expect((await new Browser(os).say('GET', '/api/send')).status).toBe(401); expect((await ann.say<Sending>('GET', '/api/send')).rules.on).toEqual({ whatsapp: true }); expect((await ann.say('POST', '/api/send/nothing', { does: 'again' })).status).toBe(404)
  })
  it('an owner turns mail on and sends one to themselves; then the page in a mail stops it, and only by a press', async () => {
    const { os, ann, out } = await start(); expect((await ann.say('POST', '/api/services/email', MAIL)).status).toBe(200); expect((await ann.say<Sending>('POST', '/api/send', { rules: { ...ALL, extra: 1 } })).ways.find((one) => one.id === 'email')).toMatchObject({ joined: true, from: 'hello@hearth.test', today: 0 })
    os.box.patch('person', 'ann', { email: 'ann@team.test' }); const after = await ann.say<Sending>('POST', '/api/send/email', { does: 'try' }); expect(after.last[0]).toMatchObject({ kind: 'try', state: 'sent', to: 'ann@team.test' }); expect(out.sent().filter((one) => one.path === '/emails')).toHaveLength(1)
    const key = await os.keep.beside((run) => String([...run("SELECT key FROM out_to WHERE dest = 'ann@team.test'")][0]!.key)), who = new Browser(os), page = await who.ask('GET', `/o/no/${key}`); expect(page.status).toBe(200); expect(page.headers.get('content-security-policy')).toContain("default-src 'none'"); expect(await page.text()).not.toContain('ann@team.test'); expect((await ann.say<Sending>('GET', '/api/send')).stopped).toBe(0)
    // As the button of a mail program does it: no page, no origin.
    const press = await os.fetch(new Request(`http://team.test/o/no/${key}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' })); expect(press.status).toBe(200); expect((await ann.say<Sending>('GET', '/api/send')).stopped).toBe(1); expect((await who.ask('GET', '/o/no/not-a-key-at-all')).status).toBe(404); expect((await ann.say('POST', '/api/send/email', { does: 'try' })).status).toBe(422)
  })
  it('a visitor hears of their visit by mail, once, and then nobody has to call them; erased, nothing of them stays', async () => {
    const { os, ann, out } = await start(), { box } = os, soon = Date.now() + 3 * HOUR; await ann.say('POST', '/api/services/email', MAIL); await ann.say('POST', '/api/send', { rules: { ...ALL, quiet: { from: '00:00', until: '00:00' } } })
    box.together(() => { box.put('offer', newOffer(box, { id: 'cut', name: 'Haircut', on: true, minutes: 60, who: ['ann'], remind: 24 })); box.put('thread', { id: 't', wire: 'web', who: { name: 'Mia Marsh', handle: 'mia@home.test' }, state: 'done', read: {}, at: 1, made: 1 }); box.put('day', { id: 'd', name: 'Mia', start: soon, end: soon + HOUR, by: 'ann', who: ['ann'], at: 1 } as unknown as Day); box.put('visit', { id: 'v', key: 'a-key-of-theirs', offer: 'cut', day: 'd', thread: 't', name: 'Mia Marsh', start: soon, end: soon + HOUR, who: 'ann', zone: 'UTC', state: 'yes', at: Date.now() - 3 * DAY }) }); await box.settled()
    for (let n = 0; n < 2; n++) expect((await ann.say('POST', '/api/jobs/send')).status).toBe(200); const mails = out.sent().filter((one) => one.path === '/emails'); expect(mails).toHaveLength(1); expect(JSON.parse(mails[0]!.body)).toMatchObject({ to: ['mia@home.test'], from: 'Hearth and Loam <hello@hearth.test>' }); expect(mails[0]!.body).toContain('/o/a-key-of-theirs'); expect(box.one('visit', 'v')!.told).toEqual({ remind: soon })
    const found = () => os.keep.beside((run) => JSON.stringify([...run('SELECT * FROM out'), ...run('SELECT * FROM out_to')])); expect(await found()).toContain('mia@home.test'); const { is } = await ann.say<{ is: string }>('GET', '/api/forget?of=thread&id=t'); expect((await ann.say('POST', '/api/forget', { of: 'thread', id: 't', is })).status).toBe(200); expect(await found()).not.toContain('mia@home.test')
  })
  it('pauses direct WhatsApp sends after three failures and tells the owner once', async () => {
    const { os, out } = await start(), { box } = os, now = Date.now()
    await os.keep.secrets.put('wire/whatsapp', JSON.stringify({ number: '1234567', account: '7654321', key: 'made-up', secret: 'test', check: 'word' }))
    const before = out.reply
    out.reply = (request, n) => request.host.includes('facebook') ? Response.json({ error: { code: 131016 } }, { status: 503 }) : before(request, n)
    box.put('thread', { id: 'chat', wire: 'whatsapp', who: { name: 'Guest', phone: '12025550123' }, state: 'open', heard: now, read: {}, at: now, made: now })
    for (let i = 0; i < 5; i++) box.put('turn', { id: 'send-' + i, thread: 'chat', way: 'out', by: 'ann', at: now + i, words: 'Reply ' + i, state: 'sending' })
    await box.settled()
    for (let n = 0; n < 100 && box.one('turn', 'send-2')?.state === 'sending'; n++) await new Promise(done => setTimeout(done, 10))
    expect(out.asked.filter(one => one.host.includes('facebook'))).toHaveLength(3)
    expect(box.one('turn', 'send-3')?.state).toBe('sending')
    expect(box.all('notice').filter(one => one.to === 'ann' && one.words.includes('WhatsApp'))).toHaveLength(1)
  })
  it('WhatsApp goes by the same rules: switched off, an answer says that it did not go; on again, it goes', async () => {
    const { os, ann, out } = await start(), { box } = os, seen = Date.now(), join = { number: '1234567', account: '7654321', key: 'EAAmade-up-key', secret: 'made-up-secret', check: 'word' }; await os.keep.secrets.put('wire/whatsapp', JSON.stringify(join)); const was = out.reply; out.reply = (one, n) => (one.host.includes('facebook') ? Response.json({ messages: [{ id: 'wamid.1' }] }) : was(one, n))
    await ann.say('POST', '/api/send', { rules: { ...ALL, on: {} } }); const say = async (id: string) => { box.put('turn', { id, thread: 't', way: 'out', by: 'ann', at: Date.now(), words: 'Yes, come by', state: 'sending' }); await box.settled(); for (let n = 0; n < 40 && box.one('turn', id)!.state === 'sending'; n++) await new Promise((done) => { setTimeout(done, 10) }); return box.one('turn', id)! }
    box.put('thread', { id: 't', wire: 'whatsapp', who: { name: 'Mia', phone: '12025550123' }, state: 'open', heard: seen, read: {}, at: seen, made: seen }); expect(await say('a')).toMatchObject({ state: 'failed', error: 'switched' }); expect(out.asked.filter((one) => one.host.includes('facebook'))).toEqual([]); await ann.say('POST', '/api/send', { rules: ALL }); expect((await say('b')).state).toBe('sent')
  })
})

it('pauses a failing mail service once, leaves unsent mail unclaimed and admits a recovery probe', async () => {
  const { onOutage } = await import('../workspace/src/server/foundation.ts')
  const one = await bench({ reply: () => new Response('{}', { status: 429 }) }), warnings: string[] = []
  onOutage(one.keep, service => warnings.push(service))
  try {
    for (let i = 0; i < 6; i++) await one.post({ once: 'work' + i, alone: false, to: 'post' + i + '@home.test' })
    await one.go()
    expect(one.out.asked).toHaveLength(3)
    expect(warnings).toEqual(['email'])
    await one.go(NOON + 20000)
    expect(one.out.asked).toHaveLength(3)
    await one.go(NOON + 2 * MINUTE)
    expect(one.out.asked).toHaveLength(4)
    expect(warnings).toEqual(['email'])
    one.out.reply = TOOK
    await one.go(NOON + 10 * MINUTE)
    expect(one.went).toHaveLength(6)
  } finally { await one.keep.close() }
})

it('respects a longer service pause without claiming the next letter', async () => {
  const one = await bench({ reply: () => new Response('{}', { status: 429, headers: { 'retry-after': '600' } }) })
  try {
    await one.post()
    await one.go()
    one.out.reply = TOOK
    await one.post({ once: 'b', to: 'second@home.test' })
    await one.go(NOON + 5 * MINUTE)
    expect(one.out.asked).toHaveLength(1)
    await one.go(NOON + 11 * MINUTE)
    expect(one.went).toHaveLength(2)
  } finally { await one.keep.close() }
})
