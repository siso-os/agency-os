// News, the half that goes out: what a feed is read as, which addresses are asked and which never, what the house says of itself (nothing), and
// that nobody is asked before an owner picks, nor under ZERO_EGRESS=1. The internet is played by one small server and a list of names.
import type { LookupAddress } from 'node:dns'
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { NewsPick } from '../workspace/src/briefingnews/kinds.ts'
import { feedAddress, SOURCES, SUBJECTS, wrongPick } from '../workspace/src/briefingnews/list.ts'
import { plain, readFeed, safeHref, timeOf } from '../workspace/src/briefingnews/read.ts'
import { EACH, EVERY, openNews } from '../workspace/src/briefingnews/round.ts'
import { isOn } from '../workspace/src/own/block.ts'
import { openReach, type Reach } from '../workspace/src/server/reach.ts'
import { zeroEgressReach } from '../workspace/src/server/egress.ts'
import { serve } from '../workspace/src/server/server.ts'
import { extensionsHere } from '../workspace/src/server/extensions-found.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const world = vi.hoisted(() => ({ port: 0, names: {} as Record<string, string[]>, went: [] as string[] }))
vi.mock('node:dns', async (real) => ({ ...await real<object>(), lookup: (name: string, _: unknown, done: (error: Error | null, all?: LookupAddress[]) => void) => { const all = world.names[name]; if (all) done(null, all.map((address) => ({ address, family: 4 }))); else done(new Error('ENOTFOUND')) } }))
// Both lines end at the server below; that the name was looked up, and passed, comes first, as it does for real.
const line = vi.hoisted(() => (http: typeof import('node:http')) => ((at: URL, how: import('node:http').RequestOptions, heard: (answer: import('node:http').IncomingMessage) => void) => {
  const { lookup, ...rest } = how, sent = http.request({ ...rest, host: '127.0.0.1', port: world.port, path: at.pathname, headers: { ...rest.headers as object, host: at.host } }, heard)
  if (/^[\d.]+$|^\[/.test(at.hostname)) return sent
  lookup!(at.hostname, { all: true }, (error) => { if (error) sent.destroy(error) }); if (!sent.destroyed) world.went.push(at.href)
  return sent
}))
vi.mock('node:https', async (real) => { const http = await vi.importActual<typeof import('node:http')>('node:http'); return { ...await real<object>(), request: line(http) } })
vi.mock('node:http', async (real) => { const http = await real<typeof import('node:http')>(); return { ...http, request: line(http) } })

const NOW = Date.UTC(2026, 11, 30, 12)
const item = (head: string, link: string, more = '') => `<item><title>${head}</title><link>${link}</link><pubDate>Wed, 30 Dec 2026 11:00:00 GMT</pubDate>${more}</item>`
const rss = (...items: string[]) => `<?xml version="1.0"?><rss version="2.0"><channel><title>A paper</title>${items.join('')}</channel></rss>`
let server: Server
const heard: IncomingHttpHeaders[] = []
beforeAll(async () => {
  const pages: Record<string, () => [number, Record<string, string>, (string | Buffer)?]> = {
    '/feed': () => [200, {}, rss(item('One', 'https://paper.example/1'), item('Two', 'https://paper.example/2'))], '/on': () => [302, { location: '/feed' }],
    '/down': () => [302, { location: 'http://paper.example/feed' }], '/in': () => [302, { location: 'https://127.0.0.1/secret' }], '/in-name': () => [301, { location: 'https://router.example/feed' }], '/round': () => [302, { location: '/round' }],
    '/bomb': () => [200, { 'content-encoding': 'gzip' }, gzipSync(Buffer.alloc(5_000_000))], '/page': () => [200, {}, '<!doctype html><title>No feed</title>'],
  }
  server = createServer((asked, answer) => { heard.push(asked.headers); const [status, lines, body] = pages[asked.url!]!(); answer.writeHead(status, lines); answer.end(body) })
  await new Promise<void>((up) => { server.listen(0, '127.0.0.1', up) }); world.port = (server.address() as AddressInfo).port
  world.names = { 'paper.example': ['93.184.215.14'], 'router.example': ['192.168.1.1'], 'both.example': ['93.184.215.14', '10.0.0.4'] }
})
afterAll(() => { server.close() })
beforeEach(() => { world.went.length = 0; heard.length = 0 })

const own = (...urls: string[]): NewsPick => ({ id: 'house', picks: [], off: [], own: urls.map((url, n) => ({ id: `own-feed${n}`, url })), by: 'ann', at: 1 })
const start = (pick?: NewsPick, { zero = false, on = true, reach = openReach() }: { zero?: boolean; on?: boolean; reach?: Reach } = {}) => {
  const held = bare({ name: 'Secret House Ltd' }, { id: 'ann', name: 'Ann Private' }), state = { zero }
  const box = new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, places: on ? ['+briefingnews'] : [] }], ...(pick ? { newspick: [pick] } : {}) })
  return { box, state, look: openNews({ box, reach, inTurn: (run) => run(), zero: () => state.zero }) }
}
const wentOf = (box: Box) => box.one('newsgot', 'house')?.went ?? {}

