// Coming in by name and password, and the second step: first everybody who should stay outside tries, then whoever belongs here.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { needsStep } from '../workspace/src/base/line.ts'
import type { House, StepBack } from '../workspace/src/base/model.ts'
import { addressOf, asText, codeAt, fromText, newSpare, spareOf, stepAt, stepOf } from '../workspace/src/server/code.ts'
import { openSeal } from '../workspace/src/server/seal.ts'
import { weak } from '../workspace/src/server/secret-word.ts'
import { FREE, FREE_ADDRESS, LONGEST, MOST_NAME, openTries, placeOf } from '../workspace/src/server/tries.ts'
import { WITH } from '../workspace/src/server/with.ts'
import { AT, Browser, KEY, WORD, came, folder, linkOf, named, open, shows, shutAll, stop, twoStep } from './workspace-ways-kit.ts'

beforeEach(() => { setLocale('en') })
afterEach(async () => { vi.useRealTimers(); await shutAll() })
const noKeep = () => { const all = new Map<string, string>(); return { secrets: { get: async (key: string) => all.get(key) ?? null, put: async (key: string, value: string) => { all.set(key, value) }, take: async () => null, list: async () => [] } } }

describe('the code of an authenticator app', () => {
  const key = new TextEncoder().encode('12345678901234567890') as Uint8Array<ArrayBuffer>
  it('is the one the standard says', async () => {
    // RFC 4226 appendix D, and RFC 6238 appendix B with eight digits.
    expect(await Promise.all([0, 1, 2, 3, 9].map((n) => codeAt(key, n)))).toEqual(['755224', '287082', '359152', '969429', '520489'])
    expect(await Promise.all([59, 1111111109, 20000000000].map((at) => codeAt(key, stepAt(at * 1000), 8)))).toEqual(['94287082', '07081804', '65353130'])
    expect(asText(key)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'); expect(fromText('gezd gnbv gy3t qojq gezd gnbv gy3t qojq')).toEqual(key)
  })
  it('is taken one step to either side and never two, and never again', async () => {
    const now = 1_800_000_000_000, step = stepAt(now)
    for (const [off, right] of [[-2, null], [-1, step - 1], [0, step], [1, step + 1], [2, null]] as const) expect(await stepOf(key, await codeAt(key, step + off), 0, now)).toBe(right)
    expect(await stepOf(key, await codeAt(key, step), step, now)).toBeNull(); expect(await stepOf(key, await codeAt(key, step - 1), step, now)).toBeNull()
    for (const odd of ['', '12345', '1234567', 'abcdef', '１２３４５６']) expect(await stepOf(key, odd, 0, now)).toBeNull()
  })
  it('names the business, whatever it is called', () => { expect(addressOf('Fish: & Chips', 'bob@team.test', 'ABC')).toBe('otpauth://totp/Fish%20%20%26%20Chips:bob%40team.test?secret=ABC&issuer=Fish%20%20%26%20Chips&algorithm=SHA1&digits=6&period=30') })
  it('has printed codes that are read without a doubt', () => { const many = Array.from({ length: 200 }, newSpare); expect(new Set(many).size).toBe(200); expect(many.every((one) => /^([a-hj-km-np-z2-9]{4}-){3}[a-hj-km-np-z2-9]{4}$/.test(one))).toBe(true); expect(spareOf(` ${many[0]!.toUpperCase().replaceAll('-', ' ')} `)).toBe(many[0]!.replaceAll('-', '')); expect(spareOf('0000-1111-llll-oooo')).toBeNull() })
})
describe('a seal', () => {
  it('opens for its own name with its own key and nowhere else', async () => {
    const seal = openSeal(KEY), kept = await seal.shut('step/bob', 'hush')
    expect(kept).not.toContain('hush'); expect(await seal.open('step/bob', kept)).toBe('hush')
    expect(await seal.open('step/ann', kept)).toBeNull(); expect(await openSeal(`${KEY}!`).open('step/bob', kept)).toBeNull(); expect(await seal.open('step/bob', kept.slice(0, -4) + 'AAA=')).toBeNull(); expect(await seal.open('step/bob', 'nothing')).toBeNull()
    expect(await seal.shut('step/bob', 'hush')).not.toBe(kept)
  })
  it('takes nothing in without a key, or with one somebody thought of', async () => { for (const own of [undefined, '', 'secret']) { expect(openSeal(own).ready).toBe(false); await expect(openSeal(own).shut('a', 'b')).rejects.toThrow() } })
})
describe('a password', () => {
  it('is long, not among the first, and not your own name', () => {
    expect([weak('short', []), weak('password123', []), weak('1234567890', []), weak('aaaaaaaaaaaa', []), weak('qwertyuiop', []), weak('MatKhau2026', []), weak('Marabel-2026', ['Marabel']), weak('hearthandloam1', ['Hearth and Loam']), weak('x'.repeat(201), [])]).toEqual(['short', 'easy', 'easy', 'easy', 'easy', 'easy', 'own', 'own', 'long'])
    expect(weak('three warm loaves', ['Bob'])).toBeNull(); expect(weak('mưa rơi trên mái', ['An'])).toBeNull()
  })
})
describe('counting tries', () => {
  it('waits longer each time, per name and address, and ends by itself', async () => {
    const tries = await openTries(noKeep(), 'x'); let now = 1e12
    for (let n = 0; n < FREE; n++) expect((await tries.take('bob', '192.0.2.1', undefined, now)).wait).toBe(0)
    expect((await tries.take('bob', '192.0.2.1', undefined, now)).wait).toBe(60_000)
    // Somebody else at that address, and Bob from his phone, go on.
    expect((await tries.take('ann', '192.0.2.1', undefined, now)).wait).toBe(0); expect((await tries.take('bob', '192.0.2.2', undefined, now)).wait).toBe(0)
    const waits: number[] = []
    for (let n = 0; n < 5; n++) { const { wait } = await tries.take('bob', '192.0.2.1', undefined, now); waits.push(wait); now += wait; expect((await tries.take('bob', '192.0.2.1', undefined, now)).wait).toBe(0) }
    expect(waits.map((one) => one / 60_000)).toEqual([1, 2, 4, 8, 15]); expect(Math.max(...waits)).toBe(LONGEST)
    expect((await tries.take('bob', '192.0.2.1', undefined, now + 3_600_001)).wait).toBe(0)
  })
  it('counts a hundred at once as a hundred', async () => { const tries = await openTries(noKeep(), 'x'); expect((await Promise.all(Array.from({ length: 100 }, () => tries.take('bob', '192.0.2.1')))).filter((one) => !one.wait)).toHaveLength(FREE) })
  it('stops one address that goes through everybody, and an IPv6 house as one', async () => {
    const tries = await openTries(noKeep(), 'x'); let through = 0
    for (let n = 0; n < 60; n++) if (!(await tries.take(`n${n}`, `2001:db8:1:2:${n.toString(16)}::1`)).wait) through++
    expect(through).toBe(FREE_ADDRESS); expect([placeOf('2001:db8::1'), placeOf('::ffff:198.51.100.1'), placeOf('[2001:0db8:0:0:1::]'), placeOf('')]).toEqual(['2001:db8:0:0::/64', '198.51.100.1', '2001:db8:0:0::/64', 'unknown'])
  })
  it('slows a name many addresses guess at, and leaves the device alone that was in before', async () => {
    const tries = await openTries(noKeep(), 'x'), now = 1e12
    for (let n = 0; n < MOST_NAME; n++) expect((await tries.take('bob', `9.9.${n}.1`, undefined, now)).wait).toBe(0)
    expect((await tries.take('bob', '198.51.100.200', undefined, now)).wait).toBe(30_000); expect((await tries.take('bob', '198.51.100.200', 'his-laptop', now)).wait).toBe(0); expect((await tries.take('bob', '198.51.100.200', undefined, now + 30_000)).wait).toBe(0)
    // It counts for itself, and is no way around.
    for (let n = 1; n < FREE; n++) await tries.take('bob', '198.51.100.200', 'his-laptop', now)
    expect((await tries.take('bob', '192.0.2.7', 'his-laptop', now)).wait).toBe(60_000)
  })
  it('gives a right one back, so an office is never slowed by its own', async () => { const tries = await openTries(noKeep(), 'x'); for (let n = 0; n < 200; n++) { const one = await tries.take(`p${n % 40}`, '192.0.2.1'); expect(one.wait).toBe(0); one.right() } })
  it('is still counted after the server was started again, and names nobody in what is kept', async () => { const keep = noKeep(), tries = await openTries(keep, 'x'); for (let n = 0; n < FREE; n++) await tries.take('bob', '192.0.2.1'); await new Promise((done) => { setTimeout(done, 5) }); expect(await keep.secrets.get('limits/x')).not.toMatch(/bob|1\.1\.1/); expect((await (await openTries(keep, 'x')).take('bob', '192.0.2.1')).wait).toBeGreaterThan(0) })
})
describe('the door with a name and a password', () => {
  it('says one and the same no to a name nobody has, a wrong password, an agent, and somebody who left', async () => {
    const os = await open(); await named(os, 'bob'); await named(os, 'cy'); const cy = os.box.one('person', 'cy')!
    await os.write('ann', [{ id: 'left', of: 'person', item: 'cy', was: cy, now: { ...cy, left: Date.now() }, by: 'ann', at: 1 }])
    const says = await Promise.all([['bob', 'three cold loaves'], ['nobody', WORD], ['scout', WORD], ['cy', WORD], ['bob', ''], ['', '']].map(([name, word], n) => new Browser(os, `10.1.0.${n}`).enter(name!, word!)))
    expect(new Set(says.map((one) => `${one.status} ${one.why}`))).toEqual(new Set(['403 That name and password do not fit.']))
  })
  it('lets the right one in, in any letters, and the browser is then theirs', async () => {
    const os = await open(); await named(os, 'bob'); const home = new Browser(os, '10.0.0.7')
    expect((await home.say('GET', '/api/hello')) as object).toMatchObject({ who: null, words: true }); expect(await home.enter('  BOB ', WORD)).toMatchObject({ status: 200, who: 'bob' }); expect(await home.who()).toBe('bob')
  })
  it('gives nothing but five tries to a guesser, however many are sent at once', async () => {
    const os = await open(); await named(os, 'bob'); const all = await Promise.all(Array.from({ length: 12 }, (_, n) => new Browser(os, '192.0.2.6').enter('bob', `guess number ${n}`)))
    expect(all.filter((one) => one.status === 403)).toHaveLength(FREE); expect(all.filter((one) => one.status === 429)).toHaveLength(12 - FREE)
    // Right or not, nobody at that address is heard now; at home it is as ever.
    const late = await new Browser(os, '192.0.2.6').enter('bob', WORD); expect(late.status).toBe(429); expect(late.wait).toBeGreaterThan(50); expect((await new Browser(os, '10.0.0.8').enter('bob', WORD)).status).toBe(200)
  })
  it('does not let strangers stand in the way of a browser that was in before', async () => {
    const os = await open(), laptop = await named(os, 'bob', WORD, '10.0.0.3'); await laptop.ask('POST', '/api/door/leave')
    for (let n = 0; n < MOST_NAME; n++) await new Browser(os, `8.8.${n}.8`).enter('bob', 'not this one')
    expect((await new Browser(os, '10.0.0.4').enter('bob', WORD)).status).toBe(429); expect((await laptop.enter('bob', WORD)).status).toBe(200)
  })
  it('is no way in from another site', async () => { const os = await open(); await named(os, 'bob'); expect((await new Browser(os).ask('POST', '/api/door/word', { name: 'bob', word: WORD }, { origin: 'http://evil.test' })).status).toBe(403) })
  it('keeps no password, no name of a device and no key that can be read', async () => {
    const os = await open(), { key, codes } = await twoStep(os, 'bob'); const all = (await os.keep.secrets.list('')).map((one) => one.join(' ')).join('\n')
    for (const one of [WORD, key, ...codes, codes[0]!.replaceAll('-', '')]) expect(all).not.toContain(one)
    const file = join(os.data, 'business.db'); await stop(os); expect(readFileSync(file).includes(WORD)).toBe(false); expect(readFileSync(file).includes(key)).toBe(false)
  })
})
describe('your own password', () => {
  it('asks the old one, and whoever knew that is out', async () => {
    const os = await open(), one = await named(os, 'bob'), other = new Browser(os, '10.0.0.9'); await other.enter('bob', WORD)
    // Later than half an hour after the link, the link is no proof any more.
    const kept = (await os.keep.secrets.list('session/')).filter(([, text]) => text.includes('"back"')); for (const [key, text] of kept) await os.keep.secrets.put(key, JSON.stringify({ ...JSON.parse(text), back: 1 }))
    expect(await one.say('POST', '/api/way/word', { name: 'bob', word: 'four cold loaves', was: 'wrong' })).toMatchObject({ status: 403 }); expect(await one.say('POST', '/api/way/word', { name: 'bob', word: 'four cold loaves' })).toMatchObject({ status: 403 })
    expect(await one.say('POST', '/api/way/word', { name: 'bob', word: 'four cold loaves', was: WORD })).toMatchObject({ status: 200, name: 'bob' })
    expect(await one.who()).toBe('bob'); expect(await other.who()).toBeNull(); expect((await other.enter('bob', WORD)).status).toBe(403)
  })
  it('is not asked for after a link that was made because they had no other way', async () => { const os = await open(); await named(os, 'bob'); const back = await came(os, 'bob', '10.0.0.5'); expect((await back.say<{ fresh?: boolean }>('GET', '/api/way')).fresh).toBe(true); expect((await back.say('POST', '/api/way/word', { name: 'bob', word: 'a quite new one' })).status).toBe(200) })
  it('is asked for after a link they made themselves', async () => { const os = await open(), one = await named(os, 'bob'), { link } = await one.say<{ link: string }>('POST', '/api/invite', { person: 'bob' }), next = new Browser(os, '10.0.0.6'); await next.say('POST', '/api/door', { link: link.split('/').at(-1) }); expect(await next.who()).toBe('bob'); expect((await next.say('POST', '/api/way/word', { name: 'bob', word: 'a quite new one' })).status).toBe(403) })
  it('takes a name once', async () => { const os = await open(); await named(os, 'bob'); const cy = await came(os, 'cy', '10.0.0.2'); expect(await cy.say('POST', '/api/way/word', { name: 'Bob', word: WORD })).toMatchObject({ status: 409 }); expect((await cy.say('POST', '/api/way/word', { name: 'Cy', word: 'short' })).status).toBe(422) })
  it('is nothing for whoever is not signed in', async () => { const os = await open(); for (const [method, path] of [['GET', ''], ['POST', '/word'], ['POST', '/step'], ['POST', '/step/off']] as const) expect((await new Browser(os).ask(method, `/api/way${path}`, method === 'POST' ? {} : undefined)).status).toBe(401) })
})
describe('the second step', () => {
  it('is wanted after a right password, and only then is it told that it is', async () => {
    const os = await open(), { key } = await twoStep(os, 'bob'), next = new Browser(os, '10.0.0.7')
    expect(await next.enter('bob', 'three cold loaves')).toMatchObject({ status: 403 }); expect(await next.enter('bob', WORD)).toEqual({ status: 200, wait: 0, code: true }); expect(await next.who()).toBeNull()
    expect((await next.enter('bob', WORD, '000000')).status).toBe(403); expect((await next.enter('bob', 'three cold loaves', await shows(key))).status).toBe(403); expect(await next.enter('bob', WORD, await shows(key))).toMatchObject({ who: 'bob' })
  })
  it('takes a code once, also when it is sent ten times at the same moment', async () => {
    const os = await open(), { key } = await twoStep(os, 'bob'), code = await shows(key), all = await Promise.all(Array.from({ length: 5 }, (_, n) => new Browser(os, `10.0.1.${n}`).enter('bob', WORD, code)))
    expect(all.filter((one) => one.status === 200)).toHaveLength(1); expect((await new Browser(os, '10.0.2.1').enter('bob', WORD, code)).status).toBe(403)
  })
  it('stops after ten wrong codes from anywhere, and a printed one opens it again', async () => {
    const os = await open(), { key, codes } = await twoStep(os, 'bob')
    for (let n = 0; n < 10; n++) expect((await new Browser(os, `5.5.${n}.5`).enter('bob', WORD, '000000')).status).toBe(403)
    const stopped = await new Browser(os, '198.51.100.50').enter('bob', WORD, await shows(key)); expect(stopped.status).toBe(429); expect(stopped.why).toContain('printed')
    expect(os.box.all('notice').some((one) => one.to === 'bob' && one.words.includes('guesses'))).toBe(true)
    expect((await new Browser(os, '198.51.100.51').enter('bob', WORD, codes[0])).status).toBe(200); expect((await new Browser(os, '198.51.100.52').enter('bob', WORD, codes[0])).status).toBe(403); expect((await new Browser(os, '198.51.100.53').enter('bob', WORD, await shows(key))).status).toBe(200)
  })
  it('stands behind a link they made themselves, and behind one another owner made for an owner', async () => {
    const os = await open(), { one, key } = await twoStep(os, 'olga'), ann = await came(os, 'ann')
    for (const by of [one, ann]) { const { link } = await by.say<{ link: string }>('POST', '/api/invite', { person: 'olga' }), token = link.split('/').at(-1), next = new Browser(os, by === one ? '10.0.3.1' : '10.0.3.2'); expect(await next.say('POST', '/api/door', { link: token })).toMatchObject({ code: true }); expect((await next.say('POST', '/api/door', { link: token, code: '000000' })).status).toBe(403); expect(await next.who()).toBeNull(); if (by === one) { expect((await next.say('POST', '/api/door', { link: token, code: await shows(key) })).status).toBe(200); expect(await next.who()).toBe('olga') } }
  })
  it('is off after the way back: a link an owner made for somebody who is none, or the server itself', async () => {
    const os = await open(); await twoStep(os, 'bob'); const ann = await came(os, 'ann'), { link } = await ann.say<{ link: string }>('POST', '/api/invite', { person: 'bob' }), next = new Browser(os, '10.0.4.1')
    expect(await next.say('POST', '/api/door', { link: link.split('/').at(-1) })).toMatchObject({ who: 'bob' }); expect((await next.say<{ step?: object }>('GET', '/api/way')).step).toBeUndefined(); expect(os.box.all('notice').some((one) => one.to === 'bob' && one.words.includes('second step is off'))).toBe(true)
  })
  it('is turned on with the password and a code, and off with a code', async () => {
    const os = await open(), one = await named(os, 'bob'); expect((await one.say('POST', '/api/way/step', { was: 'wrong' })).status).toBe(403); expect((await one.say('POST', '/api/way/step/on', { code: '123456' })).status).toBe(409)
    const { key } = await one.say<{ key: string }>('POST', '/api/way/step', { was: WORD }); expect((await one.say('POST', '/api/way/step/on', { code: '000000' })).status).toBe(403)
    // Begun is not on.
    expect((await new Browser(os, '10.0.5.1').enter('bob', WORD)).status).toBe(200)
    expect((await one.say<{ codes: string[] }>('POST', '/api/way/step/on', { code: await shows(key, -1) })).codes).toHaveLength(10); expect((await one.say<{ step: { left: number } }>('GET', '/api/way')).step.left).toBe(10)
    expect((await one.say('POST', '/api/way/step', { was: WORD })).status).toBe(409); expect((await one.say('POST', '/api/way/step/off', { code: '000000' })).status).toBe(403); expect((await one.say('POST', '/api/way/step/off', { code: await shows(key) })).status).toBe(200); expect((await new Browser(os, '10.0.5.2').enter('bob', WORD)).status).toBe(200)
  })
  it('is not offered by a server that has no key to seal with, and does not open with another key', async () => {
    const data = folder(), bare = await open(data, { seal: undefined }), one = await named(bare, 'bob'); expect((await one.say<{ can: boolean }>('GET', '/api/way')).can).toBe(false); expect((await one.say('POST', '/api/way/step', { was: WORD })).status).toBe(503); await stop(bare)
    const os = await open(data), { key, codes } = await twoStep(os, 'bob'); await stop(os)
    const moved = await open(data, { seal: 'another key altogether, as long as one' }); expect((await new Browser(moved, '10.0.6.1').enter('bob', WORD, await shows(key))).status).toBe(403); expect((await new Browser(moved, '10.0.6.2').enter('bob', WORD, codes[3])).status).toBe(200)
  })
  it('leaves with whoever leaves', async () => { const os = await open(); await twoStep(os, 'bob'); const bob = os.box.one('person', 'bob')!; await os.write('ann', [{ id: 'gone', of: 'person', item: 'bob', was: bob, now: { ...bob, left: 5 }, by: 'ann', at: 1 }]); expect((await os.keep.secrets.list('')).filter(([key]) => key.includes('bob'))).toEqual([]); expect(await linkOf(os, 'cy')).toBeTruthy() })
})

describe('second step policy and lost-phone recovery', () => {
  it('evaluates needsStep for off, everybody, access levels and custom roles, never agents or left staff', () => {
    const owner = { access: 'owner' as const }, member = { access: 'member' as const, roles: ['r-fin'] }, plain = { access: 'member' as const }, agent = { access: 'member' as const, agent: true, roles: ['r-fin'] }, left = { access: 'member' as const, left: 1 }
    expect(needsStep({}, owner)).toBe(false)
    expect([needsStep({ twoStep: 'all' }, owner), needsStep({ twoStep: 'all' }, member), needsStep({ twoStep: 'all' }, agent), needsStep({ twoStep: 'all' }, left)]).toEqual([true, true, false, false])
    expect([needsStep({ twoStep: { roles: ['r-fin'] } }, owner), needsStep({ twoStep: { roles: ['r-fin'] } }, member), needsStep({ twoStep: { roles: ['r-fin'] } }, plain), needsStep({ twoStep: { roles: ['r-fin'] } }, agent)]).toEqual([false, true, false, false])
    expect([needsStep({ twoStep: { roles: ['owner'] } }, owner), needsStep({ twoStep: { roles: ['owner'] } }, member)]).toEqual([true, false])
  })
  it('opens nothing but the page that turns it on, to whoever only has the password', async () => {
    const os = await open(folder(), WITH), early = await came(os, 'ann', '10.0.7.1'), bob = await named(os, 'bob', WORD, '10.0.7.2'), cy = await named(os, 'cy', WORD, '10.0.7.3')
    const house = () => os.box.one('house', 'house')!, bobWas = os.box.one('person', 'bob')!, asks = (id: string, twoStep: House['twoStep'], at: number) => ({ id, of: 'house' as const, item: 'house', was: house(), now: { ...house(), twoStep } satisfies House, by: 'ann', at })
    await os.write('ann', [
      { id: 'r0', of: 'role', item: 'r-fin', was: null, now: { id: 'r-fin', name: 'Finance', icon: 'Shield', order: 0, opens: ['docs'], parts: { docs: { sees: 'all', add: true, change: true } }, tables: {}, by: 'ann', at: 1 }, by: 'ann', at: 1 },
      { id: 'r1', of: 'person', item: 'bob', was: bobWas, now: { ...bobWas, roles: ['r-fin'] }, by: 'ann', at: 1 },
    ])
    // Whoever asks others for it has it themselves: else the first thing it did was shut them out.
    expect((await early.say('POST', '/api/changes', { changes: [asks('p0', { roles: ['r-fin'] }, 2)] })).status).toBe(403)
    const { one: ann } = await twoStep(os, 'ann', '10.0.7.4')
    expect((await ann.say('POST', '/api/changes', { changes: [asks('p1', { roles: ['r-fin'] }, 2)] })).status).toBe(200)
    // New rights end what was open; the password still lets bob in, and no further than the page that turns the second step on.
    expect((await bob.enter('bob', WORD)).status).toBe(200)
    expect(await bob.say('GET', '/api/hello')).toMatchObject({ who: null, step: true })
    const doc = (id: string, by: string) => [{ id, of: 'doc', item: id, was: null, now: { id, title: 'Note', icon: 'FileText', parent: null, order: 0, body: [], by, at: 5, made: 5 }, by, at: 5 }]
    for (const [how, at, body] of [['GET', '/api/all'], ['GET', '/api/follow'], ['GET', '/api/since?at=0'], ['GET', '/api/sessions'], ['GET', '/api/keys'], ['GET', '/api/out/all.json'], ['POST', '/api/changes', { changes: doc('d-bob', 'bob') }], ['POST', '/api/ask', { question: 'What do we owe?' }]] as const) expect(await bob.say(how, at, body), `${how} ${at}`).toMatchObject({ status: 403, step: true })
    expect((await bob.say<{ required?: boolean }>('GET', '/api/way')).required).toBe(true)
    // Somebody it is not asked of works on.
    expect((await cy.say<{ required?: boolean }>('GET', '/api/way')).required).toBeUndefined()
    expect((await cy.say('POST', '/api/changes', { changes: doc('d-cy', 'cy') })).status).toBe(200); expect((await cy.say('GET', '/api/all')).status).toBe(200)
    // Asked of everybody, it holds for a page that was open already; an agent works by its key, and a key is made for no person.
    expect((await ann.say('POST', '/api/keys', { agent: 'bob', name: 'bad' })).status).toBe(400)
    const made = await ann.say<{ key: string }>('POST', '/api/keys', { agent: 'scout', name: 'bot' })
    await os.write('ann', [asks('p2', 'all', 3)])
    expect((await cy.say('GET', '/api/all')).status).toBe(403); expect((await cy.say('POST', '/api/changes', { changes: doc('d-cy-2', 'cy') })).status).toBe(403)
    expect((await os.fetch(new Request(`${AT}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${made.key}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) }))).status).toBe(200)
    expect((await os.fetch(new Request(`${AT}/api/changes`, { method: 'POST', headers: { origin: AT, authorization: `Bearer ${made.key}` }, body: JSON.stringify({ changes: doc('d-key', 'bob') }) }))).status).toBe(401)
    expect((await ann.say('GET', '/api/all')).status).toBe(200)
    // Once it is on, everything opens again there, and what was open elsewhere with the password alone is out.
    const elsewhere = new Browser(os, '10.0.7.9'); expect((await elsewhere.enter('bob', WORD)).status).toBe(200)
    const { key } = await bob.say<{ key: string }>('POST', '/api/way/step', { was: WORD })
    const { codes } = await bob.say<{ codes: string[] }>('POST', '/api/way/step/on', { code: await shows(key, -1) })
    expect(await elsewhere.who()).toBeNull(); expect((await elsewhere.say('POST', '/api/changes', { changes: doc('d-old', 'bob') })).status).toBe(401)
    expect((await bob.say('POST', '/api/changes', { changes: doc('d-bob2', 'bob') })).status).toBe(200); expect((await bob.say('GET', '/api/all')).status).toBe(200)
    expect((await bob.say('POST', '/api/way/step/off', { code: await shows(key) })).status).toBe(403)
    // A printed code works once, also when several browsers say it at the same moment.
    const races = await Promise.all(Array.from({ length: 4 }, (_, n) => new Browser(os, `10.0.9.${n}`).enter('bob', WORD, codes[0])))
    expect(races.filter((one) => one.status === 200)).toHaveLength(1)
    expect((await bob.say<{ step: { left: number } }>('GET', '/api/way')).step.left).toBe(9)
  })
  it('lets an owner recover a member who lost their phone, writes it down, blocks owner-on-owner reset, and keeps mandatory policy after reset', async () => {
    const data = folder(), os = await open(data), { one: bobSession, key } = await twoStep(os, 'bob')
    await twoStep(os, 'olga')
    const ann = await came(os, 'ann', '10.0.8.1'), cy = await came(os, 'cy', '10.0.8.2')
    const house = os.box.one('house', 'house')!
    await os.write('ann', [{ id: 'pol', of: 'house', item: 'house', was: house, now: { ...house, twoStep: { roles: ['member'] } } satisfies House, by: 'ann', at: 2 }])
    // Non-owner and owner-on-owner are refused.
    expect((await cy.say('POST', '/api/way/let-in', { person: 'bob' })).status).toBe(403)
    expect((await ann.say('POST', '/api/way/let-in', { person: 'olga' })).status).toBe(403)
    // Owner lets bob back in; old sessions are signed out immediately.
    const res = await ann.say<{ link: string; until: number; back: StepBack }>('POST', '/api/way/let-in', { person: 'bob' })
    expect(res.status).toBe(200); expect(res.back).toMatchObject({ who: 'bob', by: 'ann' })
    expect(await bobSession.who()).toBeNull()
    expect(os.box.all('notice').some((one) => one.to === 'bob' && one.words.includes('turned off your second step'))).toBe(true)
    // Bob signs in with the link once (single-use: second use is 410), old TOTP is off, and under mandatory policy he still cannot write until re-enrolled.
    const token = res.link.split('/').at(-1), next = new Browser(os, '10.0.8.3')
    expect(await next.say('POST', '/api/door', { link: token })).toMatchObject({ who: 'bob' })
    expect((await new Browser(os, '10.0.8.9').say('POST', '/api/door', { link: token })).status).toBe(410)
    const bobWay = await next.say<{ step?: object; required?: boolean; backs?: StepBack[] }>('GET', '/api/way')
    expect(bobWay.step).toBeUndefined(); expect(bobWay.required).toBe(true); expect(bobWay.backs?.some((one) => one.who === 'bob' && one.by === 'ann')).toBe(true)
    expect((await next.say('POST', '/api/changes', { changes: [{ id: 'd-after-reset', of: 'doc', item: 'd-after-reset', was: null, now: { id: 'd-after-reset', title: 'No', icon: 'FileText', parent: null, order: 0, body: [], by: 'bob', at: 9, made: 9 }, by: 'bob', at: 9 }] })).status).toBe(403)
    expect((await cy.say<{ backs?: StepBack[] }>('GET', '/api/way')).backs).toBeUndefined()
    // Recovery record survives server restart and is visible to owner.
    await stop(os)
    const os2 = await open(data), ann2 = await came(os2, 'ann', '10.0.8.4')
    expect((await ann2.say<{ backs?: StepBack[] }>('GET', '/api/way')).backs?.some((one) => one.who === 'bob' && one.by === 'ann')).toBe(true)
    expect(key).toBeTruthy()
  })
})
