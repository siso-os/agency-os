// A page that missed too much, or whose person may see other things now, opens again in pages. What is typed stays, what waits goes once,
// and what somebody may not see any more is gone from their page.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Change, Held, Kind, Order } from '../workspace/src/base/model.ts'
import { serverSource } from '../workspace/src/base/server.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { pages } from '../workspace/src/server/pages.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const AT = 'http://reset.test', folders: string[] = [], open: { close(): Promise<void> }[] = [], ends: (() => void)[] = []
beforeEach(() => { const kept = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value) }, removeItem: (key: string) => { kept.delete(key) } }) })
afterEach(async () => { for (const end of ends.splice(0)) end(); vi.unstubAllGlobals(); for (const one of open.splice(0)) await one.close() })
afterAll(() => { for (const one of folders) rmSync(one, { recursive: true, force: true }) })
const until = async (is: () => boolean | Promise<boolean>, what: string) => { for (let n = 0; n < 1_000; n++) { if (await is()) return; await new Promise((done) => { setTimeout(done, 5) }) } throw new Error(`never: ${what}`) }
const order = (id: string, by: string, who = ''): Order => ({ id, number: id, who, state: 'draft', by, at: 1_780_000_000_000, steps: [], currency: 'VND', lines: [] }) as unknown as Order

async function house(many = 0) {
  const folder = mkdtempSync(join(tmpdir(), 'reset-')); folders.push(folder)
  const start = bare({ name: 'Made up', currency: 'VND' }, { id: 'olga', name: 'Olga' }), own = { sees: 'own', add: true, change: true }, all = { sees: 'all', add: true, change: true }
  const role = (id: string, sees: object) => ({ id, name: id, icon: 'User', order: 1, by: 'olga', at: 1, opens: ['orders'], parts: { orders: sees, bills: sees, customers: sees }, tables: {}, rest: sees })
  const person = (id: string, roles: string[]) => ({ ...start.person![0]!, id, name: id, access: 'member', roles })
  const keep = sqliteKeep(folder)
  const os = await serve({ keep, first: () => ({ ...start, role: [...(start.role ?? []), role('wide', all), role('narrow', own)], person: [...start.person!, person('bob', ['wide']), person('cy', ['wide']), ...Array.from({ length: 40 }, (_, n) => person(`p${n}`, ['wide']))] }) as unknown as Held, who: (request) => request.headers.get('x-user') })
  open.push(os)
  await os.box.settled()
  os.box.together(() => { os.box.put('order', order('mine', 'bob')); os.box.put('order', order('theirs', 'olga')); for (let n = 0; n < many; n++) os.box.put('order', order(`x${n}`, 'olga')) })
  await os.box.settled()
  return { os, keep }
}
const ask = (os: Served, who: string, path: string, how: RequestInit = {}) => os.fetch(new Request(AT + path, { ...how, headers: { ...(how.headers as Record<string, string>), origin: AT, 'x-user': who } }))
/** The first thing the stream says about what there is. */
async function firstWord(os: Served, who: string, path: string) {
  const answer = await ask(os, who, path); if (!answer.ok) return { status: answer.status, text: '' }
  const reader = answer.body!.pipeThrough(new TextDecoderStream()).getReader(); let text = ''
  while (!/^(event: (all|reset)|id: )/m.test(text)) { const { done, value } = await reader.read(); if (done) break; text += value }
  void reader.cancel(); return { status: answer.status, text }
}
type Gate = (path: string, how: RequestInit, go: () => Promise<Response>) => Promise<Response>
async function page(os: Served, who: string, { hash = '#/home', onDemand = false } = {}) {
  const net = { gate: ((_path, _how, go) => go()) as Gate, resets: 0, alls: 0, boots: 0 }
  class Stream {
    readyState = 0; onopen?: () => void; onmessage?: (event: object) => void; onerror?: () => void
    private own = new Map<string, (event: object) => void>(); private reader?: ReadableStreamDefaultReader<string>; private last = ''
    constructor(url: string) { void this.go(url) }
    addEventListener(name: string, hear: (event: object) => void) { this.own.set(name, hear) }
    async go(url: string) {
      const answer = await ask(os, who, url)
      if (this.readyState === 2) { void answer.body?.cancel(); return }
      if (!answer.ok) { this.readyState = 2; return this.onerror?.() }
      this.readyState = 1; this.onopen?.(); this.reader = answer.body!.pipeThrough(new TextDecoderStream()).getReader(); let text = ''
      for (;;) { const { done, value } = await this.reader.read().catch(() => ({ done: true, value: '' })); if (done || (this.readyState as number) === 2) break; text += value; for (let end; (end = text.indexOf('\n\n')) >= 0;) { const one = text.slice(0, end); text = text.slice(end + 2); const id = /^id: (.*)$/m.exec(one)?.[1], data = /^data: (.*)$/m.exec(one)?.[1], name = /^event: (.*)$/m.exec(one)?.[1]; if (id) this.last = id; if (data === undefined) continue; if (name === 'reset') net.resets++; if (name === 'all') net.alls++; const event = { data, lastEventId: this.last }; if (name) this.own.get(name)?.(event); else this.onmessage?.(event) } }
    }
    close() { this.readyState = 2; void this.reader?.cancel() }
  }
  vi.stubGlobal('location', { protocol: 'http:', hash, origin: AT, pathname: '/' })
  vi.stubGlobal('EventSource', Stream)
  vi.stubGlobal('fetch', (path: string, how: RequestInit = {}) => { if (path.startsWith('/api/boot')) net.boots++; return net.gate(path, how, () => ask(os, who, path, { ...(how.method ? { method: how.method } : {}), ...(how.body ? { body: how.body } : {}), ...(how.headers ? { headers: how.headers } : {}) })) })
  const source = serverSource('/api', { who }, undefined, onDemand), box = await Box.open(source, () => { throw new Error('It is there already') })
  const heard: string[] = []
  ends.push(source.follow!((step) => { heard.push(...step.map((one) => `${one.of}/${one.item}`)); box.hear(step) }, (held, posted) => box.again(held, posted)))
  return { box, net, source, heard }
}
const rights = async (os: Served, who: string, role: string) => { os.box.patch('person', who, { roles: [role] }); await os.box.settled() }
const written = async (keep: ReturnType<typeof sqliteKeep>, item: string) => (await keep.since(0, 50_000)).filter((one) => one.item === item)
const ids = (box: Box, of: Kind = 'order') => box.all(of).map((one) => one.id).sort()

