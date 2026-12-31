// The inbox: what WhatsApp sends and takes, whose turn it is, an answer that waits for a yes, and the two doors on a real server.
// The cases of the ladder, the numbers, who somebody is and the shelves are those of ArnasDon/wacrm (MIT) and chatwoot/chatwoot (MIT).
import { createHmac, randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Act, Held, Person, Rule, Saying, Thread, Turn, When } from '../workspace/src/base/model.ts'
import { agree, agreeAs, refuse, takeBack } from '../workspace/src/hands/answer.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { arrive, forward, named, threadOf } from '../workspace/src/inbox/mail.ts'
import { abroad, digits, samePhone, shown } from '../workspace/src/base/phones.ts'
import { answer, blanksOf, calledBy, crossed, fillBlanks, heapOf, HOUR, inHeap, isFree, isOpen, linked, meant, nextFor, note, setState, startOf, tooLong, turnsOf, USUAL_HOURS, writing } from '../workspace/src/inbox/threads.ts'
import { errorSays } from '../workspace/src/wires/errors.ts'
import { carryMail, writeAs } from '../workspace/src/wires/pretend.ts'
import { actOf, inOklch } from '../src/frame/own-look.ts'
import { LOOKS } from '../src/frame/looks.ts'
import { readWeb, script, shownTo, slowed } from '../workspace/src/wires/web.ts'
import { equal, goesAs, open as opened, shaped, shelf, signed, whatsapp, whoIs, type Keys } from '../workspace/src/wires/whatsapp.ts'
import { runRules } from '../workspace/src/rules/turns.ts'
import { bare } from '../workspace/src/bare.ts'
import { sample } from '../workspace/src/sample.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { sees } from '../workspace/src/server/sight.ts'
import { owingOf } from '../workspace/src/order-rules/index.ts'

const NOW = new Date('2026-12-23T10:00:00').getTime(), KEYS: Keys = { number: '100200300', account: '900800700', key: 'the-key', secret: 'the-secret', check: 'our-word' }
const THREAD = (part: Partial<Thread> = {}): Thread => ({ id: 't', wire: 'whatsapp', who: { name: 'Lan Pham', phone: '84912345678' }, state: 'open', read: {}, at: 1, made: 1, heard: Date.now() - HOUR, since: Date.now() - HOUR, ...part })
const OUT = (part: Partial<Turn> = {}): Turn => ({ id: 'mine-1', thread: 't', way: 'out', by: 'me', at: 5, words: 'Hello', state: 'sending', ...part })
const boxOf = (part: Partial<Held> = {}) => new Box(memorySource(), { ...bare({ name: 'Team' }, { id: 'me', name: 'Ann Lee' }), ...part })
const knock = (value: Record<string, unknown>, number = KEYS.number) => ({ object: 'whatsapp_business_account', entry: [{ id: KEYS.account, changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { display_phone_number: '15550001111', phone_number_id: number }, ...value } }] }] })
const LAN = { profile: { name: 'Lan' }, wa_id: '84912345678' }, said = (id: string, part: Record<string, unknown>) => ({ from: '84912345678', id, timestamp: '1766480000', ...part })
const text = (id: string, body: string) => said(id, { type: 'text', text: { body } })
const read = (messages: unknown[], contacts: unknown[] = [LAN]) => opened(knock({ contacts, messages }), KEYS.number)

describe('where a talk opens', () => {
  const said = (at: number, part: Partial<Turn> = {}): Turn => ({ id: `t${at}`, thread: 't', way: 'in', by: '', at, words: 'Hi', ...part }), ours = (at: number, part: Partial<Turn> = {}) => said(at, { way: 'out', by: 'me', state: 'sent', ...part })
  it('is what they said since anybody here answered, not the oldest I never read', () => {
    expect(startOf([said(1), ours(2), said(3), ours(4), said(5), said(6)], 0)?.id).toBe('t5')
    expect(startOf([said(1), ours(2), said(3), said(4)], 3)?.id).toBe('t4')
  })
  it('is the end when somebody has answered, or when I read it all', () => {
    expect(startOf([said(1), ours(2)], 0)).toBeUndefined(); expect(startOf([said(1), said(2)], 2)).toBeUndefined(); expect(startOf([], 0)).toBeUndefined()
  })
  it('does not take a note, a failed reply or a rule\u2019s own reply for an answer', () => {
    expect(startOf([said(1), ours(2, { way: 'note' }), ours(3, { state: 'failed' }), ours(4, { via: 'rule' })], 0)?.id).toBe('t1')
  })
})

describe('numbers', () => {
  it('knows one line written two ways', () => {
    expect(digits('+1 (415) 555-0112')).toBe('14155550112')
    for (const [a, z] of [['+37060000136', '37060000136'], ['370060000136', '37060000136'], ['442079460156', '4402079460156'], ['5215555550178', '525555550178'], ['551185550121', '5511985550121']]) { expect(samePhone(a!, z!), `${a} ${z}`).toBe(true); expect(samePhone(z!, a!)).toBe(true) }
  })
  it('never takes one person for another', () => { for (const [a, z] of [['+13125550134', '12125550134'], ['+442125550134', '+12125550134'], ['370160000136', '37060000136'], ['3700060000136', '370060000136'], ['370630000136', '37060000136'], ['', '']]) expect(samePhone(a!, z!), `${a} ${z}`).toBe(false) })
  it('writes them the way they are read, and dials from home', () => { expect(shown('84905550178')).toBe('+84 905 550 178'); expect(shown('0901234501')).toBe('090 123 4501'); expect(shown(`447${'000000100'}`)).toBe(`+44 ${'7000 000100'}`); expect(abroad('090 555 0178', '84')).toBe('84905550178'); expect(abroad('+44 20 7946 0110', '84')).toBe('442079460110'); expect(abroad('0044 20 7946 0110', '84')).toBe('442079460110') })
})