describe('reading a feed', () => {
  it('keeps plain words, a time and one address, and no mark or picture of the feed', () => {
    const got = readFeed(rss(item('<![CDATA[Rents &amp; <b>rates</b> <script>steal()</script>rise]]>', 'https://paper.example/1', '<description><![CDATA[<a href="https://x.example"><img src="https://x.example/p.jpg" onerror="x()"></a></br>Half a line.<style>p{}</style> More &#8211; here.]]></description><content:encoded>The whole article</content:encoded>')), { now: NOW })!
    expect(got).toEqual({ name: 'A paper', stories: [{ head: 'Rents & rates rise', text: 'Half a line. More – here.', href: 'https://paper.example/1', at: NOW - 3_600_000 }] })
  })
  it('reads Atom and RSS 1.0, and takes the way to the page, not to the feed', () => {
    expect(readFeed('<feed xmlns="http://www.w3.org/2005/Atom"><title>T</title><entry><author><name>N</name></author><title type="html">A &amp;amp; B</title><link rel="self" href="https://a.example/self"/><link rel="alternate" href="/one?a=1&amp;b=2"/><updated>2026-12-30T10:00:00Z</updated><published>2026-12-30T09:00:00+07:00</published><summary type="html">&lt;p&gt;Short&lt;/p&gt;</summary><content>Long</content></entry></feed>', { base: 'https://a.example/feed', now: NOW })!.stories).toEqual([{ head: 'A & B', text: 'Short', href: 'https://a.example/one?a=1&b=2', at: Date.UTC(2026, 11, 30, 2) }])
    expect(readFeed('<rdf:RDF><channel><title>T</title></channel><item><title>R</title><link>https://a.example/r</link><dc:date>2026-12-30T01:00:00Z</dc:date></item></rdf:RDF>', { now: NOW })!.stories).toEqual([{ head: 'R', href: 'https://a.example/r', at: Date.UTC(2026, 11, 30, 1) }])
  })
  it('opens only pages of the web', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'https://me:pw@a.example/', ' java\nscript:alert(1)', 'vbscript:x']) { expect(safeHref(bad), bad).toBeUndefined(); expect(readFeed(rss(item('H', bad)), { now: NOW })!.stories[0], bad).not.toHaveProperty('href') }
    expect(safeHref('http://a.example/x')).toBe('http://a.example/x')
  })
  it('cuts what is long, drops signs that turn words round, and never grows', () => {
    expect(plain(`${'word '.repeat(200)}`, 280).length).toBeLessThanOrEqual(281); expect(plain('a\u202eb\u0000c', 50)).toBe('a b c')
    const bomb = `<!DOCTYPE x [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;">]>${rss(item('&b;&b;', 'https://a.example'))}`; expect(readFeed(bomb, { now: NOW })!.stories[0]!.head).toBe('&b;&b;')
    const began = performance.now()
    for (const nasty of [`<rss>${'<item>'.repeat(300_000)}`, `<rss><item><title>${'<'.repeat(1_900_000)}`, `<rss><item><description>${'&lt;script'.repeat(180_000)}</description></item>`, `<rss>${'<!--'.repeat(400_000)}`, `<rss><item><title>${'<![CDATA['.repeat(200_000)}`]) readFeed(nasty, { now: NOW })
    expect(performance.now() - began).toBeLessThan(3000)
  })
  it('is no feed when it is a page, and shows no story without a headline', () => {
    expect(readFeed('<!doctype html><html><title>x</title></html>')).toBeNull(); expect(readFeed(rss('<item><link>https://a.example</link></item>'))!.stories).toEqual([])
  })
  it('reads the times that feeds write, and guesses none', () => {
    const at = Date.UTC(2026, 11, 30, 13, 24)
    for (const [said, zone] of [['Wed, 30 Dec 2026 20:24:00 +0700'], ['Wed, 30 Dec 26 20:24:00 +0700'], ['30 Dec 2026 13:24 GMT'], ['Wed, 30 Dec 2026 08:24:00 EST'], ['2026-12-30T20:24:00+07:00'], ['12/30/2026 8:24:00 PM', 420]] as [string, number?][]) expect(timeOf(said, zone), said).toBe(at)
    for (const none of ['12/30/2026 8:24:00 PM', '2026-12-30T20:24:00', 'yesterday', '', '45 Dec 2026 10:00 GMT', 'Wed, 30 Foo 2026 10:00:00 GMT']) expect(timeOf(none), none).toBeUndefined()
    // A day that has not come is no time to show.
    expect(readFeed(rss('<item><title>H</title><pubDate>Fri, 01 Jan 2100 00:00:00 GMT</pubDate></item>'), { now: NOW })!.stories[0]).toEqual({ head: 'H' })
  })
})