describe('what the server says', () => {
  it('sends `reset` and nothing of the business to whoever is too far behind, says no number, or sees other things now', async () => {
    const { os, keep } = await house(), from = keep.big!.logN()
    expect((await firstWord(os, 'bob', '/api/follow?paged=1')).text).toMatch(/event: reset\ndata: 1/)
    for (let part = 0; part < 3; part++) { os.box.together(() => { for (let n = 0; n < 2_000; n++) os.box.put('order', order(`n${part}-${n}`, 'olga')) }); await os.box.settled() }
    const far = (await firstWord(os, 'bob', `/api/follow?paged=1&from=${from}`)).text
    expect(far).toContain('event: reset'); expect(far).not.toMatch(/event: all|theirs/)
    expect((await firstWord(os, 'bob', `/api/follow?paged=1&from=${keep.big!.logN() - 10}`)).text).not.toContain('reset')
    // A page from before this cannot be told so. It is not sent all of a large business, and it is not shown an empty one.
    expect((await firstWord(os, 'bob', '/api/follow')).status).toBe(409)
    const before = keep.big!.logN(); await rights(os, 'bob', 'narrow')
    expect((await firstWord(os, 'bob', `/api/follow?paged=1&from=${before}`)).text).toContain('event: reset')
  }, 60_000)
  it('still sends all of a little one to a page from before', async () => {
    const { os } = await house(); expect((await firstWord(os, 'bob', '/api/follow')).text).toContain('event: all')
  })
})

