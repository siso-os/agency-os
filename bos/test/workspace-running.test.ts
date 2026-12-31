// An app that runs already, whole, behind the workspace: a real server on each side and what a browser would send, so that what is said here of
// cookies, files, lines that stay open and whose page it is holds where it counts. The other side is `running/app.mjs`.
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request as ask } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { appBehind, fromIts } from '../workspace/src/server/front.ts'
import { through } from '../workspace/src/server/own.ts'
import dev from '../workspace/src/server/dev.mjs'
import { carry, cookieFrom, cookiesFor, policyFrom, running, withScript } from '../workspace/src/server/running.ts'
import { boats } from './running/app.mjs'
import { KEY, doorOf, house, type House, type Said } from './running/house.ts'

const AT = 'http://team.test'
const jarred = (said: Said) => [said.headers['set-cookie'] ?? []].flat()

let app: ReturnType<typeof boats>, one: House, two: House
beforeAll(async () => {
  app = boats({ key: KEY }); const at = await app.open()
  one = await house({ shop: doorOf(running({ at, key: KEY, open: ['/invoice'] })) }); two = await house({ shop: doorOf(running({ at })) })
})
afterAll(async () => { await one.shut(); await two.shut(); await app.close() })
const last = () => app.asked.at(-1)!

describe('whose a request is', () => {
  it('goes by the page that asks: ours never say who they are', () => {
    const asks = (path: string, headers: Record<string, string>) => fromIts({ url: AT + path, headers: new Headers(headers) })
    expect(asks('/api/all', {})).toBe(false); expect(asks('/api/all', { referer: `${AT}/boats` })).toBe(true); expect(asks('/api/all', { referer: 'https://elsewhere.test/boats' })).toBe(false)
    expect(asks('/', { referer: `${AT}/`, 'sec-fetch-dest': 'iframe' })).toBe(true); expect(asks('/', { referer: `${AT}/boats`, 'sec-fetch-dest': 'document' })).toBe(false); expect(asks('/app/frame.js', { referer: `${AT}/boats` })).toBe(false)
    // What we give to anybody outside does say where it comes from, and a house behind a proxy may be called otherwise inside.
    expect(asks('/s/buy', { referer: `${AT}/s/tea` })).toBe(false); expect(asks('/api/all', { referer: 'https://team.example/boats', 'sec-fetch-site': 'same-origin' })).toBe(true)
  })
  it('beside `npm run dev`: what a style of ours draws with is ours, and a picture we do not have is theirs', async () => {
    type Step = (request: object, response: object, next: () => void) => void
    const root = mkdtempSync(join(tmpdir(), 'drawn-')), steps: Step[] = [], its = ({ url }: { url: string }, missing?: boolean) => `${missing ? '/missing' : '/asked'}${url}`
    const start = { openServer: async () => ({ os: { close() {} }, its, node: async () => {} }), welcome() {} }, on = (what: string, then: () => void) => { if (what === 'listening') then() }
    dev().configureServer({ config: { root, publicDir: join(root, 'public') }, ssrLoadModule: async () => start, httpServer: { once: on, on() {} }, middlewares: { use: (step: Step) => steps.push(step) } } as never)
    const goesTo = (url: string, referer?: string) => { const request = { url, headers: { referer } }; steps[0]!(request, { setHeader() {} }, () => {}); return request.url }
    await expect.poll(() => goesTo('/boats', `${AT}/`)).toBe('/asked/boats')
    mkdirSync(join(root, 'public')); for (const file of ['plain.woff2', 'main.tsx', 'public/sea.webp']) writeFileSync(join(root, file), '')
    for (const ours of ['/plain.woff2?v=1', `/@fs${root}/plain.woff2`, '/sea.webp']) { expect(goesTo(ours, `${AT}/`)).toBe(ours); expect(goesTo(ours, `${AT}/boats`)).toBe(`/asked${ours}`) }
    expect(goesTo('/logo.png')).toBe('/missing/logo.png'); expect(goesTo('/logo.png', `${AT}/`)).toBe('/missing/logo.png'); expect(goesTo('/main.tsx', `${AT}/`)).toBe('/asked/main.tsx')
    rmSync(root, { recursive: true })
  })
  it('is one app and no more, and says so before anybody opens the page', () => { const each = doorOf(running({ at: 'http://127.0.0.1:1' })); expect(() => appBehind({ shop: each, desk: each })).toThrow('own/shop and own/desk'); expect(appBehind({ shop: each, debts: { open: () => new Response() } })).toBe('shop') })
  it('is ours at the same address when nobody of theirs asks', async () => {
    expect((await one.get('/')).body).toBe('our page'); expect((await one.page('/')).body).toContain('<b>Boats</b>')
    expect(JSON.parse((await one.get('/api/all')).body)).toHaveProperty('held'); expect(JSON.parse((await one.get('/api/all', { referer: `${one.at}/boats` })).body)).toMatchObject({ who: 'Ann' })
    // With no word of who asks, what we have nothing at is theirs.
    expect((await one.get('/assets/app.js')).body).toContain('pushState'); expect((await one.get('/api/list.csv')).body).toContain('Heron'); expect((await one.get('/api/up', {}, { method: 'POST', body: 'abc' })).body).toContain('"size":3')
  })
})