describe('which addresses are asked', () => {
  it('takes https and nothing that leads inside, as it is typed', () => {
    expect(feedAddress(' paper.example/feed ')).toBe('https://paper.example/feed')
    for (const bad of ['', 'http://paper.example/feed', 'feed://paper.example', 'https://localhost/feed', 'https://127.0.0.1/feed', 'https://[::1]/feed', 'https://2130706433/', 'https://paper.example:8080/', 'https://me:pw@paper.example/', 'javascript:alert(1)']) expect(feedAddress(bad), bad).toBeNull()
  })
  it('looks at every name and every turn: inside, unsealed, round and round, too large, no feed', async () => {
    const cases: [string, string][] = [['https://router.example/feed', 'inside'], ['https://both.example/feed', 'inside'], ['https://paper.example/in', 'inside'], ['https://paper.example/in-name', 'inside'], ['https://paper.example/down', 'address'], ['https://paper.example/round', 'gone'], ['https://paper.example/bomb', 'large'], ['https://paper.example/page', 'feed'], ['https://nobody.example/feed', 'gone']]
    const { box, look } = start(own(...cases.map(([url]) => url))); await look(NOW)
    expect(Object.values(wentOf(box)).length).toBe(cases.length); cases.forEach(([url, why], n) => expect(wentOf(box)[`own-feed${n}`], url).toEqual({ at: NOW, wrong: why }))
    expect(world.went.filter((one) => !one.startsWith('https://paper.example/'))).toEqual([]); expect(box.all('newsstory')).toEqual([])
  })
  it('follows a turn that stays sealed and outside, and says nothing of the house', async () => {
    const { box, look } = start(own('https://paper.example/on')); await look(NOW)
    expect(box.all('newsstory').map((one) => one.head).sort()).toEqual(['One', 'Two']); expect(wentOf(box)['own-feed0']).toEqual({ at: NOW, good: NOW, name: 'A paper' })
    expect(heard.length).toBe(2); for (const one of heard) { expect(Object.keys(one).sort()).toEqual(['accept', 'accept-encoding', 'accept-language', 'connection', 'host', 'user-agent']); expect(JSON.stringify(one)).not.toMatch(/secret|house|ann|private/i) }
  })
  it('refuses a choice a page should not send', () => {
    const good = { ...own('https://paper.example/feed'), picks: ['en-business'] }; expect(wrongPick(good)).toBeNull()
    for (const bad of [{ ...good, id: 'x' }, { ...good, picks: ['nope'] }, own('http://paper.example/feed'), own('https://10.0.0.1/feed'), own(...Array.from({ length: 13 }, (_, n) => `https://paper.example/${n}`)), { ...good, own: [{ id: 'en-business-npr', url: 'https://paper.example/feed' }] }]) expect(wrongPick(bad)).toBe('unfit')
  })
  it('has ready lists for both, each source once, all https', () => {
    expect(new Set(SOURCES.map((one) => one.id)).size).toBe(SOURCES.length); for (const one of SOURCES) expect(feedAddress(one.url), one.url).toBe(one.url)
    for (const one of SUBJECTS) expect(SOURCES.some((each) => each.subject === one.id), one.id).toBe(true); expect(new Set(SUBJECTS.map((one) => one.list))).toEqual(new Set(['en', 'vi']))
  })
})

