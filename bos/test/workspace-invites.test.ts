// Everybody at the door: the list of who was invited, an invitation that is over and cleared, other rights that end what was open, and somebody back with their old record.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { newId, type Change, type Held, type Kind, type Kinds, type Person } from '../workspace/src/base/model.ts'
import { invitesOf, linkState } from '../workspace/src/people/asking.ts'
import { comeBack } from '../workspace/src/people/leaving.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const AT = 'http://team.test', KEY = 'k'.repeat(24), WORD = 'three warm loaves', folders: string[] = [], opened: Served[] = []
afterEach(async () => { vi.restoreAllMocks(); for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', boss: 'ann', ...more })
function heldOf(): Held { const base = bare({ name: 'Team', zone: 'UTC' }, { id: 'ann', name: 'ann' }); return { ...base, person: [...base.person!, person('bo'), person('cy'), person('eve')], role: [{ id: 'desk', name: 'Desk', icon: 'Store', order: 1, opens: ['orders'], parts: {}, tables: {}, by: 'ann', at: 1 }], house: [{ ...base.house![0]!, joins: { open: { key: KEY, by: 'ann', at: 1 } } }] } }
async function open() { const data = mkdtempSync(join(tmpdir(), 'os-invites-')); folders.push(data); const os = await serve({ keep: sqliteKeep(data), first: heldOf }); opened.push(os); return os }
class Browser {
  cookie = ''; readonly os: Served; readonly from: string
  constructor(os: Served, from = '10.0.0.1') { this.os = os; this.from = from }
  async ask(method: string, path: string, body?: unknown) { const answer = await this.os.fetch(new Request(`${AT}/api${path}`, { method, headers: { ...(method === 'GET' ? {} : { origin: AT }), ...(this.cookie ? { cookie: this.cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), this.from), set = answer.headers.getSetCookie().find((one) => !/^[^=]*k=/.test(one)); if (set) this.cookie = set.split(';')[0]!; return { status: answer.status, said: (await answer.json().catch(() => null)) as Record<string, never> } }
  put = (...changes: Change[]) => this.ask('POST', '/changes', { changes })
  /** Is this browser still somebody? */
  async isIn() { return (await this.ask('GET', '/all')).status === 200 }
}
const enter = async (os: Served, who: string, from?: string) => { const one = new Browser(os, from), link = (await os.link(who)).split('/').at(-1); expect((await one.ask('POST', '/door', { link })).status).toBe(200); return one }
const edit = <K extends Kind>(of: K, was: Kinds[K] | null, now: Kinds[K] | null): Change => ({ id: newId(), of, item: (now ?? was)!.id, was, now, by: 'x', at: 1 })
const invite = async (ann: Browser, who: string) => String((await ann.ask('POST', '/invite', { person: who })).said.link).split('/').at(-1)!
const setRights = (os: Served, by: Browser, who: string, part: Partial<Person>) => { const was = os.box.one('person', who)!; return by.put(edit('person', was, { ...was, ...part })) }

describe('a whole team behind one address', () => {
  const SHOP = '192.0.2.40', press = async (one: Browser, link: string) => [(await one.ask('POST', '/door/look', { link })).status, (await one.ask('POST', '/door', { link })).status]
  it('twelve press a link that is over, signed in or not, and the next one with a good link comes in', async () => {
    const os = await open(), ann = await enter(os, 'ann', SHOP), token = async (who: string) => (await os.link(who)).split('/').at(-1)!
    // Used, replaced by a newer one, and called back.
    const used = await token('bo'); await new Browser(os, SHOP).ask('POST', '/door', { link: used })
    const older = await token('cy'); await token('cy'); const back = await invite(ann, 'eve'); await ann.ask('DELETE', '/invite/eve')
    for (let n = 0; n < 12; n++) for (const link of [used, older, back]) expect(await press(n % 2 ? ann : new Browser(os, SHOP), link), `press ${n}`).toEqual([410, 410])
    const good = await token('eve'), eve = new Browser(os, SHOP); expect(await press(eve, good)).toEqual([200, 200]); expect(await eve.isIn()).toBe(true)
  })
  it('one that ran out is no guess either, and what is kept of it goes once it is old', async () => {
    const os = await open(), link = (await os.link('bo')).split('/').at(-1)!, now = Date.now(), clock = vi.spyOn(Date, 'now'); clock.mockReturnValue(now + 8 * 86_400_000)
    for (let n = 0; n < 12; n++) expect(await press(new Browser(os, SHOP), link)).toEqual([410, 410])
    await os.link('bo'); for (let n = 0; n < 12; n++) expect(await press(new Browser(os, SHOP), link)).toEqual([410, 410])
    clock.mockReturnValue(now + 400 * 86_400_000); await os.link('bo')
    const said: number[] = []; for (let n = 0; n < 11; n++) said.push((await new Browser(os, SHOP).ask('POST', '/door', { link })).status); expect(said).toEqual([...Array<number>(10).fill(410), 429])
  })
  it('guesses still count, also between old links', async () => {
    const os = await open(), used = (await os.link('bo')).split('/').at(-1)!; await new Browser(os, SHOP).ask('POST', '/door', { link: used })
    for (let n = 0; n < 10; n++) { expect((await new Browser(os, SHOP).ask('POST', '/door', { link: `guess-${n}` })).status).toBe(410); if (n < 9) expect((await new Browser(os, SHOP).ask('POST', '/door', { link: used })).status).toBe(410) }
    expect((await new Browser(os, SHOP).ask('POST', '/door', { link: 'guess' })).status).toBe(429)
  })
})

describe('every invitation', () => {
  it('stands in one list with who, when and how far, those that still open something first', async () => {
    const os = await open(), ann = await enter(os, 'ann'); for (const who of ['bo', 'cy']) await invite(ann, who); const link = await invite(ann, 'eve'); await new Browser(os).ask('POST', '/door', { link }); await ann.ask('DELETE', '/invite/bo')
    await new Browser(os, '192.0.2.9').ask('POST', '/door/ask', { key: KEY, name: 'Flo', email: 'flo@team.test' })
    expect(invitesOf(os.box).map((one) => [one.person.id, one.is, one.link.by])).toEqual([['cy', 'sent', 'ann'], ['bo', 'off', 'ann'], ['eve', 'used', 'ann']])
  })
  it('is cleared for good once it opens nothing, by an owner, and never while it still opens', async () => {
    const os = await open(), ann = await enter(os, 'ann'), bo = await enter(os, 'bo'), link = await invite(ann, 'cy'), one = () => os.box.one('stay', 'cy')!, clear = (by: Browser) => by.put(edit('stay', one(), { ...one(), link: undefined }))
    expect((await clear(ann)).status).toBe(403); expect((await ann.put(edit('stay', one(), null))).status).toBe(403)
    await ann.ask('DELETE', '/invite/cy'); expect((await new Browser(os).ask('POST', '/door', { link })).status).toBe(410)
    expect((await clear(bo)).status).toBeGreaterThan(400); expect(linkState(one().link)).toBe('off')
    expect((await clear(ann)).status).toBe(200); expect(invitesOf(os.box)).toEqual([]); expect(os.box.one('person', 'cy')).toBeTruthy()
    // It does not come back by hand either.
    expect((await ann.put(edit('stay', one(), { ...one(), link: { by: 'ann', at: 1, until: Date.now() + 9_999_999 } }))).status).toBe(403)
  })
})

describe('whoever waits for a yes', () => {
  it('hears yes or no as often as they ask, and is let in by none of it', async () => {
    const os = await open(), flo = new Browser(os, '192.0.2.9'), link = (await flo.ask('POST', '/door/ask', { key: KEY, name: 'Flo', email: 'flo@team.test' })).said.link
    for (let n = 0; n < 4; n += 1) expect(await flo.ask('POST', '/door/look', { link })).toMatchObject({ status: 200, said: { waits: true } })
    expect(flo.cookie).toBe(''); expect(await flo.isIn()).toBe(false); expect(os.box.all('person').some((one) => one.name === 'Flo')).toBe(false)
  })
})

describe('other rights', () => {
  it('end every browser of somebody with a password, and the next one they open begins with what holds now', async () => {
    const os = await open(), ann = await enter(os, 'ann'), one = await enter(os, 'bo'), two = await enter(os, 'bo', '10.0.0.2'); expect((await one.ask('POST', '/way/word', { name: 'bo', word: WORD })).status).toBe(200)
    expect([await one.isIn(), await two.isIn()]).toEqual([true, true]); const three = new Browser(os, '10.0.0.3'); expect((await three.ask('POST', '/door/word', { name: 'bo', word: WORD })).status).toBe(200)
    expect((await setRights(os, ann, 'bo', { roles: ['desk'] })).status).toBe(200); expect([await one.isIn(), await two.isIn(), await three.isIn(), await ann.isIn()]).toEqual([false, false, false, true])
    // The page they are signed out of has their email in it already.
    const again = new Browser(os, '10.0.0.3'); expect((await again.ask('POST', '/door/word', { name: 'bo@team.test', word: WORD })).status).toBe(200); expect(await again.isIn()).toBe(true)
    expect(os.box.all('notice').filter((each) => each.to === 'bo').length).toBeGreaterThan(0)
    // A new photo or job is no other right.
    expect((await setRights(os, ann, 'bo', { role: 'Lead' })).status).toBe(200); expect(await again.isIn()).toBe(true)
  })
  it('do not shut out somebody who has only a link: they stay in, with what they may still do', async () => {
    const os = await open(), ann = await enter(os, 'ann'), cy = await enter(os, 'cy'); expect((await setRights(os, ann, 'cy', { access: 'guest' })).status).toBe(200)
    expect(await cy.isIn()).toBe(true); expect((await cy.ask('POST', '/invite', { person: 'eve' })).status).toBe(403)
  })
})

describe('back again', () => {
  it('is the same record as before, with the way in made anew', async () => {
    const os = await open(), ann = await enter(os, 'ann'), was = await enter(os, 'cy'), many = os.box.all('person').length; await setRights(os, ann, 'cy', { left: Date.now() - 40 * 86_400_000 }); expect(await was.isIn()).toBe(false)
    os.box.me = 'ann'; comeBack(os.box, 'cy', new Date().toISOString().slice(0, 10), 'They are back'); await os.box.settled()
    expect(os.box.all('person').length).toBe(many); expect(os.box.one('person', 'cy')).toMatchObject({ email: 'cy@team.test' }); expect(os.box.one('person', 'cy')!.left).toBeUndefined(); expect(await was.isIn()).toBe(false)
    expect((await new Browser(os).ask('POST', '/door', { link: await invite(ann, 'cy') })).status).toBe(200)
  })
})