describe('the ladder', () => {
  it('only goes up, and a failure is the end of it', () => {
    for (const [was, next, yes] of [['sending', 'sent', true], ['sent', 'delivered', true], ['sent', 'read', true], ['delivered', 'read', true], ['read', 'delivered', false], ['read', 'sent', false], ['delivered', 'delivered', false], ['sending', 'failed', true], ['sent', 'failed', true], ['delivered', 'failed', false], ['read', 'failed', false], ['failed', 'read', false], ['sent', 'deleted', false], [undefined, 'sent', false]] as const) expect(forward(was, next), `${was} ${next}`).toBe(yes)
  })
})

describe('what WhatsApp sends', () => {
  it('knocks first with our own word', async () => {
    const ask = (token: string) => whatsapp(KEYS).read(new Request(`http://a.test/in/whatsapp?hub.mode=subscribe&hub.challenge=4711&hub.verify_token=${token}`), new Uint8Array()).then(({ answer }) => answer)
    const good = await ask('our-word'); expect([good.status, await good.text()]).toEqual([200, '4711']); expect((await ask('guess')).status).toBe(403); expect((await ask('')).status).toBe(403)
  })
  it('is signed over the bytes as they came', async () => {
    const raw = new TextEncoder().encode('{"a":"\\u00e4 ä"}'), good = `sha256=${createHmac('sha256', 'the-secret').update(raw).digest('hex')}`
    expect(await signed(raw, good, 'the-secret')).toBe(true)
    for (const bad of [null, '', 'sha256=', good.slice(0, -1), good.slice(7), `sha256=${'0'.repeat(64)}`]) expect(await signed(raw, bad, 'the-secret')).toBe(false)
    expect(await signed(new TextEncoder().encode('{"a":"ä ä"}'), good, 'the-secret')).toBe(false); expect(await signed(raw, good, '')).toBe(false)
    expect(equal(new Uint8Array([1, 2]), new Uint8Array([1, 2, 0]))).toBe(false); expect(equal(new Uint8Array(), new Uint8Array([0]))).toBe(false)
  })
  it('text, picture, voice, file, place, card, and a tap on a button', () => {
    const { came } = read([
      text('w1', 'Xin chào'), said('w2', { type: 'image', image: { id: '11', mime_type: 'image/jpeg', caption: 'the garden' } }), said('w3', { type: 'audio', audio: { id: '12', mime_type: 'audio/ogg; codecs=opus', voice: true } }),
      said('w4', { type: 'document', document: { id: '13', mime_type: 'application/pdf', filename: 'plan.pdf' } }), said('w5', { type: 'location', location: { latitude: 11.94, longitude: 108.44, name: 'Shop', address: 'Hill 3' } }),
      said('w6', { type: 'contacts', contacts: [{ name: { formatted_name: 'Minh' }, phones: [{ phone: '+84 903 111 222', wa_id: '84903111222' }] }] }), said('w7', { type: 'button', button: { text: 'Yes, come', payload: 'x' }, context: { id: 'ours-1' } }),
      said('w8', { type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: 'a', title: 'Morning' } } }), said('w9', { type: 'unsupported', errors: [{ code: 131051 }] })])
    expect(came!.map((one) => one.words)).toEqual(['Xin chào', 'the garden', '', '', '', '', 'Yes, come', 'Morning', '…'])
    expect(came![0]).toMatchObject({ id: 'w1', at: 1766480000000, who: { name: 'Lan', phone: '84912345678' } })
    expect(came!.slice(1, 4).map((one) => one.files![0])).toEqual([{ at: '11', type: 'image/jpeg' }, { at: '12', type: 'audio/ogg' }, { at: '13', type: 'application/pdf', name: 'plan.pdf' }])
    expect(came![4]!.place).toEqual({ lat: 11.94, lng: 108.44, name: 'Shop', address: 'Hill 3' }); expect(came![5]!.card).toEqual([{ name: 'Minh', phone: '84903111222' }]); expect(came![6]!.to).toBe('ours-1')
  })
  it('somebody with a username and no number, or with both', () => {
    const one = { from_user_id: 'US.13491208655302741918', id: 'w', timestamp: '1', type: 'text', text: { body: 'hi' } }, contact = { profile: { name: 'Sheena', username: '@realsheena' }, user_id: 'US.13491208655302741918' }
    expect(whoIs(one, contact)).toEqual({ user: 'US.13491208655302741918', handle: 'realsheena', name: 'Sheena' }); expect(whoIs({ ...one, from: '16505551234' }, contact)).toMatchObject({ phone: '16505551234', user: 'US.13491208655302741918' })
    expect(whoIs({ from_user_id: '16505551234' })).toEqual({}); expect(read([{ id: 'w', type: 'text', text: { body: 'nobody' } }], []).came).toEqual([])
  })
  it('a heart, a heart taken off, a number that changed, and a voice note they listened to', () => {
    expect(read([said('r1', { type: 'reaction', reaction: { message_id: 'ours', emoji: '❤️' } }), said('r2', { type: 'reaction', reaction: { message_id: 'ours' } })]).marks!.map((one) => one.mark)).toEqual(['❤️', ''])
    expect(read([said('s', { type: 'system', system: { type: 'user_changed_number', wa_id: '84999000111', body: 'changed' } })]).moved).toEqual([{ was: { phone: '84912345678' }, now: { phone: '84999000111' } }])
    expect(opened(knock({ statuses: [{ id: 'x', status: 'played' }, { id: 'y', status: 'failed', errors: [{ code: 131026 }], biz_opaque_callback_data: 'mine-1' }, { id: 'z', status: 'warning' }] }), KEYS.number).became).toEqual([{ id: 'x', state: 'read' }, { id: 'y', state: 'failed', key: 'mine-1', error: '131026' }])
  })
  it('what is meant for another number, or is not about messages, is left alone', () => { expect(opened(knock({ contacts: [LAN], messages: [text('w', 'hi')] }, '999'), KEYS.number).came).toEqual([]); for (const odd of [{}, { object: 'page' }, { object: 'whatsapp_business_account' }, { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'account_update', value: {} }] }] }]) expect(opened(odd, KEYS.number).came).toEqual([]) })
  it('fetches files from Meta alone', async () => {
    expect(shelf('https://LOOKASIDE.FBSBX.COM/x')).not.toBeNull(); for (const bad of ['https://169.254.169.254/x', 'https://fbsbx.com.evil.test/x', 'http://lookaside.fbsbx.com/x', 'https://evilfbsbx.com/x', 'https://a:b@lookaside.fbsbx.com/x', 'https://lookaside.fbsbx.com:8443/x', 'nonsense']) expect(shelf(bad), bad).toBeNull()
    const asked: string[] = [], ask = async (url: string) => { asked.push(url); return url.includes('graph.') ? Response.json({ url: 'https://lookaside.fbsbx.com/a', mime_type: 'image/jpeg' }) : new Response(null, { status: 302, headers: { location: 'https://evil.test/a' } }) }
    expect(await whatsapp(KEYS, ask).bring!({ at: '11', type: 'image/jpeg' })).toBeNull(); expect(asked).toHaveLength(2); expect(await whatsapp(KEYS, ask).bring!({ at: '123/../me', type: 'image/jpeg' })).toBeNull(); expect(asked).toHaveLength(2)
  })
})

