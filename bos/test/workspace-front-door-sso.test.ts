// Two real loopback listeners. Only the shop pages are synthetic, including their staff directory.
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'vite'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { bare } from '../workspace/src/bare.ts'
import type { Held, Person } from '../workspace/src/base/model.ts'
import { thereOf } from '../workspace/src/own/where.ts'
import { frontDoor } from '../workspace/src/server/front-door.ts'
import { staffVerifier, type Staff } from '../workspace/src/server/front-door-sso.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { answering, onNode, pages } from '../workspace/src/server/start.ts'

const key = randomBytes(32).toString('hex')
const member: Person = { id: 'staff-7', name: 'Staff 7', role: 'Clerk', access: 'member', roles: ['sale'], email: '', team: '' }
const first = (): Held => {
  const data = bare({ currency: 'VND', lang: 'vi' })
  data.person!.push(member)
  data.role = ['sale', 'stock'].map((id, order) => ({ id, name: id.toUpperCase(), order, opens: ['counter', 'home'],
    by: 'me', at: 1, icon: 'Box', parts: {}, tables: {} }))
  return data
}
const servers: Server[] = []
async function listen(server: Server) {
  servers.push(server)
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  return 'http://127.0.0.1:' + (server.address() as AddressInfo).port
}

let os: Served, dir: string, app: string, workspace: string, cookie: string
let verify: ReturnType<typeof staffVerifier>, beforeVerify: ((request: Request) => Promise<void>) | undefined
let arrivals: Request[], admitted: Staff[]
const door = '/api/own/counter/today'
const visit = (path = door) => fetch(workspace + path, { headers: { cookie, 'x-pass': 'untrusted', authorization: 'untrusted' }, redirect: 'manual' })
const leave = () => fetch(workspace + '/api/door/leave', { method: 'POST', headers: { origin: workspace, cookie } })
async function change(patch: Partial<Person>) {
  const was = os.box.one('person', member.id)!
  await os.write('me', [{ id: crypto.randomUUID(), by: 'me', at: Date.now(), of: 'person', item: was.id, was, now: { ...was, ...patch } }])
  expect(os.box.one('person', member.id)).toMatchObject(patch)
}
beforeEach(async () => {
  arrivals = []; admitted = []; beforeVerify = undefined
  dir = mkdtempSync(join(tmpdir(), 'staff-'))
  app = await listen(createServer(onNode(async request => {
    arrivals.push(request)
    await beforeVerify?.(request)
    const staff = await verify(request)
    if (!staff) return new Response(null, { status: 401 })
    admitted.push(staff)
    const { pathname } = new URL(request.url)
    if (pathname === '/exit') return Response.redirect('https://outside.invalid/')
    return new Response(`<!doctype html><head><title>Counter</title></head><main>${staff.id} ${staff.role}</main><a href="/next">Next</a><input>`, {
      headers: { 'content-type': 'text/html', 'set-cookie': 'other=unused; HttpOnly' },
    })
  })))
  const open = frontDoor({ at: app, origins: [app], key }), own = { counter: { open, whole: open.whole } }
  os = await serve({ first, own, keep: sqliteKeep(dir), seal: randomBytes(32).toString('hex') })
  workspace = await listen(createServer(onNode(answering(os, own, pages(join(dir, 'web'))))))
  verify = staffVerifier({ workspace, app, key })
  const link = (await os.link(member.id)).split('/').at(-1)
  const signIn = await fetch(workspace + '/api/door', { method: 'POST', headers: { origin: workspace, 'content-type': 'application/json' }, body: JSON.stringify({ link }) })
  expect(await signIn.json()).toMatchObject({ who: member.id })
  cookie = signIn.headers.get('set-cookie')!.split(';')[0]!
})
afterEach(async () => {
  vi.useRealTimers()
  for (const server of servers.splice(0)) {
    server.closeAllConnections()
    await new Promise(done => server.close(done))
  }
  await os?.close()
  rmSync(dir, { recursive: true, force: true })
})

it('one workspace sign-in reaches both apps and the next request sees a changed role', async () => {
  const { held } = await (await visit('/api/all')).json() as { held: Held }
  expect(held.person!.find(p => p.id === member.id)).toMatchObject({ role: 'Clerk', access: 'member', roles: ['sale'] })
  const page = await fetch(workspace + '/today', { headers: { cookie, referer: workspace + '/', 'sec-fetch-dest': 'iframe', accept: 'text/html' } })
  const html = await page.text()
  expect(page.status).toBe(200)
  expect(html).toContain('/app/frame.js')
  expect(html).toContain('staff-7 Clerk')
  expect(admitted).toEqual([{ id: member.id, name: member.name, access: 'member', role: 'Clerk', roles: ['SALE'] }])
  expect(page.headers.get('set-cookie')).toBeNull()
  expect(page.headers.get('cache-control')).toBe('no-store')
  await change({ role: 'Picker', roles: ['stock'] })
  expect((await visit()).status).toBe(200)
  expect(admitted.at(-1)).toMatchObject({ role: 'Picker', roles: ['STOCK'] })
  const headers = arrivals.at(-1)!.headers
  expect(headers.has('authorization') || headers.has('cookie')).toBe(false)
  const ticket = headers.get('x-pass')!
  expect(ticket === 'untrusted' || html.includes(ticket)).toBe(false)
  expect((await fetch(app + '/today', { headers: { 'x-pass': ticket } })).status).toBe(401)
  expect((await leave()).status).toBe(200)
  expect((await visit()).status).toBe(401)
  expect(admitted).toHaveLength(2)
})