describe('a whole app that runs already', () => {
  it('is never opened as somebody else: it would keep them signed in there', async () => {
    const team = await house({ shop: doorOf(running({ at: `http://${last().headers.host}`, key: KEY })) }), json = { 'content-type': 'application/json' }
    team.os.box.put('person', { id: 'cy', name: 'Cy', role: '', team: '', email: '', access: 'member', presence: 'here' }); await team.os.box.settled()
    expect((await team.page('/boats')).body).toContain('Boats'); expect((await team.get('/api/looks', json, { method: 'POST', body: JSON.stringify({ person: 'cy' }) })).status).toBe(200)
    const before = app.asked.length, said = await team.page('/boats'); expect(said.status).toBe(403); expect(app.asked.length).toBe(before)
    expect((await team.get('/api/looks', {}, { method: 'DELETE' })).status).toBe(200); expect((await team.page('/boats')).body).toContain('Boats'); await team.shut()
  })
  it('is told who asks, never how they came in, and thinks it is where it is', async () => {
    await one.get('/api/up', { referer: `${one.at}/boats/1`, authorization: 'mine' }, { method: 'POST', body: 'abc' })
    const { headers, who } = last(); expect(who).toBe('Ann'); expect(headers.authorization).toBeUndefined(); expect(String(headers.cookie ?? '')).not.toContain('bos'); expect(headers.origin).toBe(`http://${headers.host}`); expect(headers.referer).toBe(`http://${headers.host}/boats/1`)
  })
  it('has its page as it is, with our one line first in its head, in our frame and in nobody else’s', async () => {
    const { status, headers, body } = await one.page('/boats?a=1'), policy = String(headers['content-security-policy'])
    expect(status).toBe(200); expect(body).toMatch(/<head><script src="\/app\/frame\.js"><\/script><meta charset/); expect(headers['x-frame-options']).toBe('SAMEORIGIN'); expect(policy).toContain("frame-ancestors 'self'"); expect(policy).not.toContain("'none'"); expect(headers['referrer-policy']).toBe('same-origin'); expect(headers['cross-origin-opener-policy']).toBeUndefined()
    expect((await one.page('/')).headers['cache-control']).toBe('no-store'); expect((await one.get('/')).headers['cross-origin-opener-policy']).toBe('same-origin-allow-popups'); expect((await one.get('/app/frame.js')).body).toContain("'/#/shop'")
    // Asked for by a script it is what it is: a piece of a page.
    expect((await one.get('/boats', { referer: `${one.at}/`, 'sec-fetch-dest': 'empty' })).body).not.toContain('frame.js')
  })
  it('goes on with its own sign-in where there is no key, and one person’s is never the next one’s', async () => {
    expect((await two.page('/boats')).headers.location).toBe('/login')
    const came = await two.get('/login', { referer: `${two.at}/login`, 'sec-fetch-dest': 'iframe', 'content-type': 'application/x-www-form-urlencoded' }, { method: 'POST', body: 'name=Bo' }), [seat, shade] = jarred(came)
    expect([came.status, came.headers.location]).toEqual([303, '/boats']); expect(seat).toMatch(/^own\.[\w-]+\.sid=[\w-]+; Path=\/; HttpOnly; SameSite=Lax$/); expect(shade).toBe('shade=green; Path=/')
    const both = `${two.cookie}; ${seat!.split(';')[0]}; shade=green`, inside = await two.get('/api/all', { referer: `${two.at}/boats`, cookie: both })
    expect(JSON.parse(inside.body)).toEqual({ who: 'Bo', cookie: expect.stringMatching(/^sid=[\w-]+; shade=green$/) })
    expect((await two.get('/api/all', { referer: `${two.at}/boats`, cookie: both.replace(/own\.[\w-]+\./, 'own.somebody.') })).status).toBe(401)
  })
  it('takes files of any size and gives them back whole', async () => {
    const small = new Uint8Array(200_000).fill(7), large = new Uint8Array(30 * 1024 * 1024).fill(9), send = async (body: Uint8Array) => JSON.parse((await one.get('/api/up', { referer: `${one.at}/boats/1`, 'content-length': String(body.length) }, { method: 'POST', body })).body).size
    expect(await send(small)).toBe(200_000); expect(await send(large)).toBe(31_457_280)
    const list = await one.get('/api/list.csv', { referer: `${one.at}/boats/1`, 'sec-fetch-dest': 'iframe' }); expect([list.body, list.headers['content-disposition']]).toEqual(['id,name\n1,Heron\n', 'attachment; filename="boats.csv"'])
  })
  it('sends what comes line by line as it comes', async () => {
    const at = await new Promise<number[]>((done) => { const times: number[] = []; ask(`${one.at}/api/lines`, { headers: { cookie: one.cookie, referer: `${one.at}/boats` } }, (said) => { said.on('data', () => times.push(performance.now())); said.on('end', () => done(times)) }).end() })
    expect(at).toHaveLength(2); expect(at[1]! - at[0]!).toBeGreaterThan(200)
  })
  it('is nobody\'s fault when somebody goes on to the next page before it has answered', async () => {
    const wait = (n: number) => new Promise((done) => setTimeout(done, n)), gone = ask(`${one.at}/api/slow`, { headers: { cookie: one.cookie, referer: `${one.at}/boats` } }); gone.on('error', () => {}); gone.end()
    await expect.poll(() => last().url).toBe('/api/slow'); gone.destroy(); await wait(200); expect(one.os.box.all('snag')).toEqual([])
  })
  it('keeps a built file of ours for ourselves when the browser says which page asks', async () => {
    // Chromium sends the page with a picture used as a mask, whatever the policy of the page says. Their own `/assets` still go to them.
    const home = await house({ shop: doorOf(running({ at: `http://${last().headers.host}`, key: KEY })) }, { '/': 'our page', '/assets/board-mask-CQeTb_3s.webp': 'our mask', '/assets/app.js': 'ours by the same name' })
    try {
      const from = { referer: `${home.at}/` }
      expect((await home.get('/assets/board-mask-CQeTb_3s.webp', from)).body).toBe('our mask')
      expect((await home.get('/assets/app.js', from)).body).toContain('pushState')
    } finally { await home.shut() }
  })
  it('is shut to whoever is not in, to a guest and to another site, and its page says why', async () => {
    const out = await one.page('/boats', { cookie: '' }); expect(out.status).toBe(401); expect(out.body).toContain('data-why="door"'); expect((await one.get('/api/all', { cookie: '', referer: `${one.at}/boats` })).status).toBe(401)
    expect((await one.get('/api/up', { referer: 'https://elsewhere.test/', origin: 'https://elsewhere.test' }, { method: 'POST', body: 'x' })).status).toBe(403)
    const there = one.os.box.one('house', 'house')!, set = (places: string[], id: string) => one.os.write(one.os.box.all('person').find((each) => each.access === 'owner')!.id, [{ id, of: 'house', item: 'house', was: one.os.box.one('house', 'house')!, now: { ...there, places }, by: '', at: 1 }])
    await set(['home', 'docs'], 'off'); const off = await one.page('/boats'); expect([off.status, off.body.includes('data-why="shut"')]).toEqual([404, true]); expect((await one.page('/invoice/1', { cookie: '' })).status).toBe(404); await set([], 'on'); expect((await one.page('/boats')).status).toBe(200)
  })
  it('gives anybody what it gives anybody there, by itself and as nobody', async () => {
    const said = await one.get('/invoice/7', { cookie: '', accept: 'text/html', 'sec-fetch-dest': 'document' }); expect(said.status).toBe(200); expect(said.body).toContain('Invoice 7'); expect(said.body).toContain('frame.js" data-bare>'); expect(last().headers['x-pass']).toBeUndefined()
    // Somebody from another site is not taken for who is signed in here.
    await one.get('/invoice/7', { origin: 'https://elsewhere.test' }, { method: 'POST', body: 'x' }); expect(last().headers['x-pass']).toBeUndefined(); expect((await one.get('/invoices', { cookie: '', accept: 'text/html' })).status).toBe(401)
  })
  it('keeps its own script between pages and net away from this address', async () => { expect((await one.get('/sw.js', { referer: `${one.at}/boats`, 'service-worker': 'script' })).status).toBe(404); expect((await one.get('/sw.js', { referer: `${one.at}/boats` })).status).toBe(200) })
  it('says in its page that it does not answer', async () => {
    const gone = await house({ shop: doorOf(running({ at: 'http://127.0.0.1:1' })) }); const page = await gone.page('/boats'); expect([page.status, page.body.includes('data-why="away"')]).toEqual([502, true]); expect(JSON.parse((await gone.get('/api/all', { referer: `${gone.at}/boats` })).body)).toEqual({ why: 'It does not answer just now.' }); await gone.shut()
  })
})