describe('what we send to WhatsApp', () => {
  const thread = THREAD()
  it('words, an answer to one of theirs, a link, a ready message, a file', () => {
    expect(shaped({ turn: OUT(), thread, to: 'w1' })).toEqual({ messaging_product: 'whatsapp', recipient_type: 'individual', to: '84912345678', biz_opaque_callback_data: 'mine-1', context: { message_id: 'w1' }, type: 'text', text: { body: 'Hello', preview_url: false } })
    expect(shaped({ turn: OUT({ words: 'https://a.test' }), thread })!.text.preview_url).toBe(true); expect(shaped({ turn: OUT(), thread: THREAD({ who: { name: 'S', user: 'US.1349' } }) })).toMatchObject({ recipient: 'US.1349' }); expect(shaped({ turn: OUT(), thread: THREAD({ who: { name: 'S' } }) })).toBeNull()
    expect(shaped({ turn: OUT({ ready: { id: 's', blanks: ['Lan', '5'] } }), thread, ready: { name: 'soon', lang: 'en', words: 'At {{2}}, {{1}}' } })!.template).toEqual({ name: 'soon', language: { code: 'en' }, components: [{ type: 'body', parameters: [{ type: 'text', text: 'Lan' }, { type: 'text', text: '5' }] }] })
    expect(shaped({ turn: OUT({ ready: { id: 's', blanks: ['Lan'] } }), thread, ready: { name: 'soon', lang: 'en', words: 'Hi {{name}}' } })!.template.components[0].parameters).toEqual([{ type: 'text', parameter_name: 'name', text: 'Lan' }])
    expect(shaped({ turn: OUT({ words: 'the plan' }), thread }, { id: '77', as: 'document', name: 'plan.pdf' })).toMatchObject({ type: 'document', document: { id: '77', caption: 'the plan', filename: 'plan.pdf' } }); expect(shaped({ turn: OUT(), thread }, { id: '77', as: 'audio', name: 'a.ogg' })!.audio).toEqual({ id: '77' })
    expect([goesAs('image/png', 1e6), goesAs('image/png', 9e6), goesAs('image/webp', 10), goesAs('application/pdf', 2e8)]).toEqual(['image', 'document', 'document', null])
  })
  it('says for sure that it did not go, or that nobody knows', async () => {
    const send = (ask: () => Promise<Response>) => whatsapp(KEYS, ask).send({ turn: OUT(), thread })
    expect(await send(async () => Response.json({ messages: [{ id: 'wamid.1' }] }))).toEqual({ id: 'wamid.1' }); expect(await send(async () => Response.json({ error: { code: 131026 } }, { status: 400 }))).toEqual({ error: '131026', sure: true })
    expect(await send(async () => new Response('<html>', { status: 502 }))).toEqual({ error: 'unsure', sure: false }); expect(await send(async () => { throw new Error('cut') })).toEqual({ error: 'unsure', sure: false })
  })
  it('lets in another number of ours only when an account answers on it, and answers from there', async () => {
    const other = { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: '99901', display_phone_number: '+44 20 7946 0122' }, contacts: [{ wa_id: '442079460133', profile: { name: 'Lena' } }], messages: [{ id: 'w1', from: '442079460133', timestamp: '1', type: 'image', image: { id: '5', mime_type: 'image/png' } }] } }] }] }
    expect(opened(other, KEYS.number).came).toEqual([]); expect(opened(other, KEYS.number, (shown) => shown === '442079460122').came).toMatchObject([{ number: '442079460122', line: '99901', files: [{ at: '5', line: '99901' }] }])
    const asked: string[] = [], out = whatsapp(KEYS, async (url) => { asked.push(url); return Response.json({ messages: [{ id: 'wamid.2' }] }) })
    await out.send({ turn: OUT(), thread: { ...thread, line: '99901' } }); await out.send({ turn: OUT(), thread }); await out.send({ turn: OUT(), thread: { ...thread, line: '../me' } })
    expect(asked.map((url) => url.split('/').at(-2))).toEqual(['99901', KEYS.number, KEYS.number])
  })
  it('explains in words, in both languages, and shows a number it does not know', () => { expect(errorSays('131047', 'en')).toContain('ready message'); expect(errorSays('131047', 'vi')).toContain('24 giờ'); expect(errorSays('777', 'en')).toContain('777'); expect(errorSays(undefined, 'vi')).toBe('Không gửi được.') })
  it('reads the ready messages it can fill, page by page', async () => {
    const one = (name: string, status: string, components: unknown[]) => ({ name, language: 'en', status, rejected_reason: 'NONE', components }), body = { type: 'BODY', text: 'Hi {{1}}' }
    const ask = async (url: string) => Response.json(url.includes('after=') ? { data: [one('late', 'REJECTED', [body])] } : { data: [one('hello', 'APPROVED', [body, { type: 'FOOTER', text: 'x' }]), one('photo', 'APPROVED', [{ type: 'HEADER', format: 'IMAGE' }, body])], paging: { next: 'more', cursors: { after: 'abc' } } })
    expect((await whatsapp(KEYS, ask).ready()).map((each) => [each.name, each.state])).toEqual([['hello', 'yes'], ['late', 'no']])
  })
})

