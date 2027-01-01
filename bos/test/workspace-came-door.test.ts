// A short link at the real door: it leads on, counts, and what is bought, written or sent in afterwards remembers it.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Route } from '../workspace/src/base/model.ts'
import { arrive } from '../workspace/src/inbox/mail.ts'
import { readWeb } from '../workspace/src/wires/web.ts'
import { open as openMail } from '../workspace/src/wires/whatsapp.ts'
import { writeCame } from '../workspace/src/came/touch.ts'
import { sourcesOf } from '../workspace/src/came/source.ts'
import { draftOf } from '../workspace/src/outside/sites.ts'
import { ask as writeIn } from '../workspace/src/booking/book.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { shopHeld } from './shop-goods.ts'

const AT = 'http://shop.test', PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile Safari/604.1', by = { by: 'me', at: 1 }
const LINK: Route = { ...by, id: 'r1', code: 'abcdefg', name: 'Window', to: '/s/?x=1', for: 'window' }, CHAT: Route = { ...by, id: 'r2', code: 'hjkmnpq', name: 'Chat', to: 'chat', for: 'post', net: 'instagram' }

describe('a short link at the door', () => {
  let os: Served, folder = '', jar = new Map<string, string>()
  beforeEach(async () => { jar = new Map(); folder = mkdtempSync(join(tmpdir(), 'os-came-')); os = await serve({ keep: sqliteKeep(folder), first: () => { const all = shopHeld(); return { ...all, route: [LINK, CHAT], site: all.site!.map((one) => ({ ...one, shop: { ...one.shop, remembers: true, chats: [{ id: 'w', name: 'WhatsApp', href: 'https://wa.me/15550001111' }] } })) } } }) })
  afterEach(async () => { await os.close().catch(() => {}); rmSync(folder, { recursive: true, force: true }) })
  const ask = async (path: string, body?: string, more: Record<string, string> = {}, from = '10.0.0.1') => { const got = await os.fetch(new Request(AT + path, { ...(body === undefined ? {} : { method: 'POST', body }), headers: { origin: AT, 'user-agent': PHONE, cookie: [...jar].map((one) => one.join('=')).join('; '), ...(body === undefined ? {} : { 'content-type': 'application/x-www-form-urlencoded' }), ...more } }), from); for (const one of got.headers.getSetCookie()) { const [, name, value] = /^(\w+)=([^;]*)/.exec(one)!; jar.set(name!, value!) } return { status: got.status, to: got.headers.get('location'), text: await got.text(), set: got.headers.getSetCookie() } }
  const hidden = (text: string, name: string) => [...text.matchAll(new RegExp(`name="${name}" value="([^"]+)"`, 'g'))].at(-1)?.[1] ?? ''
  async function buy() {
    await ask('/s/cart', 'add=mug&qty=1'); const who = { name: 'Ana Reed', phone: '+44 20 7946 0000', street: '1 Elm Row', city: 'Leeds', way: os.box.all('site')[0]!.shop!.ways![0]!.id, pay: 'delivery' }, said = await ask('/s/checkout', new URLSearchParams({ ...who, do: 'review' }).toString())
    expect((await ask('/s/checkout', new URLSearchParams({ ...who, do: 'place', once: hidden(said.text, 'once'), seen: hidden(said.text, 'seen'), goods: hidden(said.text, 'goods') }).toString())).status).toBe(303); return os.box.all('order').at(-1)!
  }

  it('leads on, remembers, and the order says so', async () => {
    const got = await ask('/r/abcdefg'); expect(got).toMatchObject({ status: 302, to: '/s/?x=1' }); expect(got.set.join()).toMatch(/^came=[\w-]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=7776000/)
    const order = await buy(); expect(order.came).toMatchObject({ first: { route: 'r1' } }); expect(sourcesOf(os.box).of(order)).toMatchObject({ how: 'known', route: 'r1' })
    expect(os.box.one('thread', order.placed!.thread!)!.came).toMatchObject({ first: { route: 'r1' } })
  })
  describe('and the shop did not choose to have it remembered', () => {
    const off = () => { const site = os.box.all('site')[0]!, { remembers: _, ...rest } = site.shop!; os.box.patch('site', site.id, { shop: rest }) }, seen: string[] = []
    const step = async (path: string, body?: string, more: Record<string, string> = {}) => { const got = await ask(path, body, more); seen.push(...got.set); return got }
    /** Nothing but what the page itself leads to: its links and its forms, as a browser without any script follows them. */
    const way = (html: string, what: RegExp) => { const to = [...html.matchAll(/(?:href|action)="([^"]+)"/g)].map((one) => one[1]!.replaceAll('&amp;', '&')).find((one) => what.test(one)); if (!to) throw new Error(`No way to ${what}`); return to }
    const who = () => ({ name: 'Ana Reed', phone: '+44 20 7946 0000', street: '1 Elm Row', city: 'Leeds', way: os.box.all('site')[0]!.shop!.ways![0]!.id, pay: 'delivery' })
    async function through(start: string) {
      const first = await step(start), thing = await step(way(first.text, /^\/s\/products\//)), put = await step(way(thing.text, /^\/s\/cart/), 'add=mug&qty=1'), basket = await step(put.to!), out = await step(way(basket.text, /^\/s\/checkout/))
      const said = await step(way(out.text, /^\/s\/checkout/), new URLSearchParams({ ...who(), do: 'review' }).toString())
      expect((await step(way(said.text, /^\/s\/checkout/), new URLSearchParams({ ...who(), do: 'place', once: hidden(said.text, 'once'), seen: hidden(said.text, 'seen'), goods: hidden(said.text, 'goods') }).toString())).status).toBe(303); return os.box.all('order').at(-1)!
    }
    beforeEach(() => { off(); seen.length = 0 })
    it('stores nothing, and an order of the same visit still knows its link', async () => {
      const got = await step('/r/abcdefg'); expect(got.set).toEqual([]); expect(got.to).toMatch(/^\/s\/\?x=1&came=[\w-]+$/); expect((await step(got.to!)).set).toEqual([])
      const order = await through(got.to!); expect(order.came).toMatchObject({ first: { route: 'r1' } }); expect(sourcesOf(os.box).of(order)).toMatchObject({ how: 'known', route: 'r1' })
      expect(seen.filter((one) => /^came=/.test(one) || one.includes('abcdefg') || one.includes(new URL(got.to!, AT).searchParams.get('came')!))).toEqual([]); expect(jar.has('came')).toBe(false)
    })
    it('the same for the words of an advert, and for a part of a page asked for by the script', async () => {
      expect((await through('/s/?utm_source=facebook&utm_campaign=Mugs')).came!.first).toMatchObject({ net: 'facebook', campaign: 'Mugs' }); expect(seen.some((one) => /^came=/.test(one))).toBe(false)
      const { to } = await ask('/r/abcdefg'), part = await ask('/s/cart', 'add=mug&qty=1', { 'x-shop': '1', referer: AT + to }); expect(way(part.text, /^\/s\/c/)).toMatch(/[?&]came=/)
      const foreign = await ask('/s/', undefined, { referer: `http://else.test${to}` }); expect(foreign.text).not.toContain('came=')
    })
    it('goes along on a page of ours outside the shop too: by its link, by its form, and by what its script asks for', async () => {
      const box = os.box; for (const kind of ['front', 'book', 'mine'] as const) box.put('site', { ...draftOf(box, kind), on: true }); box.patch('route', 'r1', { to: `/o/${box.all('site').find((one) => one.kind === 'front')!.key}` })
      const got = await step('/r/abcdefg'); expect(got.to).toMatch(/^\/o\/[\w-]+\?came=[\w-]+$/); const page = await step(got.to!), key = got.to!.slice(3).split('?')[0]!, form = way(page.text, /^\/o\/[^?]+\/ask/), to = /data-to="([^"]+\/ask[^"]*)"/.exec(page.text)![1]!.replaceAll('&amp;', '&')
      expect(form).toContain('came='); expect(`/o/${to}`).toBe(form)
      const drawn = JSON.parse((await step(`/o/${key}${got.to!.slice(got.to!.indexOf('?'))}`, undefined, { 'x-out': '1' })).text) as { html: string }; expect(drawn.html).toContain(`data-to="${to}"`)
      const said = await step(form, new URLSearchParams({ name: 'Bo', reach: 'bo@quay.test', words: 'Is it there?', once: hidden(page.text, 'once') }).toString()); expect([200, 303]).toContain(said.status)
      expect(box.all('thread').find((one) => one.who.name === 'Bo')!.came).toMatchObject({ first: { route: 'r1' } }); expect(seen.filter((one) => /^came=/.test(one))).toEqual([])
    })
    it('takes no cookie from before, no visit of yesterday, and gives a machine the plain page', async () => {
      const at = (hours: number) => writeCame({ first: { at: Date.now() - hours * 3_600_000, route: 'r1' } })
      jar.set('came', at(1)); expect((await ask('/s/')).text).not.toContain('came='); expect((await buy()).came).toBeUndefined(); jar.clear()
      expect((await ask(`/s/?came=${at(13)}`)).text).not.toContain('came='); expect((await ask(`/s/?came=${at(1)}`)).text).toContain('came='); expect((await ask(`/s/?came=${at(1)}`, undefined, { 'user-agent': 'Googlebot/2.1' })).text).not.toContain('came=')
      expect((await ask('/s/?came=%22%3E%3Cscript%3E')).text).not.toContain('came=')
    })
  })
  it('counts taps in one line, machines and looking ahead not at all, and keeps nobody', async () => {
    for (let n = 0; n < 30; n++) await ask('/r/ABCDEFG'); await ask('/r/abcdefg', undefined, { 'user-agent': 'facebookexternalhit/1.1' }); await ask('/r/abcdefg', undefined, { 'sec-purpose': 'prefetch' }); await ask('/r/abcdefg', undefined, {}, '10.0.0.2')
    const file = join(folder); await os.close(); os = await serve({ keep: sqliteKeep(file), first: () => ({}) })
    const kept = os.box.one('route', 'r1')!; expect(Object.values(kept.taps!)).toEqual([21]); expect(JSON.stringify(kept)).not.toContain('10.0.0')
  })
  it('brings an old poster to the shop, and leads nowhere else', async () => {
    expect(await ask('/r/zzzzzzz')).toMatchObject({ status: 302, to: '/s/' }); expect(await ask('/r/..%2fapi')).toMatchObject({ to: '/s/' }); expect((await ask('/r/abcdefg', '')).status).toBe(405); expect(jar.has('came')).toBe(false)
  })
  it('opens a chat with its code in the first words', async () => { const got = await ask('/r/hjkmnpq'), to = new URL(got.to!); expect(to.host).toBe('wa.me'); expect(to.searchParams.get('text')).toContain('(hjkmnpq)') })
  it('reads the words of an advert on a page of the shop, and never a number in them', async () => {
    await ask('/s/?utm_source=facebook&utm_campaign=Mugs&utm_content=0912345678'); await ask('/s/'); await ask('/r/abcdefg')
    const { came } = await buy(); expect(came!.first).toMatchObject({ net: 'facebook', campaign: 'Mugs' }); expect(came!.last).toMatchObject({ route: 'r1' }); expect(JSON.stringify(came, (key, value: unknown) => (key === 'at' ? undefined : value))).not.toContain('0912')
  })
  it('takes no nonsense a browser brings', async () => { jar.set('came', 'AAAA'); expect((await buy()).came).toBeUndefined() })
  it('lets nobody but itself say what brought somebody, or how often a link was pressed', async () => {
    const order = await buy(), row = os.box.all('row')[0]!, no = (of: string, was: unknown, now: unknown) => mayWrite(os.box, 'me', { of, item: (now as { id: string }).id, was, now } as never)
    expect(no('route', LINK, { ...LINK, name: 'Door' })).toBe(true); expect(no('route', LINK, { ...LINK, taps: { '2026-01-01': 9 } })).not.toBe(true); expect(no('route', LINK, { ...LINK, to: '/api/box' })).not.toBe(true)
    expect(no('route', null, { ...LINK, id: 'r9', code: 'abcdefg' })).not.toBe(true); expect(no('route', null, { ...LINK, id: 'r9', code: 'abcdefh' })).toBe(true)
    expect(no('order', order, { ...order, came: { first: { at: 1, route: 'r1' } } })).not.toBe(true); expect(no('row', row, { ...row, came: { first: { at: 1, route: 'r1' } } })).not.toBe(true)
  })
})

describe('a chat keeps it too', () => {
  const box = () => new Box(memorySource(), { house: [{ id: 'house', name: 'House', lang: 'en', currency: 'GBP', zone: 'UTC' } as never], route: [LINK, CHAT] })
  it('from the code in the first words, from the advert on WhatsApp, and from the page the window stands on', async () => {
    const one = box(); await arrive(one, 'whatsapp', { came: [{ id: 'a', at: Date.now(), who: { phone: '15550002222', name: 'Kim' }, words: 'Hello (hjkmnpq)' }] }, 'en')
    expect(one.all('thread')[0]!.came).toMatchObject({ first: { route: 'r2', net: 'instagram' } })
    const mail = openMail({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: '1' }, contacts: [{ wa_id: '15550003333', profile: { name: 'Lee' } }], messages: [{ id: 'b', from: '15550003333', timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: 'Hi' }, referral: { source_id: '120210987654321098', source_type: 'ad', headline: 'Mugs' } }] } }] }] }, '1')
    await arrive(one, 'whatsapp', mail, 'en'); expect(one.all('thread').find((each) => each.who.name === 'Lee')!.came).toMatchObject({ first: { ad: '120210987654321098', net: 'facebook', title: 'Mugs' } })
    const web = readWeb('u'.repeat(64), { id: 'abcdefgh', words: 'Hi', from: '?utm_source=tiktok&secret=1' })!; expect(web.touch).toMatchObject({ net: 'tiktok' }); expect(JSON.stringify(web)).not.toContain('secret')
  })
  it('and a form', () => { const one = box(); writeIn(one, { name: 'Bo', phone: '15550004444', came: { first: { at: 5, route: 'r1' } } }, 'Is it there?'); writeIn(one, { name: 'Bo', phone: '15550004444', came: { first: { at: 9, source: 'x' } } }, 'And now?'); expect(one.all('thread')).toHaveLength(1); expect(one.all('thread')[0]!.came).toEqual({ first: { at: 5, route: 'r1' }, last: { at: 9, source: 'x' } }) })
})