it('rejects wrong origin, changed target and tampering while the original is still usable', async () => {
  const results: (Staff | null)[] = []
  beforeVerify = async request => {
    const headers = request.headers, ticket = headers.get('x-pass')!
    results.push(await verify(new Request(workspace + '/today', { headers })))
    results.push(await staffVerifier({ workspace, app: workspace, key })(new Request(workspace + '/today', { headers })))
    results.push(await verify(new Request(app + '/other', { headers })))
    results.push(await verify(new Request(request.url, { headers, method: 'POST' })))
    const tail = ticket.endsWith('A') ? 'B' : 'A'
    results.push(await verify(new Request(request.url, { headers: { 'x-pass': ticket.slice(0, -1) + tail } })))
  }
  expect((await visit()).status).toBe(200)
  expect(results).toEqual([null, null, null, null, null])
  expect(admitted).toHaveLength(1)
})

it('consumes once even for concurrent redemptions', async () => {
  let winners = 0
  beforeVerify = async request => { winners = (await Promise.all([verify(request), verify(request)])).filter(Boolean).length }
  expect((await visit()).status).toBe(401)
  expect(winners).toBe(1)
})

it.each(['expired', 'signed out', 'changed role', 'disabled', 'left'])('denies an outstanding pass when %s', async reason => {
  beforeVerify = async () => {
    if (reason === 'expired') vi.useFakeTimers({ toFake: ['Date'] }).setSystemTime(Date.now() + 61_000)
    if (reason === 'signed out') await leave()
    if (reason === 'changed role') await change({ roles: ['stock'] })
    if (reason === 'disabled') await change({ off: true })
    if (reason === 'left') await change({ left: Date.now() })
  }
  expect((await visit()).ok).toBe(false)
  expect(arrivals).toHaveLength(1)
  expect(admitted).toHaveLength(0)
  if (['disabled', 'left', 'signed out'].includes(reason)) {
    expect([401, 403]).toContain((await visit()).status)
    expect(arrivals).toHaveLength(1)
  }
})

it('pins the frame, the upstream and its redirects', async () => {
  for (const at of ['https://outside.invalid', app + '/extra', 'http://127.0.0.1:1']) {
    expect(() => frontDoor({ at, origins: [app], key })).toThrow()
  }
  expect(() => frontDoor({ at: app, origins: [app] })).toThrow()
  for (const hash of ['#/counter//outside.invalid', '#/counter/\\outside.invalid']) {
    expect(thereOf(hash, [{ id: 'counter', behind: '/*', runs: true }])).toBeNull()
  }
  expect((await visit('/api/own/counter/exit')).status).toBe(502)
})

it.skipIf(!chromePath())('keeps one signed-in frame across workspace navigation on phone, tablet and desktop', async () => {
  const outDir = join(dir, 'web')
  await build({ configFile: false, logLevel: 'error', build: { outDir, reportCompressedSize: false, minify: false,
    cssCodeSplit: false, rollupOptions: { input: join(import.meta.dirname, 'running/staff.tsx'),
      output: { entryFileNames: 'staff.js', assetFileNames: '[name][extname]' } } } })
  writeFileSync(join(outDir, 'index.html'), `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
    <link rel="stylesheet" href="/style.css"><style>body{margin:0}nav{height:44px}a{display:inline-block;padding:12px}
    .ws-page{display:grid;height:calc(100dvh - 44px);grid-template: minmax(0,1fr) / minmax(0,1fr)}</style>
    <div id="root"></div><script type="module" src="/staff.js"></script>`)
  const browser = await launch()
  try {
    const page = await browser.newPage(), errors: string[] = []
    page.setDefaultTimeout(7000)
    page.on('pageerror', e => errors.push(e.message))
    const [name, value] = cookie.split('=') as [string, string]
    await page.context().addCookies([{ name, value, url: workspace, httpOnly: true }])
    await page.goto(workspace + '/#/home')
    const frame = page.frameLocator('iframe'), main = page.locator('main')
    expect(await main.innerText()).toBe('staff-7 Clerk')
    for (const [width, height] of [[390, 844], [768, 1024], [1440, 900]] as const) {
      await page.setViewportSize({ width, height })
      await page.getByText('Counter').click()
      await page.locator('iframe[data-stands]').waitFor()
      expect(await frame.locator('main').innerText()).toBe('staff-7 Clerk')
      await frame.getByText('Next').click()
      await page.waitForURL('**/#/counter/next')
      expect(await page.locator('iframe').boundingBox()).toMatchObject({ x: 0, width, height: height - 44 })
      for (const root of [page, frame]) expect(await root.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      await frame.locator('input').fill('kept')
      await page.getByText('Home').click()
      await main.waitFor()
      expect(await page.locator('iframe').isVisible()).toBe(false)
      await page.goBack()
      expect(await frame.locator('input').inputValue()).toBe('kept')
      await page.getByText('Home').click()
    }
    expect(errors).toEqual([])
    expect(admitted.length).toBeGreaterThanOrEqual(6)
    expect(admitted.every(person => person.id === member.id && person.role === member.role)).toBe(true)
  } finally { await browser.close() }
}, 90_000)