describe('what came, in the workspace', () => {
  it('is one talk however often and in whatever order it knocks', async () => {
    const box = boxOf(), two = read([text('w2', 'second'), { ...text('w1', 'first'), timestamp: '1766479990' }])
    await arrive(box, 'whatsapp', two, 'en'); await arrive(box, 'whatsapp', two, 'en')
    const [thread] = box.all('thread'); expect(box.all('thread')).toHaveLength(1); expect(turnsOf(box.all('turn'), thread!.id).map((one) => one.words)).toEqual(['first', 'second']); expect(thread).toMatchObject({ state: 'open', since: 1766479990000, heard: 1766480000000, who: { name: 'Lan', phone: '84912345678' } })
    expect(box.all('turn')[0]!.id).toMatch(/^w[0-9a-f]{32}$/); expect(await named('whatsapp', 'w1')).toBe(await named('whatsapp', 'w1'))
  })
  it('finds the company it belongs to by the number', async () => { const box = new Box(memorySource(), { ...sample(), thread: [], turn: [] }); await arrive(box, 'whatsapp', read([{ ...text('w1', 'hi'), from: '442079460110' }], []), 'en'); expect(box.all('thread')[0]).toMatchObject({ row: 'northline', who: { name: '+44 207 946 0110' } }) })
  it('follows somebody to another number, and learns the second name of one it knows', async () => {
    const box = boxOf({ thread: [THREAD()] }); await arrive(box, 'whatsapp', read([said('s', { type: 'system', system: { type: 'user_changed_number', wa_id: '84999000111' } })]), 'en')
    await arrive(box, 'whatsapp', read([{ ...text('w1', 'new phone'), from: '84999000111', from_user_id: 'VN.123456' }], []), 'en'); expect(box.all('thread')).toHaveLength(1); expect(box.one('thread', 't')!.who).toEqual({ name: 'Lan Pham', phone: '84999000111', user: 'VN.123456' })
    expect(threadOf(box, 'whatsapp', { user: 'VN.123456' })?.id).toBe('t'); expect(threadOf(box, 'web', { user: 'VN.123456' })).toBeUndefined()
  })
  it('ticks go up in any order, by our own name for it when theirs is not known yet', async () => {
    const box = boxOf({ thread: [THREAD()], turn: [OUT()] }), tell = (...some: [string, string?][]) => arrive(box, 'whatsapp', opened(knock({ statuses: some.map(([status, code]) => ({ id: 'wamid.9', status, biz_opaque_callback_data: 'mine-1', ...(code ? { errors: [{ code }] } : {}) })) }), KEYS.number), 'en')
    await tell(['read'], ['delivered'], ['sent'], ['failed', '1']); expect(box.one('turn', 'mine-1')).toMatchObject({ state: 'read', from: 'wamid.9' }); expect(box.one('turn', 'mine-1')!.error).toBeUndefined()
    await arrive(box, 'whatsapp', read([said('r', { type: 'reaction', reaction: { message_id: 'wamid.9', emoji: '👍' } })]), 'en'); expect(box.one('turn', 'mine-1')!.mark).toBe('👍')
  })
  it('keeps the files in their own folder and says which to fetch', async () => { const box = boxOf(), wanted = await arrive(box, 'whatsapp', read([said('w2', { type: 'image', image: { id: '11', mime_type: 'image/jpeg' } })]), 'vi'); expect(wanted).toMatchObject([{ file: { at: '11' } }]); expect(box.one('file', wanted[0]!.id)).toMatchObject({ name: 'Ảnh Lan.jpg', by: '' }); expect(box.all('turn')[0]!.files).toEqual([wanted[0]!.id]) })
  it('a stop is kept until they say start', async () => { const box = boxOf(); await arrive(box, 'whatsapp', read([text('w1', 'STOP.')]), 'en'); expect(box.all('thread')[0]!.stop).toBeTruthy(); await arrive(box, 'whatsapp', read([text('w2', 'and one more')]), 'en'); expect(box.all('thread')[0]!.stop).toBeTruthy(); await arrive(box, 'whatsapp', read([text('w3', 'start')]), 'en'); expect(box.all('thread')[0]!.stop).toBeUndefined() })
})