describe('what the page does', () => {
  it('takes what somebody may not see any more off their page, and lets the others go on', async () => {
    const { os } = await house(), bob = await page(os, 'bob')
    expect(ids(bob.box)).toEqual(['mine', 'theirs'])
    await rights(os, 'bob', 'narrow')
    await until(() => ids(bob.box).join() === 'mine', 'the other order leaves')
    expect(bob.net).toMatchObject({ resets: 1, alls: 0 }); expect(bob.box.one('order', 'theirs')).toBeUndefined()
    os.box.patch('order', 'mine', { who: 'after' }); await os.box.settled()
    await until(() => bob.box.one('order', 'mine')?.who === 'after', 'the stream goes on')
  })
  it('lets the line go when the page is put away, and hears what it missed when it is back', async () => {
    const on = new Map<string, (event: unknown) => void>()
    vi.stubGlobal('addEventListener', (type: string, run: (event: unknown) => void) => { on.set(type, run) })
    const { os } = await house(), { box } = await page(os, 'bob')
    on.get('pagehide')!({ persisted: true })
    os.box.patch('order', 'mine', { who: 'while away' }); await os.box.settled()
    await new Promise((done) => setTimeout(done, 100))
    expect(box.one('order', 'mine')!.who).not.toBe('while away')
    on.get('pageshow')!({ persisted: true })
    await until(() => box.one('order', 'mine')?.who === 'while away', 'what was missed')
  })
  it('keeps what is not sent yet through it, and sends it once', async () => {
    const { os, keep } = await house(), { box, net } = await page(os, 'bob')
    net.gate = (path, _how, go) => { if (path === '/api/changes') throw new Error('offline'); return go() }
    box.patch('order', 'mine', { who: 'typed' }); box.put('order', order('new', 'bob')); await box.settled()
    expect(box.unsaved).toBe(2)
    await rights(os, 'bob', 'narrow'); await until(() => !ids(box).includes('theirs'), 'reset')
    expect([box.one('order', 'mine')!.who, ids(box).join(), box.unsaved]).toEqual(['typed', 'mine,new', 2])
    net.gate = (_path, _how, go) => go(); box.retry(); await until(() => box.unsaved === 0, 'sent')
    expect(box.saving).toEqual({ state: 'saved' })
    expect(await written(keep, 'new')).toHaveLength(1); expect(os.box.one('order', 'mine')!.who).toBe('typed'); expect(box.one('order', 'mine')!.who).toBe('typed')
  })
  it('sends one again whose answer was lost on the way, and it stands once', async () => {
    const { os, keep } = await house(), { box, net } = await page(os, 'bob')
    net.gate = async (path, _how, go) => { const answer = await go(); if (path === '/api/changes') throw new Error('lost'); return answer }
    box.put('order', order('new', 'bob')); await box.settled(); expect(box.unsaved).toBe(1)
    await rights(os, 'bob', 'narrow'); await until(() => !ids(box).includes('theirs'), 'reset')
    net.gate = (_path, _how, go) => go(); box.retry(); await until(() => box.unsaved === 0, 'sent')
    expect(await written(keep, 'new')).toHaveLength(1); expect(ids(box)).toEqual(['mine', 'new'])
  })
  it.each([['at once', false], ['after the page has stopped waiting for it', true]])('shows one that got there while the page was being read again, %s', async (_when, long) => {
    const { os, keep } = await house(), { box, net } = await page(os, 'bob')
    let go!: () => void, read = false; const held = new Promise<void>((done) => { go = done })
    // Everything is read, and only then does it stand still: what is saved now is not in it.
    net.gate = async (path, _how, ask_) => { const answer = await ask_(); if (path.startsWith('/api/k/order')) { read = true; await held } return answer }
    await rights(os, 'bob', 'narrow'); await until(() => read, 'reading')
    box.patch('order', 'mine', { who: 'meanwhile' }); await until(() => os.box.one('order', 'mine')!.who === 'meanwhile', 'saved')
    if (long) await until(() => box.unsaved === 0, 'it stopped waiting')
    go(); await until(() => !ids(box).includes('theirs') && box.unsaved === 0, 'reset')
    await until(() => box.one('order', 'mine')!.who === 'meanwhile', 'still shown')
    expect(await written(keep, 'mine')).toHaveLength(2)
    os.box.patch('order', 'mine', { number: 'later' }); await os.box.settled(); await until(() => box.one('order', 'mine')!.number === 'later', 'goes on')
    expect(box.one('order', 'mine')!.who).toBe('meanwhile')
  }, 20_000)
  it('opens once more by itself when its cursor is over, with nothing typed lost and nothing sent twice', async () => {
    const { os, keep } = await house(), { box, net } = await page(os, 'bob'); let over = 0
    net.gate = async (path, _how, go) => { if (path === '/api/changes') throw new Error('offline'); if (path.startsWith('/api/k/order') && !over++) return new Response(JSON.stringify({ why: 'Invalid or expired cursor' }), { status: 400 }); return go() }
    box.patch('order', 'mine', { who: 'typed' }); box.put('order', order('new', 'bob')); await box.settled()
    await rights(os, 'bob', 'narrow'); await until(() => over > 0, 'refused')
    expect(box.one('order', 'mine')!.who).toBe('typed')
    await until(() => !ids(box).includes('theirs'), 'opened by itself'); expect(net.boots).toBeGreaterThan(2)
    expect([box.one('order', 'mine')!.who, box.unsaved]).toEqual(['typed', 2])
    net.gate = (_path, _how, go) => go(); box.retry(); await until(() => box.unsaved === 0, 'sent')
    expect(await written(keep, 'new')).toHaveLength(1); expect(box.one('order', 'mine')!.who).toBe('typed')
  }, 20_000)
  it('never blanks a list that is open, and leaves one that was not opened for later', async () => {
    const { os } = await house(); os.box.put('payment', { id: 'pay', order: 'mine', by: 'bob', at: 1, currency: 'VND', amount: 5, dir: 'in', for: 'part', way: 'cash' } as never); await os.box.settled()
    const { box, net, source } = await page(os, 'bob', { hash: '#/orders', onDemand: true })
    const look = async (of: Kind) => { for (;;) try { return ids(box, of) } catch (wait) { if (!(wait instanceof Promise)) throw wait; await wait } }
    expect(source.deferred).toBeDefined(); expect(await look('order')).toEqual(['mine', 'theirs'])
    const seen: string[] = []; net.gate = (path, _how, go) => { seen.push(path); return go() }
    let blank = 0; box.subscribe(() => { try { box.all('order') } catch { blank++ } })
    await rights(os, 'bob', 'narrow'); await until(() => ids(box).join() === 'mine', 'reset')
    expect(blank).toBe(0); expect(seen.some((path) => path.startsWith('/api/k/order'))).toBe(true); expect(seen.some((path) => path.startsWith('/api/k/payment'))).toBe(false)
    expect(() => box.all('payment')).toThrow(); expect(await look('payment')).toEqual(['pay'])
  })
})

