// A bank that reports itself: only whoever holds the key is heard, only for a few minutes, and what was said twice stands there once.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { bringIn } from '../workspace/src/bank/books.ts'
import { centsIn, checkSign, isOf, landing, nameOfLine, patience, quietFor, readKnock, sign, WINDOW, type FedLine, type FeedKind } from '../workspace/src/bank/feed.ts'
import { whole } from '../workspace/src/bank/sheet.ts'
import type { Bill, Held, Person } from '../workspace/src/base/model.ts'
import { openBankFeeds } from '../workspace/src/server/bank-feed.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const bytes = (value: unknown) => new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value)), KEY = 'k'.repeat(40), NOW = Date.parse('2026-03-10T09:00:00Z')
const heads = async (kind: FeedKind, body: Uint8Array, at = NOW, key = KEY) => new Headers(await sign(kind, key, body, at))
const PAID = { id: 92704, gateway: 'BANK', transactionDate: '2026-03-10 14:02:37', accountNumber: '0123499999', code: null, content: 'KH chuyen tien', transferType: 'in', transferAmount: 2277000, accumulated: 19077000, subAccount: null, referenceCode: 'MBVCB.3278907687', description: '' }
describe('who is heard', () => {
  it('is whoever signed these very bytes a moment ago', async () => {
    for (const kind of ['plain', 'sepay'] as const) {
      const raw = bytes({ lines: [] }), good = await heads(kind, raw)
      expect(await checkSign(kind, KEY, good, raw, NOW)).toBeNull(); expect(await checkSign(kind, KEY, good, raw, NOW + WINDOW)).toBeNull(); expect(await checkSign(kind, KEY, good, raw, NOW - WINDOW)).toBeNull()
      expect(await checkSign(kind, KEY, good, raw, NOW + WINDOW + 1000)).toBe('late'); expect(await checkSign(kind, KEY, good, raw, NOW - WINDOW - 1000)).toBe('late')
      expect(await checkSign(kind, KEY, good, bytes({ lines: [1] }), NOW)).toBe('sign'); expect(await checkSign(kind, 'z'.repeat(40), good, raw, NOW)).toBe('sign'); expect(await checkSign(kind, KEY, new Headers(), raw, NOW)).toBe('sign'); expect(await checkSign(kind, 'short', await heads(kind, raw, NOW, 'short'), raw, NOW)).toBe('sign')
    }
  })
  it('cannot give an old message a new time', async () => { const raw = bytes({ lines: [] }), old = await heads('plain', raw, NOW - 10 * WINDOW); old.set('x-bank-time', String(NOW / 1000)); expect(await checkSign('plain', KEY, old, raw, NOW)).toBe('sign') })
  it('signs the way the provider writes it down', async () => { const raw = bytes('{"id":1}'), head = await sign('sepay', KEY, raw, NOW); expect(head['x-sepay-timestamp']).toBe('1773133200'); expect(head['x-sepay-signature']).toMatch(/^sha256=[0-9a-f]{64}$/) })
})
describe('what is read', () => {
  it('reads the provider: in and out, its number, its account', () => {
    expect(readKnock('sepay', bytes(PAID), 'VND')).toEqual({ account: '0123499999', lines: [{ mark: 'MBVCB.3278907687', on: '2026-03-10', cents: 2277000, words: 'KH chuyen tien' }] })
    expect(readKnock('sepay', bytes({ ...PAID, transferType: 'out', referenceCode: '', code: 'DH12' }), 'VND')).toMatchObject({ lines: [{ mark: '92704', cents: -2277000, words: 'KH chuyen tien DH12' }] })
    for (const wrong of [{ id: 'x' }, { transferAmount: -5 }, { transferAmount: 0 }, { transferAmount: 1.5 }, { transferType: 'both' }, { transactionDate: '2026-02-30 10:00:00' }, { accountNumber: '' }]) expect(readKnock('sepay', bytes({ ...PAID, ...wrong }), 'VND'), JSON.stringify(wrong)).toBe('read')
  })
  it('reads ours, exactly or not at all', () => {
    expect(readKnock('plain', bytes({ account: '1', lines: [{ id: 'a', day: '2026-03-10', amount: '-12.50', words: 'RENT\u0000  MARCH', who: 'House' }], balance: { day: '2026-03-10', amount: '100' } }), 'EUR')).toEqual({ account: '1', lines: [{ mark: 'a', on: '2026-03-10', cents: -1250, words: 'RENT MARCH', who: 'House' }], closes: { on: '2026-03-10', cents: 10000 } })
    for (const wrong of ['{', '[]', { lines: 'x' }, { lines: [{ day: '2026-03-10', amount: '12.505', words: '' }] }, { lines: [{ day: '10/03/2026', amount: '1', words: '' }] }, { lines: [{ day: '2026-03-10', amount: '1', nth: 0 }] }, { lines: Array(501).fill({ day: '2026-03-10', amount: '1' }) }]) expect(readKnock('plain', bytes(wrong), 'EUR')).toBe('read')
    expect(readKnock('plain', bytes({ lines: [{ day: '2026-03-10', amount: '1', currency: 'USD' }] }), 'EUR')).toBe('currency')
    expect([centsIn('12.5', 'EUR'), centsIn('1000', 'VND'), centsIn('1000.00', 'VND'), centsIn('1000.5', 'VND'), centsIn(12.5, 'EUR'), centsIn(12, 'EUR'), centsIn('1e3', 'EUR'), centsIn('99999999999999', 'EUR')]).toEqual([1250, 1000, 1000, undefined, undefined, 1200, undefined, undefined])
  })
  it('knows its own account', () => { expect(isOf({ number: '12-34-56 00912837' }, '00912837')).toBe(true); expect(isOf({ number: '00912837' }, '00912838')).toBe(false); expect(isOf({}, '00912838')).toBe(false); expect(isOf({ number: '12345' }, '45')).toBe(false) })
})
describe('what is new', () => {
  const line = (more: Partial<FedLine> = {}): FedLine => ({ on: '2026-03-10', cents: 5000, words: 'ROSA WEBER', ...more }), had = (id: string, more: object = {}) => ({ id, on: '2026-03-10', cents: 5000, words: 'ROSA WEBER', ...more })
  it('is a line whose number is not there', () => { const one = line({ mark: 'a' }); expect(landing([one], [had('1', { fed: nameOfLine(one) })], () => 'feed').fresh).toEqual([]); expect(landing([line({ mark: 'b' })], [had('1', { fed: nameOfLine(one) })], () => 'feed').fresh).toHaveLength(1); expect(landing([one, one], [], () => 'feed').fresh).toHaveLength(1) })
  it('is, without a number, one more of the same', () => { expect(landing([line({ nth: 1 }), line({ nth: 2 })], [had('1', { fed: nameOfLine(line({ nth: 1 })) })], () => 'feed').fresh).toEqual([line({ nth: 2 })]) })
  it('is none that a file brought, and each of those answers once', () => {
    const file = [had('1'), had('2')], first = landing([line({ mark: 'a' })], file, () => 'csv'); expect(first).toMatchObject({ fresh: [], known: 1 }); expect(first.claims).toEqual([{ id: '1', fed: '#a 5000' }])
    const then = file.map((one) => (one.id === '1' ? { ...one, fed: '#a 5000' } : one)), second = landing([line({ mark: 'b' })], then, () => 'csv'); expect(second.claims).toEqual([{ id: '2', fed: '#b 5000' }])
    expect(landing([line({ mark: 'c' })], then.map((one) => ({ ...one, fed: (one as { fed?: string }).fed ?? '#b 5000' })), () => 'csv').fresh).toHaveLength(1)
  })
  it('is another one when only the sum is the same', () => { expect(landing([line({ mark: 'a', words: 'PETER HOLM' })], [had('1')], () => 'csv').fresh).toHaveLength(1) })
})
describe('when it is quiet', () => {
  const DAY = 86_400_000, days = (...all: number[]) => all.map((one) => NOW + one * DAY)
  it('waits as long as it ever was quiet, and half of that more', () => {
    const work = days(0, 1, 2, 3, 4, 7, 8, 9, 10, 11); expect(patience(work)).toBe(4.5 * DAY); expect(quietFor(work, NOW + 14 * DAY)).toBeUndefined(); expect(quietFor(work, NOW + 16 * DAY)).toBe(5 * DAY)
    expect(quietFor(days(0), NOW + 3 * DAY)).toBeUndefined(); expect(quietFor(days(0), NOW + 5 * DAY)).toBe(5 * DAY); expect(quietFor([], NOW)).toBeUndefined()
    expect(patience(Array.from({ length: 60 }, (_, n) => NOW + n * DAY / 4))).toBe(26 * 3_600_000)
  })
})