describe('whose turn it is', () => {
  beforeEach(() => { vi.useFakeTimers({ now: NOW }) }); afterEach(() => { vi.useRealTimers() })
  it('an answer makes it theirs, their next word ours, and the first who answers keeps them', () => {
    const box = boxOf({ thread: [THREAD()] }); expect(tooLong(box.one('thread', 't')!, {})).toBe(true); answer(box, box.one('thread', 't')!, { words: 'Yes', files: ['a', 'b'] })
    expect(box.one('thread', 't')).toMatchObject({ state: 'waiting', whose: 'me' }); expect(box.one('thread', 't')!.since).toBeUndefined(); expect(turnsOf(box.all('turn'), 't').map((one) => [one.words, one.files])).toEqual([['Yes', ['a']], ['', ['b']]])
    writeAs(box, box.one('thread', 't')!, { words: 'Thanks' }); expect(heapOf(box.one('thread', 't')!)).toBe('open'); setState(box, box.one('thread', 't')!, 'later', NOW + HOUR); expect(heapOf(box.one('thread', 't')!)).toBe('later'); expect(heapOf(box.one('thread', 't')!, NOW + HOUR)).toBe('open')
    setState(box, box.one('thread', 't')!, 'done'); expect(box.one('thread', 't')!.until).toBeUndefined(); writeAs(box, box.one('thread', 't')!, { words: 'Wait' }); expect(box.one('thread', 't')).toMatchObject({ state: 'open', since: NOW })
  })
  it('who waited longest stands first', () => { const all = [THREAD({ id: 'a', since: 3 }), THREAD({ id: 'b', since: 1 }), THREAD({ id: 'c', since: 2, state: 'waiting' })]; expect(inHeap(all, 'open').map((one) => one.id)).toEqual(['b', 'a']) })
  it('24 hours, and never on our own website', () => { expect(isFree(THREAD({ heard: NOW - 24 * HOUR + 1 }))).toBe(true); expect(isFree(THREAD({ heard: NOW - 24 * HOUR }))).toBe(false); expect(isFree(THREAD({ heard: undefined }))).toBe(false); expect(isFree(THREAD({ wire: 'web', heard: 1 }))).toBe(true) })
  it('blanks and names', () => { expect(blanksOf('{{2}} {{1}} {{2}}')).toEqual(['1', '2']); expect(fillBlanks('{{2}} {{1}}', ['a', 'b'])).toBe('b a'); expect(calledBy('Nguyễn Thị Lan')).toBe('Lan'); expect(calledBy('Sofia Lind')).toBe('Sofia'); expect(meant('Hi {name}, {Me} here', THREAD({ who: { name: 'Sofia Lind' } }), boxOf().one('person', 'me'))).toBe('Hi Sofia, Ann here') })
  it('hours, also those that end after midnight', () => { const at = (day: string) => new Date(day).getTime(), bar = { ...USUAL_HOURS, days: [5], from: '18:00', until: '02:00' }; expect(isOpen({}, NOW)).toBe(true); expect(isOpen({}, at('2026-12-26T10:00:00'))).toBe(false); expect(isOpen({ hours: bar }, at('2026-12-26T01:00:00'))).toBe(true); expect(isOpen({ hours: bar }, at('2026-12-25T01:00:00'))).toBe(false) })
  it('two people in one talk see each other, and the second sees the first answer', () => { const thread = THREAD({ typing: { hana: NOW - 2_000, me: NOW, tom: NOW - 60_000 } }); expect(writing(thread, 'me')).toEqual(['hana']); const theirs = OUT({ by: 'hana', at: NOW }); expect(crossed([theirs], 'me', NOW - 5)).toBe(theirs); expect(crossed([theirs], 'hana', NOW - 5)).toBeUndefined(); expect(crossed([theirs], 'me', NOW + 5)).toBeUndefined(); expect(crossed([{ ...theirs, state: 'failed' }], 'me', NOW - 5)).toBeUndefined() })
  it('a note tells whom it names, and sends nothing', () => { const box = boxOf({ thread: [THREAD()], person: [...bare({ name: 'T' }, { id: 'me', name: 'Ann' }).person!, { id: 'bob', name: 'Bob', role: '', team: '', email: '', access: 'member' }] }); note(box, THREAD(), 'Ask @[person:bob]'); expect(box.all('notice')).toMatchObject([{ to: 'bob', words: 'Ask @Bob', on: { of: 'thread', id: 't' } }]); expect(box.all('turn')[0]!.state).toBeUndefined() })
  it('goes round among those who are here', () => {
    const one = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: '', access: 'member', presence: 'here', ...part }), box = boxOf({ person: [one('me', { presence: 'away' }), one('bob'), one('cy'), one('gone', { left: 1 }), one('off'), one('bot', { agent: true }), one('gus', { access: 'guest' })], leave: [{ id: 'l', who: 'off', from: '2026-12-22', until: '2026-12-24', kind: 'holiday', state: 'yes', at: 1 }] })
    const took: string[] = []; for (let n = 0; n < 4; n += 1) { const who = nextFor(box)!; took.push(who); box.put('thread', THREAD({ id: `t${n}`, whose: who, made: NOW + n })) } expect(took.sort()).toEqual(['bob', 'bob', 'cy', 'cy']); expect(nextFor(box, ['gone', 'off'])).toBeUndefined()
  })
  it('shows what they owe and what we do for them', () => { const box = new Box(memorySource(), sample()); expect(owingOf(box, 'northline').map((one) => one.number)).toEqual(['INV-0054']); expect(linked(box, 'northline').length).toBeGreaterThan(0); expect(owingOf(box, undefined)).toEqual([]) })
  it('the drawn phone: it leaves, arrives, and stands still when the page closes', () => { const box = boxOf({ thread: [THREAD()] }), stop = carryMail(box), [turn] = answer(box, THREAD(), { words: 'Hi' }); vi.advanceTimersByTime(600); expect(box.one('turn', turn!.id)!.state).toBe('sent'); vi.advanceTimersByTime(1_000); expect(box.one('turn', turn!.id)!.state).toBe('delivered'); stop(); const [next] = answer(box, THREAD(), { words: 'More' }); vi.advanceTimersByTime(9_000); expect(box.one('turn', next!.id)!.state).toBe('sending') })
})

