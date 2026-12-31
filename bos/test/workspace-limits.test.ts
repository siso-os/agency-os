// The limits of the doors nobody signs in at, and the chat of the website: a server that was started again still knows who had too much, a
// message sent twice is one, and a number somebody typed opens nothing.
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { sample } from '../workspace/src/sample.ts'
import { doors } from '../workspace/src/server/doors.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { limits } from '../workspace/src/server/limits.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const AT = 'http://quay.test', folders: string[] = [], opened: Served[] = []
afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const folder = () => { const one = mkdtempSync(join(tmpdir(), 'os-limits-')); folders.push(one); return one }
const start = async (data: string) => { const keep = sqliteKeep(data); await keep.secrets.put('wire/web', '{}'); const os = await serve({ keep, first: () => ({ ...sample(), deed: [], rule: [] }) }); opened.push(os); return os }
const stop = async (os: Served) => { opened.splice(opened.indexOf(os), 1); await os.close() }
const visitor = () => randomBytes(32).toString('base64url')
const chat = async (os: Served, who: string, body: object, from = '192.0.2.8') => { const got = await os.fetch(new Request(`${AT}/in/web`, { method: 'POST', headers: { 'x-visitor': who }, body: JSON.stringify(body) }), from); return { status: got.status, said: await got.json() as { turn?: { id: string; words: string }; why?: string } } }
const reads = async (os: Served, who: string) => (await os.fetch(new Request(`${AT}/in/web`, { headers: { 'x-visitor': who } }), '192.0.2.9')).text()
const sample_ = sample(), MINE = `/o/${sample_.thread!.find((one) => one.page)!.page!.key}`
const gate = (os: Served, last: string) => os.fetch(new Request(`${AT}${MINE}/in`, { method: 'POST', body: new URLSearchParams({ last }), headers: { origin: AT } }), '10.0.0.1').then((got) => got.status)

describe('a limit', () => {
  it('is still there when the server comes back, and gone when its time is over', async () => {
    const keep = sqliteKeep(folder()), one = limits(keep, 'x'), slow = one.slowed('a', 3, 60_000), now = Date.now(); await one.ready()
    expect([1, 2, 3, 4, 5].map(() => slow('me', now))).toEqual([false, false, false, true, true]); expect(slow('you', now)).toBe(false)
    const again = limits(keep, 'x'), after = again.slowed('a', 3, 60_000); await again.ready()
    expect(after('me', now + 1)).toBe(true); expect(after('you', now + 1)).toBe(false); expect(after('me', now + 60_001)).toBe(false)
    expect(JSON.stringify(await keep.secrets.list('limits/'))).not.toMatch(/"me"|\/me"|you/)
    // One that is over is thrown away the next time somebody reads them.
    await keep.secrets.put('limits/x/a/old', JSON.stringify({ n: 9, from: now - 120_000 })); const third = limits(keep, 'x'); third.slowed('a', 3, 60_000); await third.ready(); expect(await keep.secrets.get('limits/x/a/old')).toBeNull(); await keep.close()
  })
  it('knows which bookings came from whom until they are over', async () => {
    const keep = sqliteKeep(folder()), one = limits(keep, 'x'), had = one.ahead('v'); await one.ready(); had.add('me', 'v1', Date.now() + 60_000); had.add('me', 'v0', Date.now() - 1)
    const again = limits(keep, 'x'), has = again.ahead('v'); await again.ready(); expect([has.has('me', 'v1'), has.has('me', 'v0'), has.has('you', 'v1')]).toEqual([true, false, false]); await keep.close()
  })
  it('holds at the customer’s own page and in the chat after a restart', async () => {
    const data = folder(), os = await start(data), me = visitor()
    for (let n = 0; n < 6; n++) expect(await gate(os, '1111')).not.toBe(429)
    expect(await gate(os, '1111')).toBe(429)
    let sent = 0; for (; sent < 30; sent++) if ((await chat(os, me, { id: `abcdef1234${sent}`, words: `Hello ${sent}` })).status === 429) break
    expect(sent).toBe(20); await stop(os)
    const again = await start(data); expect(await gate(again, '1111')).toBe(429); expect((await chat(again, me, { id: 'abcdefafter', words: 'Me again' })).status).toBe(429); expect((await chat(again, visitor(), { id: 'abcdefother', words: 'Somebody else' }, '192.0.2.7')).status).toBe(200)
  })
  it('of wrong links does not begin anew either', async () => {
    const keep = sqliteKeep(folder()), here = { one: () => undefined, all: () => [] } as never, one = doors(keep, here, () => {}); for (let n = 0; n < 10; n++) one.tries.wrong('192.0.2.1')
    await new Promise((done) => { setTimeout(done, 20) }); const again = doors(keep, here, () => {}); await new Promise((done) => { setTimeout(done, 20) }); expect(again.tries.wait('192.0.2.1')).toBeGreaterThan(0); expect(again.tries.wait('192.0.2.2')).toBe(0); await keep.close()
  })
})
describe('the chat of the website', () => {
  it('takes a message that is sent again once, and gives the same answer', async () => {
    const data = folder(), os = await start(data), me = visitor(), hello = { id: 'abcdef123456', words: 'Do you mend boats?', name: 'Owen' }
    const all = await Promise.all([1, 2, 3].map(() => chat(os, me, hello))); expect(all.map((one) => one.status)).toEqual([200, 200, 200]); expect(new Set(all.map((one) => one.said.turn!.id)).size).toBe(1)
    const turns = () => os.box.all('turn').filter((one) => one.words === hello.words); expect(turns()).toHaveLength(1)
    // Other words under the same key are not taken for the first ones.
    expect(await chat(os, me, { ...hello, words: 'Something else' })).toMatchObject({ status: 409, said: { why: 'other' } }); expect(turns()).toHaveLength(1)
    // Another visitor may have the same key; and a full count does not turn a repeat away.
    expect((await chat(os, visitor(), { ...hello, words: 'Mine' }, '192.0.2.7')).said.turn!.words).toBe('Mine')
    for (let n = 0; n < 25; n++) await chat(os, me, { id: `more-more-${n}`, words: 'More' })
    expect((await chat(os, me, { id: 'more-more-99', words: 'More' })).status).toBe(429); expect((await chat(os, me, hello)).said.turn!.id).toBe(all[0]!.said.turn!.id)
    // Taken away here since, it does not come back.
    os.box.quietly(() => os.box.drop('turn', turns()[0]!.id)); await os.box.settled(); expect((await chat(os, me, hello)).status).toBe(200); expect(turns()).toHaveLength(0)
  })
  it('does not open what somebody else said to whoever types their number', async () => {
    const os = await start(folder()), owner = visitor(), thief = visitor()
    await chat(os, owner, { id: 'owner-first', words: 'My door code is 4417', name: 'Owen', reach: '07700 900 321' }); await chat(os, thief, { id: 'thief-first', words: 'Hi', name: 'Owen', reach: '07700 900 321' }, '192.0.2.7')
    expect(await reads(os, thief)).not.toContain('4417'); expect(await reads(os, owner)).toContain('4417')
  })
})