const AT = 'http://team.test', opened: { os: Served; folder: string }[] = []
afterEach(async () => { for (const { os, folder } of opened.splice(0)) { await os.close().catch(() => {}); rmSync(folder, { recursive: true, force: true }) } })
async function open(more: { alone?: true; seal?: string | null } = {}, folder = mkdtempSync(join(tmpdir(), 'feed-'))) {
  const base = { by: 'ann', at: 1 }, held = bare({ name: 'Team', currency: 'EUR', lang: 'en', zone: 'UTC' }, { id: 'ann', name: 'Ann' }), bill: Bill = { ...base, id: 'b1', way: 'in', number: 'INV-0412', who: 'Rosa Weber', lines: [{ id: 'l', words: 'Work', count: 1, price: 5000 }], tax: '0', currency: 'EUR', sent: '2026-03-01', due: '2026-03-15', state: 'sent' }
  const os = await serve({ keep: sqliteKeep(folder), ...(more.seal === null ? {} : { seal: more.seal ?? 's'.repeat(44) }), who: (request) => request.headers.get('x-who'), first: () => ({ ...held, person: [...held.person!, { ...held.person![0]!, id: 'bob', access: 'member' } as Person], bill: [bill], account: [{ ...base, id: 'main', name: 'Current', number: 'DE12 0091 2837', currency: 'EUR', ...(more.alone ? { alone: true } : {}) }, { ...base, id: 'other', name: 'Other', number: '777788889999', currency: 'EUR' }] }) as unknown as Held })
  opened.push({ os, folder })
  const api = (who: string, method: string, path: string, body?: unknown) => os.fetch(new Request(`${AT}/api${path}`, { method, headers: { 'x-who': who, 'content-type': 'application/json', origin: AT }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), '10.0.0.1')
  const make = async (kind: FeedKind = 'plain') => (await (await api('ann', 'POST', '/bank-feeds', { account: 'main', kind })).json()) as { feed: { id: string; path: string }; key: string }
  const say = async (at: { feed: { path: string }; key: string }, body: unknown, { kind = 'plain' as FeedKind, now = Date.now(), key = at.key } = {}) => { const raw = bytes(body), got = await os.fetch(new Request(AT + at.feed.path, { method: 'POST', headers: { ...(await sign(kind, key, raw, now)) }, body: raw }), '10.0.0.7'); return { status: got.status, said: await got.json() as { new?: number; why?: string } } }
  return { os, api, make, say, folder, lines: () => os.box.all('entry') }
}
const today = () => new Date().toISOString().slice(0, 10), one = (more: object = {}) => ({ account: 'DE1200912837', lines: [{ id: 'T-1', day: today(), amount: '50.00', words: 'ROSA WEBER INV-0412', who: 'Rosa Weber', ...more }] })
describe('at the door', () => {
  it('writes a line once, however often and however fast it is said, and pays no bill by itself', async () => {
    const { os, make, say, lines } = await open(), at = await make(), all = await Promise.all([say(at, one()), say(at, one()), say(at, one())])
    expect(all.map((each) => each.status)).toEqual([201, 201, 201]); expect(all.map((each) => each.said.new).sort()).toEqual([0, 0, 1]); expect(lines()).toHaveLength(1)
    expect(lines()[0]).toMatchObject({ account: 'main', cents: 5000, mark: 'T-1', by: 'ann' }); expect(lines()[0]!.did).toBeUndefined(); expect(os.box.one('bill', 'b1')!.state).toBe('sent')
    expect(os.box.all('statement')).toMatchObject([{ format: 'feed', many: 1 }]); await say(at, one({ id: 'T-2', amount: '7' })); expect(os.box.all('statement')).toMatchObject([{ many: 2 }])
  })
  it('keeps the first signed delivery when the provider retries or changes its amount', async () => {
    const { os, make, say, lines } = await open({ alone: true }), at = await make()
    await Promise.all([say(at, one()), say(at, one())])
    expect((await say(at, one({ amount: '51.00' }))).said.new).toBe(0)
    expect(lines()).toMatchObject([{ did: { by: 'system:bank_feed' } }])
    expect(os.box.all('payment')).toHaveLength(1)
  })
  it('books what is sure where the owner said so before', async () => { const { os, make, say, lines } = await open({ alone: true }), at = await make(); await say(at, one()); expect(lines()[0]!.did).toMatchObject({ alone: true }); expect(os.box.one('bill', 'b1')!.state).toBe('paid'); await say(at, one({ id: 'T-9', words: 'SOMETHING ELSE', who: '', amount: '3.33' })); expect(lines().find((each) => each.mark === 'T-9')!.did).toBeUndefined() })
  it('adds nothing when a file says the same, before it or after it', async () => {
    const { os, make, say, lines } = await open(), at = await make(), account = os.box.one('account', 'main')!, sheet = (on: string, words: string, mark?: string) => whole({ format: 'csv', currency: 'EUR', lines: [{ on, cents: 5000, words, ...(mark ? { mark } : {}) }], left: [] } as never)
    await say(at, one()); bringIn(os.box, account, sheet(today(), 'Weber Rosa / INV-0412'), 'march.csv'); await os.box.settled(); expect(lines()).toHaveLength(1)
    bringIn(os.box, account, sheet(new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), 'other words', 'T-1'), 'april.csv'); await os.box.settled(); expect(lines()).toHaveLength(1)
    bringIn(os.box, account, whole({ format: 'csv', currency: 'EUR', lines: [{ on: today(), cents: -900, words: 'COFFEE BEANS' }], left: [] } as never), 'x.csv'); await os.box.settled(); expect(lines()).toHaveLength(2)
    expect((await say(at, one({ id: 'T-7', amount: '-9', words: 'Card coffee beans', who: '' }))).said.new).toBe(0); expect((await say(at, one({ id: 'T-8', amount: '-9', words: 'Card coffee beans', who: '' }))).said.new).toBe(1); expect(lines()).toHaveLength(3)
  })
  it('turns away a wrong key, an old message, another account and what is too long, and writes none of it', async () => {
    const { os, api, make, say, lines } = await open(), at = await make()
    expect((await say(at, one(), { key: 'x'.repeat(43) })).status).toBe(401); expect((await say(at, one(), { now: Date.now() - 400_000 })).status).toBe(401); expect((await say(at, { ...one(), account: '777788889999' })).said).toMatchObject({ why: 'account' }); expect((await say(at, 'no')).status).toBe(422); expect((await say(at, { lines: [], pad: 'x'.repeat(300_000) })).status).toBe(413)
    expect((await say({ ...at, feed: { path: '/in/bank/aaaaaaaaaaaaaaaaaaaaaaaa' } }, one())).status).toBe(404); expect((await os.fetch(new Request(AT + at.feed.path), '10.0.0.7')).status).toBe(405); expect(lines()).toHaveLength(0)
    const { all } = await (await api('ann', 'GET', '/bank-feeds')).json() as { all: { wrong?: { why: string } }[] }; expect(all[0]!.wrong).toMatchObject({ why: 'read' }); expect((await say(at, one())).status).toBe(201)
  })
  it('shows its key once, keeps it sealed, and a new one ends the old', async () => {
    const { api, make, say, folder, os, lines } = await open(), at = await make(), listed = await (await api('ann', 'GET', '/bank-feeds')).text(); expect(at.key.length).toBeGreaterThan(40); expect(listed).not.toContain(at.key); expect(listed).toContain(at.feed.path)
    const run = new Map<string, string>(); for (const [key, text] of await sqliteKeep(folder).secrets.list('bank/feed/')) run.set(key, text); expect([...run.values()].join()).not.toContain(at.key)
    const next = await make('sepay'); expect((await say(at, one())).status).toBe(404); expect((await say(next, { ...PAID, accountNumber: '00912837', transferAmount: 50, transactionDate: `${today()} 08:00:00` }, { kind: 'sepay' })).status).toBe(201); expect(lines()).toMatchObject([{ cents: 5000, mark: 'MBVCB.3278907687' }])
    await os.close(); const again = await open({}, folder); expect((await again.say(next, { ...PAID, accountNumber: '00912837', transferAmount: 50, transactionDate: `${today()} 08:00:00` }, { kind: 'sepay' })).said.new).toBe(0)
  })
  it('is the owner\'s to open, and needs a server that can seal', async () => { const { api } = await open(); for (const [method, path] of [['GET', '/bank-feeds'], ['POST', '/bank-feeds']] as const) expect((await api('bob', method, path, method === 'POST' ? { account: 'main', kind: 'plain' } : undefined)).status).toBe(403); expect((await (await open({ seal: null })).api('ann', 'POST', '/bank-feeds', { account: 'main', kind: 'plain' })).status).toBe(503) })
  it('sends a line to try it all the way, and writes nothing', async () => { const { api, make, lines } = await open(); for (const kind of ['plain', 'sepay'] as const) { const { feed } = await make(kind); expect(await (await api('ann', 'POST', `/bank-feeds/${feed.id}/try`, {})).json()).toMatchObject({ ok: true, line: { words: 'TEST' } }) } expect(lines()).toHaveLength(0) })
})
it('tells the watch when it has been quiet for too long', async () => {
  const kept = new Map<string, string>(), account = { id: 'main', name: 'Current', currency: 'EUR' }, box = { all: () => [], one: (of: string) => (of === 'account' ? account : undefined) } as never
  kept.set('bank/feed/x', JSON.stringify({ id: 'x', account: 'main', kind: 'plain', by: 'ann', at: 1, key: 'v1:', came: [NOW], many: 1 }))
  const banks = await openBankFeeds({ keep: { secrets: { list: async () => [...kept], get: async () => null, put: async () => {}, take: async () => {} } } as never, box, seal: { ready: true } as never, inTurn: (run) => run(), body: async () => null, say: (en) => en })
  expect(banks.quiet(NOW + 86_400_000).size).toBe(0); const late = banks.quiet(NOW + 5 * 86_400_000); expect([...late]).toMatchObject([['feed.x', { kind: 'arrive', page: 'money/bank/feed', since: NOW }]])
})