describe('agents answer too', () => {
  beforeEach(() => { vi.useFakeTimers({ now: NOW }) }); afterEach(() => { vi.useRealTimers() })
  const open = (may?: Person['may']) => { const box = new Box(memorySource(), { ...sample(), deed: [] }); if (may) box.patch('person', 'scout', { may }); return box }, reply = (box: Box, given: unknown) => act(box, 'scout', 'reply', given), many = (box: Box) => turnsOf(box.all('turn'), 'c-sofia').length
  it('waits for a yes, goes out as the agent, and cannot be called back', () => {
    const box = open(), had = many(box), told = reply(box, { to: 'Sofia Lind', words: 'Hi {Name}, it says 38 now.' }), deed = box.one('deed', told.deed)!; expect(deed.state).toBe('asks'); expect(many(box)).toBe(had)
    expect(agree(box, deed)).toBe('done'); expect(turnsOf(box.all('turn'), 'c-sofia').at(-1)).toMatchObject({ words: 'Hi Sofia, it says 38 now.', way: 'out', by: 'scout', state: 'sending' }); expect(box.one('thread', 'c-sofia')).toMatchObject({ state: 'waiting', whose: 'hana' }); expect(takeBack(box, box.one('deed', deed.id)!)).toBe('moved')
  })
  it('goes out as it was changed, in the name of whoever changed it', () => { const box = open(), told = reply(box, { to: 'thread/c-sofia', words: 'Draft' }); expect(agreeAs(box, box.one('deed', told.deed)!, 'Better words')).toBe('done'); expect(turnsOf(box.all('turn'), 'c-sofia').at(-1)).toMatchObject({ words: 'Better words', by: box.me, draft: 'scout' }); expect(box.one('deed', told.deed)!.state).not.toBe('asks') })
  it('a no sends nothing, and a yes that comes too late does not either', () => { const box = open(), had = many(box); refuse(box, box.one('deed', reply(box, { to: 'Sofia Lind', words: 'A' }).deed)!); expect(many(box)).toBe(had); const late = reply(box, { to: 'Sofia Lind', words: 'B' }); vi.setSystemTime(NOW + 25 * HOUR); expect(agree(box, box.one('deed', late.deed)!)).toBe('moved'); expect(many(box)).toBe(had) })
  it('with leave to do so it goes at once; without, not at all', () => { const box = open({ customers: 'alone' }), had = many(box); reply(box, { to: 'Sofia Lind', words: 'Done.' }); expect(many(box)).toBe(had + 1); const shut = open({ customers: 'never' }); expect(reply(shut, { to: 'Sofia Lind', words: 'x' }).wrong).toBe(true); expect(many(shut)).toBe(had) })
  it('after a day only a ready message, with every blank', () => { const box = open(); expect(reply(box, { to: 'Nils Berg', words: 'Hello' }).text).toContain('Ready messages'); expect(reply(box, { to: 'Nils Berg', ready: 'see_you_soon', blanks: ['Nils'] }).text).toContain('3 blanks'); const told = reply(box, { to: 'Nils Berg', ready: 'see_you_soon', blanks: ['Nils', 'Friday', '5'] }); expect(told.wrong).toBeFalsy(); expect(agree(box, box.one('deed', told.deed)!)).toBe('done') })
  it('hands over with a note when it is not sure, and never to another agent', () => { const box = open({ customers: 'alone', talk: 'alone' }); expect(reply(box, { to: 'Owen Price', note: 'He asks for a price.', give_to: 'Hana Sato' }).wrong).toBeFalsy(); expect(box.one('thread', 'c-owen')).toMatchObject({ whose: 'hana', state: 'open' }); expect(reply(box, { to: 'Owen Price', give_to: 'Quill' }).wrong).toBe(true); expect(reply(box, { to: 'Owen Price' }).wrong).toBe(true) })
  it('finds them', () => { const box = open(); expect(act(box, 'scout', 'look', {}).text).toContain('Sofia Lind'); expect(act(box, 'scout', 'find', { words: 'bookkeeper' }).text).toContain('c-sofia'); expect(act(box, 'scout', 'open', { what: 'thread/c-sofia' }).text).toContain('INV-0054') })
})

describe('automations', () => {
  beforeEach(() => { vi.useFakeTimers({ now: NOW }) }); afterEach(() => { vi.useRealTimers() })
  const rule = (when: Partial<Extract<When, { is: 'writes' }>>, then: Act[]): Rule => ({ id: 'r', on: true, when: { is: 'writes', words: '', ...when }, tests: [], then, by: 'me', at: NOW, since: NOW }), box = (one: Rule) => { const made = boxOf({ thread: [THREAD()], rule: [one] }); runRules(made); return made }, write = (on: Box, words: string) => { writeAs(on, on.one('thread', 't')!, { words }); vi.advanceTimersByTime(3_000) }
  it('answers those words once, and they still wait for one of us', () => { const on = box(rule({ words: 'price, giá' }, [{ id: 'a', do: 'write', words: 'Hello {Who}, a minute.' }])); write(on, 'hello'); expect(on.all('turn').filter((one) => one.way === 'out')).toHaveLength(0); write(on, 'What is the price?'); write(on, 'The price?'); expect(on.all('turn').filter((one) => one.way === 'out').map((one) => [one.words, one.via])).toEqual([['Hello Lan, a minute.', 'r']]); expect(heapOf(on.one('thread', 't')!)).toBe('open') })
  it('outside our hours, and the first time only', () => { const on = box(rule({ only: 'closed' }, [{ id: 'a', do: 'write', words: 'Tomorrow at nine.' }])); write(on, 'hi'); expect(on.all('turn')).toHaveLength(1); vi.setSystemTime(NOW + 12 * HOUR); write(on, 'hi?'); expect(on.all('turn')).toHaveLength(3); const first = box(rule({ only: 'first' }, [{ id: 'a', do: 'write', words: 'Welcome.' }])); write(first, 'one'); vi.setSystemTime(NOW + 20 * HOUR); write(first, 'two'); expect(first.all('turn').filter((one) => one.way === 'out')).toHaveLength(1) })
  it('gives it to somebody who is here, and leaves them their own', () => { const on = box(rule({}, [{ id: 'g', do: 'give', who: [] }])); on.patch('person', 'me', { presence: 'here' }); write(on, 'hi'); expect(on.one('thread', 't')!.whose).toBe('me') })
})