const line = (at: string, path: string, headers: Record<string, string>) => new Promise<{ status: number; heard: string }>((done, fail) => {
  const over = ask(at + path, { headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': randomBytes(16).toString('base64'), ...headers } })
  over.on('response', (said) => { said.resume(); done({ status: said.statusCode!, heard: '' }) }); over.on('error', fail)
  over.on('upgrade', (said, socket, head) => { let heard = head.toString(); socket.on('data', (part) => { heard += part.toString(); if (heard.includes('ahoy')) { socket.destroy(); done({ status: said.statusCode!, heard }) } }); socket.write(Buffer.from([0x81, 0x84, 0, 0, 0, 0, ...Buffer.from('ahoy')])) })
  over.end()
})
describe('a line that stays open', () => {
  it('goes to the app behind both ways, with who is at the other end', async () => { const said = await line(one.at, '/api/line', { cookie: one.cookie, origin: one.at }); expect(said.status).toBe(101); expect(said.heard).toContain('hello Ann'); expect(said.heard).toContain('Ann: ahoy'); expect(last().headers.cookie).toBeUndefined() })
  it('is given to nobody from another site, and to nobody who is not in', async () => { const before = app.asked.length; expect((await line(one.at, '/api/line', { cookie: one.cookie, origin: 'https://elsewhere.test' })).status).toBe(403); expect((await line(one.at, '/api/line', { cookie: one.cookie })).status).toBe(403); expect((await line(one.at, '/api/line', { origin: one.at })).status).toBe(401); expect(app.asked).toHaveLength(before) })
  it('goes to a block that asks an app behind for its rows alone, too', async () => {
    const some = await house({ boats: { open: through({ at: `http://${last().headers.host}`, key: KEY, under: '/api' }), plain: ['/api/line'] }, quiet: { open: () => new Response('ok') } })
    expect((await line(some.at, '/api/own/boats/line', { cookie: some.cookie, origin: some.at })).heard).toContain('Ann: ahoy'); expect((await line(some.at, '/api/line', { cookie: some.cookie, origin: some.at })).heard).toContain('Ann: ahoy'); expect((await line(some.at, '/api/own/quiet/line', { cookie: some.cookie, origin: some.at })).status).toBe(404); await some.shut()
  })
  it('never tells the browser the pass it goes on with', async () => { const said = await one.get('/api/line', { referer: `${one.at}/boats`, origin: one.at, upgrade: 'websocket' }); expect(said.status).toBe(204); expect(JSON.stringify(said)).not.toContain('x-pass') })
})

describe('what is changed on the way', () => {
  it('a cookie: hidden ones are kept apart, and none of theirs is ours', () => {
    expect(cookieFrom('sid=1; Path=/; HttpOnly; Secure; Domain=.boats.test; SameSite=None', 'own.ann.', false)).toBe('own.ann.sid=1; Path=/; HttpOnly; SameSite=Lax'); expect(cookieFrom('a=1; Secure', 'own.ann.', true)).toBe('a=1; Secure')
    expect(cookieFrom('bos4600=stolen; Path=/', 'own.ann.', false)).toBeNull(); expect(cookieFrom('own.bob.sid=1', 'own.ann.', false)).toBeNull()
    expect(cookiesFor('bos4600=ours; own.ann.sid=1; own.bob.sid=2; sid=3; shade=green', 'own.ann.')).toBe('sid=1; shade=green'); expect(cookiesFor('bos=ours', 'own.ann.')).toBe('')
  })
  it('no cookie of ours goes there, whatever it is for, and one of theirs with a name like it does', () => {
    for (const ours of ['bos4600k=known', 'bosk=known', 'bosChallenge=c', 'bosAppDevice=d', 'came=ad', 'cp_sess=customer']) { expect(cookiesFor(`${ours}; shade=green`, 'own.ann.')).toBe('shade=green'); expect(cookieFrom(`${ours}; Path=/`, 'own.ann.', false)).toBeNull() }
    expect(cookiesFor('boss=1; camera=2; bostitch=3', 'own.ann.')).toBe('boss=1; camera=2; bostitch=3')
  })
  it('is not waited for without end, and what it sends slowly once it has begun is not cut short', async () => {
    const slow = createServer((request, response) => { if (request.url === '/never') return; response.writeHead(200, { 'content-type': 'text/plain' }); response.write('one '); setTimeout(() => response.end('two'), 400) }); await new Promise<void>((up) => { slow.listen(0, '127.0.0.1', up) })
    const at = `http://127.0.0.1:${(slow.address() as AddressInfo).port}`, go = (path: string, accept: string) => carry({ to: at + path, headers: [] }, new Request(`http://here.test${path}`, { headers: { accept } }), 150)
    try {
      const page = await go('/never', 'text/html'), rows = await go('/never', 'application/json'); expect([page.status, (await page.text()).includes('data-why="away"')]).toEqual([504, true]); expect([rows.status, await rows.json()]).toEqual([504, { why: 'It does not answer just now.' }])
      expect(await (await go('/slow', 'text/plain')).text()).toBe('one two')
    } finally { slow.closeAllConnections(); slow.close() }
  })
  it('what its page may do: who stands round it, and our one line', () => {
    expect(policyFrom(null).policy).toBe("frame-ancestors 'self'"); expect(policyFrom("script-src 'nonce-abc' 'strict-dynamic'; frame-ancestors 'none'")).toEqual({ policy: "script-src 'nonce-abc' 'strict-dynamic'; frame-ancestors 'self'", nonce: 'abc' })
    expect(policyFrom("default-src 'none'; img-src *").policy).toBe("default-src 'none'; script-src 'self'; img-src *; frame-ancestors 'self'"); expect(policyFrom('script-src https://cdn.test').policy).toBe("script-src https://cdn.test 'self'; frame-ancestors 'self'")
  })
  it('a page: the line stands first in its head, however it comes in', async () => {
    const put = async (...parts: string[]) => new Response(withScript(new ReadableStream({ start(out) { for (const part of parts) out.enqueue(new TextEncoder().encode(part)); out.close() } }), '[S]')).text()
    expect(await put('<!doctype html><html lang="vi"><he', 'ad data-a><title>Ă</title>')).toBe('<!doctype html><html lang="vi"><head data-a>[S]<title>Ă</title>'); expect(await put('<!-- a --><!DOCTYPE html>\n<p>x')).toBe('<!-- a --><!DOCTYPE html>\n[S]<p>x'); expect(await put('')).toBe('[S]'); expect(await put('<header>x</header>')).toBe('[S]<header>x</header>')
  })
})