describe('when it asks', () => {
  const answers = (feed: () => string) => vi.fn(async (address: string) => ({ bytes: new TextEncoder().encode(feed()), type: '', at: address }))
  it('asks nobody before something is picked, for a made-up choice, or with the page off', async () => {
    const reach = answers(() => rss(item('One', 'https://a.example/1')))
    for (const one of [start(undefined, { reach }), start({ ...own('https://paper.example/feed'), sample: true }, { reach }), start(own('https://paper.example/feed'), { reach, on: false }), start({ ...own('https://paper.example/feed'), off: ['own-feed0'] }, { reach })]) expect(await one.look(NOW)).toBe(0)
    expect(reach).not.toHaveBeenCalled()
  })
  it('asks twice an hour, at once when asked, and keeps what came when a source is silent', async () => {
    let up = true; const reach = vi.fn(async (address: string) => { if (!up) throw new Error('down'); return { bytes: new TextEncoder().encode(rss(item('One', 'https://a.example/1'))), type: '', at: address } }), { box, look } = start(own('https://paper.example/feed'), { reach })
    expect(await look(NOW)).toBe(1); expect(await look(NOW + EVERY - 1)).toBe(0)
    up = false; expect(await look(NOW + EVERY)).toBe(1); expect(wentOf(box)['own-feed0']).toEqual({ at: NOW + EVERY, good: NOW, name: 'A paper', wrong: 'gone' }); expect(box.all('newsstory')).toHaveLength(1)
    up = true; box.patch('newspick', 'house', { ask: NOW + EVERY + 90_000 }); expect(await look(NOW + EVERY + 90_000)).toBe(1); expect(wentOf(box)['own-feed0']).not.toHaveProperty('wrong')
    expect(reach.mock.calls[0]).toEqual(['https://paper.example/feed', 2_000_000, { sealed: true }])
  })
  it('keeps the newest few, writes only what is new, and lets go of what is no longer picked', async () => {
    const many = Array.from({ length: 40 }, (_, n) => item(`Story ${n}`, `https://a.example/${n}`)), { box, look } = start(own('https://paper.example/feed'), { reach: answers(() => rss(...many)) }); await look(NOW)
    expect(box.all('newsstory')).toHaveLength(EACH); const before = box.all('newsstory')[0]; await look(NOW + EVERY); expect(box.all('newsstory')[0]).toBe(before)
    box.patch('newspick', 'house', { own: [] }); await look(NOW + EVERY + 1); expect(box.all('newsstory')).toEqual([]); expect(wentOf(box)).toEqual({})
  })
  it('under ZERO_EGRESS=1 asks nobody and the page is on no list; after it the page is back as it was', async () => {
    const reach = answers(() => rss()), one = start(own('https://paper.example/feed'), { zero: true, reach }), house = () => one.box.one('house', 'house')!
    expect(await one.look(NOW)).toBe(0); expect(reach).not.toHaveBeenCalled(); expect(house().places).toEqual([]); expect(isOn(house(), 'briefingnews')).toBe(false)
    one.box.patch('house', 'house', { places: ['+briefingnews'] }); expect(isOn(house(), 'briefingnews')).toBe(false); await one.look(NOW); expect(house().places).toEqual([])
    one.state.zero = false; await one.look(NOW); expect(house().places).toEqual(['+briefingnews']); expect(house().shut).toBeUndefined(); expect(reach).toHaveBeenCalledTimes(1)
    await expect(zeroEgressReach(openReach(), () => '1')('https://paper.example/feed')).rejects.toThrow('ZERO_EGRESS')
  })
  it('the whole server under ZERO_EGRESS=1 never reaches out for it', async () => {
    const data = mkdtempSync(join(process.env.NEWS_TMP ?? tmpdir(), 'os-news-')), reach = answers(() => rss()), held = bare({ name: 'Local House' }, { id: 'ann', name: 'Ann' })
    const os = await serve({ extensions: extensionsHere(), keep: sqliteKeep(data), first: () => ({ ...held, house: [{ ...held.house![0]!, places: ['+briefingnews'] }], newspick: [own('https://paper.example/feed')] }), reach, env: (name) => (name === 'ZERO_EGRESS' ? '1' : undefined) })
    try {
      const AT = 'http://team.test', token = (await os.link('ann')).split('/').at(-1)!, door = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT, 'content-type': 'application/json' }, body: JSON.stringify({ link: token }) }), '192.0.2.10'), cookie = door.headers.get('set-cookie')!.split(';')[0]!
      await vi.waitFor(async () => { const all = await (await os.fetch(new Request(`${AT}/api/all`, { headers: { cookie } }), '192.0.2.10')).text(); expect(all).toContain('"shut":{"briefingnews":true}') }, { timeout: 8000 })
      expect(reach).not.toHaveBeenCalled()
    } finally { await os.close(); rmSync(data, { recursive: true, force: true }) }
  }, 20_000)
})