describe('the chat on our own website', () => {
  it('takes only what is a message', () => { const user = 'a'.repeat(64); expect(readWeb(user, { id: 'x'.repeat(12), words: ' Hi ', name: 'Owen', reach: 'owen@boats.test' }, 5)).toEqual({ id: `${user.slice(0, 16)}.${'x'.repeat(12)}`, at: 5, words: 'Hi', who: { user, name: 'Owen', handle: 'owen@boats.test' } }); for (const bad of [{}, { id: 'short', words: 'x' }, { id: 'x'.repeat(12), words: '  ' }, { id: '<script>12', words: 'x' }, { id: 'x'.repeat(12), words: 7 }]) expect(readWeb(user, bad as Record<string, unknown>)).toBeNull() })
  it('never shows a note, and slows whoever writes too much', () => { const box = boxOf({ thread: [THREAD({ wire: 'web' })], turn: [OUT({ state: 'sent' }), OUT({ id: 'n', way: 'note', words: 'secret' }), OUT({ id: 'f', state: 'failed' })] }); expect(shownTo(box, box.one('thread', 't')).map((one) => [one.id, one.by])).toEqual([['mine-1', 'Ann']]); const slow = slowed(2, 1000); expect([slow('a', 0), slow('a', 1), slow('a', 2), slow('b', 2), slow('a', 2000)]).toEqual([false, false, true, false, false]) })
  it('is one script that nothing in a name can end, and it runs', () => { const text = script({ name: '</script><b>', look: 'moss', lang: 'vi' }); expect(text).not.toContain('</script>'); expect(text).toContain('oklch(0.47 0.11 156)'); expect(() => new Function(text)).not.toThrow() })
  it('says which account they came for, and nothing else gets through there', () => { const user = 'a'.repeat(64), from = (to: unknown) => readWeb(user, { id: 'message-1', words: 'hi', to })?.link; expect([from('night-owl'), from('a b'), from(7), from('')]).toEqual(['night-owl', undefined, undefined, undefined]) })
  it('wears the same colours as the workspace, words readable on its own too', () => { const css = readFileSync(join(import.meta.dirname, '../src/frame/looks.css'), 'utf8'); for (const look of LOOKS) { const { l, c, h } = actOf(look).fill, line = css.split('\n').find((one) => one.includes(`[data-look='${look}']`)) ?? '', of = (name: string) => Number(new RegExp(`--look-${name}: ([\\d.]+)`).exec(line)?.[1]); expect([of('al'), of('ac'), of('ah')], look).toEqual([l, c, h]) } expect(script({ name: 'A', look: '#ffd400', lang: 'en' })).toContain(`--o:${inOklch(actOf('#ffd400').on)}`); expect(actOf('#ffd400').on.l).toBeLessThan(.3) })
})