describe('a list read in pages', () => {
  it('goes on as it was when somebody saves between two pages', async () => {
    const { os } = await house(20), { parts } = await (await ask(os, 'bob', '/api/boot?parts=1')).json() as { parts: string }
    let cursor: string | null = `${parts}:order:0`; const got: string[] = []
    for (let n = 0; cursor; n++) {
      const answer = await ask(os, 'bob', `/api/k/order?limit=5&cursor=${encodeURIComponent(cursor)}`), page = await answer.json() as { rows: { id: string; who: string }[]; nextCursor: string | null }
      expect(answer.status).toBe(200); got.push(...page.rows.map((one) => one.id)); expect(page.rows.every((one) => one.who === '')).toBe(true); cursor = page.nextCursor
      os.box.together(() => { os.box.put('order', order(`later${n}`, 'olga')); os.box.patch('order', 'x5', { who: 'changed' }); os.box.patch('person', 'cy', { name: `cy ${n}` }) }); await os.box.settled()
    }
    expect(got).toHaveLength(22); expect(got.some((id) => id.startsWith('later'))).toBe(false)
  })
})

describe('many openings at once', () => {
  const start = async (os: Served, who: string) => (await (await ask(os, who, '/api/boot?parts=1')).json()) as { parts: string; at: number }
  const rest = async (os: Served, who: string, parts: string) => { const one = await ask(os, who, `/api/parts?key=${parts}`); if (!one.ok) return 0; const list = await ask(os, who, `/api/k/order?limit=2000&cursor=${encodeURIComponent(`${parts}:order:0`)}`); return list.ok ? ((await list.json()) as { rows: unknown[] }).rows.length : 0 }
  it('lets forty people open together and finish', async () => {
    const { os } = await house(20), all = Array.from({ length: 40 }, (_, n) => `p${n}`), keys = await Promise.all(all.map((who) => start(os, who)))
    expect(await Promise.all(all.map((who, n) => rest(os, who, keys[n]!.parts)))).toEqual(all.map(() => 22))
  }, 30_000)
  it('lets nobody lose theirs because one person opens a hundred times', async () => {
    const { os } = await house(20), others = Array.from({ length: 10 }, (_, n) => `p${n}`), keys = await Promise.all(others.map((who) => start(os, who)))
    for (let n = 0; n < 100; n++) await start(os, 'bob')
    expect(await Promise.all(others.map((who, n) => rest(os, who, keys[n]!.parts)))).toEqual(others.map(() => 22))
  }, 30_000)
  it('holds sixteen where all is in memory, and lets go first of what is over', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000)
    try {
      const few = pages(), keys = Array.from({ length: 17 }, (_, n) => few.remember(`w${n}`, undefined, false, 1, {} as Held)), live = keys.filter((key, n) => few.find(key, `w${n}`, undefined, false))
      expect(live).toHaveLength(16); expect(live).not.toContain(keys[0])
      const some = pages(3), old = some.remember('a', undefined, false, 1, {} as Held); now.mockReturnValue(100_000)
      const busy = [1, 2].map(() => some.remember('b', undefined, false, 1, {} as Held)); now.mockReturnValue(130_000); some.remember('c', undefined, false, 1, {} as Held)
      expect(some.find(old, 'a', undefined, false)).toBeUndefined(); expect(busy.every((key) => some.find(key, 'b', undefined, false))).toBe(true)
    } finally { now.mockRestore() }
  })
})