describe('at the doors of a server', () => {
  const AT = 'http://team.test', folders: string[] = [], running: Served[] = []
  afterEach(async () => { vi.unstubAllGlobals(); for (const os of running.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
  const SAYING: Saying = { id: 's', name: 'soon', words: 'Hi {{1}}', by: 'ann', at: 1, ready: { lang: 'en', state: 'yes' } }
  const first = (): Held => { const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann Lee' }), one = (id: string, access: Person['access']): Person => ({ id, name: id, role: '', team: '', email: `${id}@t.test`, access }); return { ...held, person: [...held.person!, one('bob', 'member'), one('gus', 'guest')], saying: [SAYING] } }
  async function start(meta: (url: string, init?: RequestInit) => Response | Promise<Response> = () => Response.json({ messages: [{ id: 'wamid.out' }] })) {
    const folder = mkdtempSync(join(tmpdir(), 'os-inbox-')), asked: { url: string; body: unknown }[] = []; folders.push(folder)
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => { asked.push({ url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body }); return url.includes('?fields=display') ? Response.json({ display_phone_number: '+1 202 555 0111' }) : meta(url, init) })
    const os = await serve({ keep: sqliteKeep(folder), first }); running.push(os)
    const enter = async (who: string) => { const link = (await os.link(who)).split('/').at(-1), got = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT }, body: JSON.stringify({ link }) }), '10.0.0.1'), cookie = got.headers.get('set-cookie')!.split(';')[0]!; return (method: string, path: string, body?: unknown) => os.fetch(new Request(`${AT}/api${path}`, { method, headers: { cookie, origin: AT }, ...(body ? { body: JSON.stringify(body) } : {}) }), '10.0.0.1') }
    const ann = await enter('ann'), all = async (ask = ann) => ((await (await ask('GET', '/all')).json()) as { held: Held }).held
    const wa = (body: unknown, secret = KEYS.secret) => { const raw = JSON.stringify(body); return os.fetch(new Request(`${AT}/in/whatsapp`, { method: 'POST', headers: { 'x-hub-signature-256': `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}` }, body: raw }), '192.0.2.9') }
    return { os, ann, enter, all, wa, asked, join: () => ann('POST', '/wires/whatsapp', { number: KEYS.number, account: KEYS.account, key: KEYS.key, secret: KEYS.secret }) }
  }
  const put = (item: Turn) => ({ changes: [{ id: `c-${item.id}`, of: 'turn', item: item.id, was: null, now: item, by: 'x', at: 1 }] }), fresh = () => [{ ...text('w1', 'Is it open?'), timestamp: String(Math.floor(Date.now() / 1000)) }]
  // The background wire can take more than a second to finish on a busy runner.
  const backgroundWait = { timeout: 10_000 }

  it('is shut until it is connected, connects only for an owner, and never gives a key back', async () => {
    const { wa, join: connect, ann, enter } = await start(); expect((await wa(knock({}))).status).toBe(404); expect((await (await enter('bob'))('POST', '/wires/whatsapp', {})).status).toBe(403)
    const made = await (await connect()).json() as { on: boolean; line: string; check: string }; expect(made).toMatchObject({ on: true, line: '+1 202 555 0111' }); const listed = await (await ann('GET', '/wires')).text(); expect(listed).not.toContain(KEYS.secret); expect(listed).not.toContain(KEYS.key)
  })
  it('a wrong key is said at once', async () => { const { ann } = await start(); vi.stubGlobal('fetch', async () => Response.json({ error: { code: 190 } }, { status: 401 })); expect(await (await ann('POST', '/wires/whatsapp', { number: '12345', account: '12345', key: 'k', secret: 's' })).json()).toMatchObject({ on: false, why: '190' }); expect(await (await ann('POST', '/wires/whatsapp', { number: 'x' })).json()).toMatchObject({ on: false, why: 'short' }) })
  it('takes what is signed, sends what we answer once, and turns its ticks', async () => {
    const { wa, join: connect, ann, all, asked, enter } = await start(); await connect(); expect((await wa(knock({ contacts: [LAN], messages: fresh() }), 'wrong')).status).toBe(401); expect((await all()).thread).toEqual([])
    const note = knock({ contacts: [LAN], messages: fresh() }); expect((await wa(note)).status).toBe(200); await wa(note); const held = await all(), thread = held.thread![0]!; expect([held.thread!.length, held.turn!.length]).toEqual([1, 1])
    expect((await ann('POST', '/changes', put(OUT({ id: 'mine-7', thread: thread.id, by: 'ann', at: Date.now(), to: held.turn![0]!.id })))).status).toBe(200)
    await vi.waitFor(async () => expect((await all()).turn!.find((one) => one.id === 'mine-7')).toMatchObject({ state: 'sent', from: 'wamid.out' }), backgroundWait); const sent = asked.filter((one) => one.url.endsWith('/messages')); expect(sent).toHaveLength(1); expect(sent[0]!.body).toMatchObject({ to: '84912345678', biz_opaque_callback_data: 'mine-7', context: { message_id: 'w1' } })
    await wa(knock({ statuses: [{ id: 'wamid.out', status: 'read' }, { id: 'wamid.out', status: 'delivered' }] })); expect((await all()).turn!.find((one) => one.id === 'mine-7')!.state).toBe('read')
    expect((await all(await enter('gus'))).thread ?? []).toEqual([]); expect((await all(await enter('bob'))).thread).toHaveLength(1)
  })
  it('after a day it does not even try, and nobody can write in the name of a customer', async () => {
    const { wa, join: connect, ann, all, asked } = await start(); await connect(); await wa(knock({ contacts: [LAN], messages: [text('old', 'long ago')] })); const thread = (await all()).thread![0]!
    await ann('POST', '/changes', put(OUT({ id: 'late', thread: thread.id, by: 'ann' }))); await vi.waitFor(async () => expect((await all()).turn!.find((one) => one.id === 'late')).toMatchObject({ state: 'failed', error: '131047' }), backgroundWait); expect(asked.some((one) => one.url.endsWith('/messages'))).toBe(false)
    expect((await ann('POST', '/changes', put({ ...OUT({ id: 'fake', thread: thread.id, by: '' }), way: 'in', state: undefined }))).status).not.toBe(200)
  })
  it('a broken line says that nobody knows, and does not send again by itself', async () => {
    const { wa, join: connect, ann, all, asked } = await start(() => { throw new Error('cut') }); await connect(); await wa(knock({ contacts: [LAN], messages: fresh() })); const thread = (await all()).thread![0]!
    await ann('POST', '/changes', put(OUT({ id: 'maybe', thread: thread.id, by: 'ann' }))); await vi.waitFor(async () => expect((await all()).turn!.find((one) => one.id === 'maybe')).toMatchObject({ state: 'failed', error: 'unsure' }), backgroundWait); expect(asked.filter((one) => one.url.endsWith('/messages'))).toHaveLength(1)
  })
  it('fetches a picture after its message', async () => {
    const { wa, join: connect, all, ann } = await start((url) => (url.includes('/55?') ? Response.json({ url: 'https://lookaside.fbsbx.com/p', mime_type: 'image/png' }) : new Response(new Uint8Array([1, 2, 3])))); await connect(); await wa(knock({ contacts: [LAN], messages: [said('p', { type: 'image', image: { id: '55', mime_type: 'image/png' } })] }))
    await vi.waitFor(async () => expect((await all()).file![0]).toMatchObject({ size: 3, type: 'image/png' }), backgroundWait); expect((await ann('GET', `/files/${(await all()).file![0]!.id}`)).status).toBe(200)
  })
  it('a visitor of the website sees their own talk and nobody else’s', async () => {
    const { os, ann, all } = await start(), me = randomBytes(32).toString('base64url'), other = randomBytes(32).toString('base64url'), ask = (method: string, path: string, who: string, body?: unknown, from = '192.0.2.8') => os.fetch(new Request(`${AT}/in/${path}`, { method, headers: { 'x-visitor': who, origin: 'https://shop.test' }, ...(body ? { body: JSON.stringify(body) } : {}) }), from), hello = { id: 'abcdef123456', words: 'Do you mend boats?', name: 'Owen' }
    expect((await ask('POST', 'web', me, hello)).status).toBe(404); await ann('POST', '/wires/web', {}); expect((await ask('GET', 'web.js', '')).headers.get('content-type')).toContain('javascript'); expect((await ask('POST', 'web', 'guess', hello)).status).toBe(400)
    const got = await ask('POST', 'web', me, hello); expect(got.status).toBe(200); expect(got.headers.get('access-control-allow-origin')).toBe('*'); await ask('POST', 'web', me, hello); const held = await all(); expect(held.turn).toHaveLength(1); expect(JSON.stringify(held)).not.toContain(me)
    // Our clock is a little behind theirs: the answer still reaches them.
    await ann('POST', '/changes', put(OUT({ id: 'yes-1', thread: held.thread![0]!.id, by: 'ann', at: Date.now() - 60_000, words: 'We do.' }))); await vi.waitFor(async () => expect((await all()).turn!.find((one) => one.id === 'yes-1')!.state).toBe('sent'), backgroundWait)
    const seen = await (await ask('GET', `web?after=${Date.now()}&seen=1`, me)).json() as { turns: { words: string; by?: string }[] }; expect(seen.turns).toContainEqual(expect.objectContaining({ words: 'We do.', by: 'Ann' })); expect((await all()).turn!.find((one) => one.id === 'yes-1')!.state).toBe('read'); expect(((await (await ask('GET', 'web', other)).json()) as { turns: unknown[] }).turns).toEqual([])
    let slow = 0; for (let n = 0; n < 25; n += 1) if ((await ask('POST', 'web', me, { ...hello, id: `abcdef12345${n}` })).status === 429) slow += 1; expect(slow).toBeGreaterThan(0)
  })
  it('a guest sees no customers', () => { const box = boxOf({ person: [{ id: 'gus', name: 'Gus', role: '', team: '', email: '', access: 'guest' }], thread: [THREAD()] }); expect(sees(box, 'gus', 'thread', THREAD())).toBe(false) })
})
