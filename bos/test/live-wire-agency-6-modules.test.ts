// @vitest-environment node
// Six pages for an agency (sale claims, revenue share, monthly targets, room automations, post views, client drive) against a server that runs, with its
// records in SQLite on the disk. Each is written over HTTP by somebody signed in, read back after the server was stopped and opened again, and
// each refuses what must never get in, whatever the page said: the refusal is the server's own answer.
import { afterEach, describe, expect, it } from 'vitest'
import { billFor, billId } from '../workspace/src/revshare/kept.ts'
import type { Held, Kind, Kinds, Person } from '../workspace/src/base/model.ts'
import { newFor } from '../workspace/src/client-drive/kept.ts'
import { computeClientPeriodRollup, postViewsStateOf as viewsOf } from '../workspace/src/post-views/index.ts'
import { linesIn } from '../workspace/src/post-views/read.ts'
import { made } from '../workspace/src/revshare/kept.ts'
import { monthIn, progressOf } from '../workspace/src/targets/index.ts'
import { sees, whyWords } from '../workspace/src/server/sight.ts'
import type { Why } from '../workspace/src/base/kind.ts'
import { came, edit, open, shutAll, stop, team, type Browser, type Os } from './workspace-ways-kit.ts'

afterEach(shutAll)
const HOUR = 3_600_000, base = { by: 'ann', at: 1 }
/** Ann and Olga own it. Bob leads Cy. Two clients, each a row of the customers. */
const agency = (): Held => {
  const held = team(), table = { ...base, id: 'clients', name: 'Clients', one: 'client', icon: 'Table2', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'mail', name: 'Email', type: 'email' }] }
  return { ...held, person: (held.person as Person[]).map((one) => (one.id === 'cy' ? { ...one, boss: 'bob' } : one)), table: [table] as never, house: [{ ...held.house![0]!, payto: { holder: 'Team', number: '0011001234567', bank: 'VCB' } }], row: [['birch', 'Birch Bakery'], ['cedar', 'Cedar Dental']].map(([id, name], order) => ({ ...base, id, made: 1, order, table: 'clients', values: { name, mail: `${id}@x.test` } })) as never }
}
const start = (data?: string) => open(data, { first: agency })
/** What the server answers when it refuses, and the status it says it with. */
const refuses = (os: Os, why: Why) => ({ status: why === 'gone' ? 404 : 403, why: whyWords(os.box, why) })
const put = <K extends Kind>(who: Browser, of: K, was: Kinds[K] | null, now: Kinds[K] | null) => who.put(edit(of, was, now))
/** The server is shut and another one opened on the same file: what it says now came off the disk. */
const again = async (os: Os) => { const { data } = os; await stop(os); return start(data) }

describe('sale claims', () => {
  const claim = (by: string, more: Partial<Kinds['saleclaim']> = {}): Kinds['saleclaim'] => { const now = Date.now(); return { id: 'c1', channel: 'Winter fair', ref: 'F-104', soldAt: now - HOUR, amount: 45_000, currency: 'GBP', words: 'Two boxes of candles', proofs: [{ file: 'pic1', name: 'claim-pic1.webp', type: 'image/webp', size: 1200, sha: 'a'.repeat(64) }], state: 'submitted', changed: now, by, at: now, ...more } }
  const photo = (by: string, id = 'pic1'): Kinds['file'] => ({ id, name: `claim-${id}.webp`, folder: null, type: 'image/webp', size: 1200, by, at: Date.now() })
  const yes = (one: Kinds['saleclaim'], by: string): Kinds['saleclaim'] => { const at = Date.now(); return { ...one, state: 'approved', changed: at, yes: { by, at } } }
  const paid = (one: Kinds['saleclaim'], by: string, ref = 'TRF-1'): Kinds['saleclaim'] => { const at = Date.now(); return { ...one, state: 'paid', changed: at, paid: { by, at, ref } } }

  it('goes from a photo to a yes to a payout, and stands on the disk after each', async () => {
    let os = await start(); const cy = await came(os, 'cy'), one = claim('cy')
    expect((await cy.put(edit('file', null, photo('cy')), edit('saleclaim', null, one))).status).toBe(200)
    os = await again(os); expect(os.box.one('saleclaim', 'c1')).toEqual(one)
    const agreed = yes(one, 'bob'); expect((await put(await came(os, 'bob'), 'saleclaim', one, agreed)).status).toBe(200)
    os = await again(os); expect(os.box.one('saleclaim', 'c1')).toEqual(agreed)
    const done = paid(agreed, 'ann'); expect((await put(await came(os, 'ann'), 'saleclaim', agreed, done)).status).toBe(200)
    os = await again(os); expect(os.box.one('saleclaim', 'c1')).toEqual(done)
  })

  it('refuses a payout nobody said yes to, even from an owner', async () => {
    const os = await start(), cy = await came(os, 'cy'), ann = await came(os, 'ann'), one = claim('cy'); await cy.put(edit('file', null, photo('cy')), edit('saleclaim', null, one))
    expect(await put(ann, 'saleclaim', one, paid(one, 'ann'))).toMatchObject(refuses(os, 'step'))
    // Said yes to and paid in one go is no yes either.
    expect(await put(ann, 'saleclaim', one, paid(yes(one, 'ann'), 'ann'))).toMatchObject(refuses(os, 'step'))
    // Nor is one that arrives as paid.
    await ann.put(edit('file', null, photo('ann', 'pic2')))
    expect(await put(ann, 'saleclaim', null, { ...paid(yes(claim('ann'), 'ann'), 'ann'), id: 'c2', ref: 'F-2', proofs: [{ ...one.proofs[0]!, file: 'pic2', name: 'claim-pic2.webp' }] })).toMatchObject({ status: 403 })
    expect(os.box.one('saleclaim', 'c1')).toEqual(one); expect(os.box.one('saleclaim', 'c2')).toBeUndefined()
  })

  it('refuses a yes or a payout from whoever claimed, a yes from a colleague, and a pay-out by somebody who only leads', async () => {
    const os = await start(), ann = await came(os, 'ann'), bob = await came(os, 'bob'), cy = await came(os, 'cy'), own = claim('ann'), one = claim('cy', { id: 'c2', ref: 'F-2', proofs: [{ ...own.proofs[0]!, file: 'pic2', name: 'claim-pic2.webp' }] })
    await ann.put(edit('file', null, photo('ann')), edit('saleclaim', null, own)); await cy.put(edit('file', null, photo('cy', 'pic2')), edit('saleclaim', null, one))
    expect(await put(ann, 'saleclaim', own, yes(own, 'ann'))).toMatchObject(refuses(os, 'own'))
    // Bob does not lead Ann, so her claim is not even there for him.
    expect(await put(bob, 'saleclaim', own, yes(own, 'bob'))).toMatchObject(refuses(os, 'gone'))
    expect(await put(cy, 'saleclaim', one, yes(one, 'cy'))).toMatchObject({ status: 403, why: expect.stringMatching(/\brole\b/) })
    const agreed = yes(one, 'bob'); expect((await put(bob, 'saleclaim', one, agreed)).status).toBe(200)
    expect(await put(bob, 'saleclaim', agreed, paid(agreed, 'bob'))).toMatchObject({ status: 403, why: expect.stringMatching(/\brole\b/) })
  })

  it('refuses no photo, a photo nobody sent, the same sale twice, and more money after the yes', async () => {
    const os = await start(), cy = await came(os, 'cy'), bob = await came(os, 'bob'), ann = await came(os, 'ann'), one = claim('cy')
    expect(await put(cy, 'saleclaim', null, { ...one, proofs: [] })).toMatchObject(refuses(os, 'unfilled'))
    expect(await put(cy, 'saleclaim', null, one)).toMatchObject(refuses(os, 'unfilled'))
    await cy.put(edit('file', null, photo('cy')), edit('saleclaim', null, one))
    await bob.put(edit('file', null, photo('bob', 'pic2')))
    expect(await put(bob, 'saleclaim', null, { ...claim('bob', { id: 'c2' }), proofs: [{ ...one.proofs[0]!, file: 'pic2', name: 'claim-pic2.webp' }] })).toMatchObject(refuses(os, 'said'))
    const agreed = yes(one, 'bob'); await put(bob, 'saleclaim', one, agreed)
    expect(await put(cy, 'saleclaim', agreed, { ...agreed, amount: 90_000 })).toMatchObject({ status: 403 })
    expect(await put(ann, 'saleclaim', agreed, { ...paid(agreed, 'ann'), amount: 90_000 })).toMatchObject(refuses(os, 'fixed'))
    expect(os.box.one('saleclaim', 'c1')).toEqual(agreed)
  })
})

describe('revenue share', () => {
  const DAY = 24 * HOUR
  const sale = (id: string, more: Partial<Kinds['sharesale']> = {}): Kinds['sharesale'] => ({ id, client: 'birch', on: Date.now() - 3 * DAY, currency: 'USD', net: 100_000, words: `Sale ${id}`, state: 'settled', by: 'ann', at: Date.now(), ...more })
  const rate = (id: string, old: number, more: Partial<Kinds['fxrate']> = {}): Kinds['fxrate'] => ({ id, from: 'USD', into: 'GBP', rate: '0.8', asOf: Date.now() - old, source: 'Central bank', by: 'ann', at: Date.now(), ...more })
  /** What the page makes: the same rules, out of the same records. */
  const invoice = (os: Os, id = 'i1', at = Date.now()) => made(os.box.all('sharesale'), os.box.all('fxrate'), { id, client: 'birch', from: Date.now() - 10 * DAY, until: Date.now(), currency: 'GBP', bps: 1_500, by: 'ann', at })

  /** An invoice goes to the server as the page sends it: with its bill, in one step (`revshare/acts.ts`). */
  const issue = (os: Os, who: Awaited<ReturnType<typeof came>>, one: Kinds['shareinvoice']) => who.put(edit('bill', null, billFor(one, 'Birch', 'Revenue share', os.box.all('bill'), '2026-01-01', '2026-01-15')), edit('shareinvoice', null, one))

  it('makes the invoice out of the ledger and today’s rate, and both stand on the disk', async () => {
    let os = await start(); const ann = await came(os, 'ann')
    expect((await ann.put(edit('sharesale', null, sale('s1')), edit('sharesale', null, sale('s2', { currency: 'GBP', net: 20_000 })), edit('sharesale', null, sale('s3', { state: 'refunded' })), edit('fxrate', null, rate('r1', HOUR)))).status).toBe(200)
    const one = invoice(os); expect(one).toMatchObject({ gross: 100_000, share: 15_000, state: 'issued', rates: [{ id: 'r1', rate: '0.8' }] }); expect(one.lines.map((line) => line.sale)).toEqual(['s1', 's2'])
    // Without its bill it is not taken.
    expect(await put(ann, 'shareinvoice', null, one)).toMatchObject(refuses(os, 'recount'))
    expect((await issue(os, ann, one)).status).toBe(200)
    os = await again(os); expect(os.box.one('shareinvoice', 'i1')).toEqual(one); expect(os.box.all('sharesale')).toHaveLength(3); expect(os.box.one('fxrate', 'r1')?.rate).toBe('0.8')
    const paid = { ...one, state: 'paid' as const, closed: { by: 'ann', at: Date.now() } }; const bill = os.box.one('bill', billId(one))!; expect((await (await came(os, 'ann')).put(edit('bill', bill, { ...bill, state: 'paid', paid: '2026-01-02' }), edit('shareinvoice', one, paid))).status).toBe(200)
    os = await again(os); expect(os.box.one('shareinvoice', 'i1')?.state).toBe('paid')
  })

  it('refuses an invoice on a rate older than a day, and one that says it was made when the rate was still good', async () => {
    const os = await start(), ann = await came(os, 'ann'); await ann.put(edit('sharesale', null, sale('s1', { on: Date.now() - 5 * DAY })), edit('fxrate', null, rate('r1', 25 * HOUR)))
    expect(() => invoice(os)).toThrow(/FX quote "r1" for USD\/GBP is \d+ms old \(maxAgeMs=86400000\)/)
    // The page is passed by: the invoice as it was two hours ago, when the rate was good, with today's time on it, and with its own.
    const then = invoice(os, 'i1', Date.now() - 2 * HOUR)
    expect(await put(ann, 'shareinvoice', null, { ...then, at: Date.now() })).toMatchObject(refuses(os, 'recount'))
    expect(await put(ann, 'shareinvoice', null, then)).toMatchObject(refuses(os, 'recount'))
    // The old rate cannot be dressed up as a new one either.
    const old = os.box.one('fxrate', 'r1')!; expect(await put(ann, 'fxrate', old, { ...old, asOf: Date.now() })).toMatchObject(refuses(os, 'fixed'))
    expect(os.box.all('shareinvoice')).toHaveLength(0)
    // With today's rate written down it goes through.
    await put(ann, 'fxrate', null, rate('r2', 0)); expect((await issue(os, ann, invoice(os))).status).toBe(200)
  })

  it('refuses a missing rate, a figure of its own, the same days twice, and a sale changed after it was billed', async () => {
    const os = await start(), ann = await came(os, 'ann'); await ann.put(edit('sharesale', null, sale('s1')))
    expect(() => invoice(os)).toThrow(/missing FX quote for USD\/GBP/)
    await put(ann, 'fxrate', null, rate('r1', HOUR)); const one = invoice(os)
    expect(await put(ann, 'shareinvoice', null, { ...one, share: one.share + 1 })).toMatchObject(refuses(os, 'recount'))
    expect((await issue(os, ann, one)).status).toBe(200)
    expect(await put(ann, 'shareinvoice', null, invoice(os, 'i2'))).toMatchObject(refuses(os, 'agreed'))
    const had = os.box.one('sharesale', 's1')!; expect(await put(ann, 'sharesale', had, { ...had, net: 1 })).toMatchObject(refuses(os, 'agreed'))
  })

  it('takes a sale over from a sale claim only once somebody said yes to it, for what it was, and once', async () => {
    const os = await start(), ann = await came(os, 'ann'), cy = await came(os, 'cy'), at = Date.now(), claim: Kinds['saleclaim'] = { id: 'c1', channel: 'Fair', ref: 'F-1', soldAt: at - HOUR, amount: 5_000, currency: 'GBP', words: 'Candles', proofs: [{ file: 'pic', name: 'pic.webp', type: 'image/webp', size: 9, sha: 'a'.repeat(64) }], state: 'submitted', changed: at, by: 'cy', at }
    expect((await cy.put(edit('file', null, { id: 'pic', name: 'pic.webp', folder: null, type: 'image/webp', size: 9, by: 'cy', at }), edit('saleclaim', null, claim))).status).toBe(200)
    const from = sale('s1', { claim: 'c1', currency: 'GBP', net: 5_000 }); expect(await put(ann, 'sharesale', null, from)).toMatchObject(refuses(os, 'unfilled'))
    const on = Date.now(); expect((await put(ann, 'saleclaim', claim, { ...claim, state: 'approved', changed: on, yes: { by: 'ann', at: on } })).status).toBe(200)
    expect(await put(ann, 'sharesale', null, { ...from, net: 9_000 })).toMatchObject(refuses(os, 'unfilled')); expect((await put(ann, 'sharesale', null, from)).status).toBe(200)
    expect(await put(ann, 'sharesale', null, { ...from, id: 's2' })).toMatchObject(refuses(os, 'said'))
  })

  it('is not there for somebody who pays nobody out', async () => {
    const os = await start(), ann = await came(os, 'ann'), bob = await came(os, 'bob'); await ann.put(edit('sharesale', null, sale('s1')))
    expect((await put(bob, 'sharesale', null, sale('s2', { by: 'bob' }))).status).toBe(403)
    const had = os.box.one('sharesale', 's1')!; expect(await put(bob, 'sharesale', had, { ...had, net: 1 })).toMatchObject(refuses(os, 'gone'))
  })
})

const account = (id: string, client: string, more: Partial<Kinds['viewaccount']> = {}): Kinds['viewaccount'] => { const at = Date.now() - 40 * 24 * HOUR; return { id, client, platform: 'instagram', handle: `@${id}`, status: 'connected', since: at, changed: at, by: 'ann', at, ...more } }

describe('post views', () => {
  const snap = (id: string, views: number, more: Partial<Kinds['viewsnap']> = {}): Kinds['viewsnap'] => { const at = Date.now(); return { id, client: 'birch', account: 'birch.bakes', post: 'P1', link: 'https://example.test/p/P1', taken: at, views, likes: 10, comments: 2, shares: 1, by: 'ann', at, ...more } }

  it('takes readings in, one and a pasted list, and adds the month up from what stands on the disk', async () => {
    let os = await start(); const ann = await came(os, 'ann'), now = Date.now(), old = now - HOUR
    expect((await put(ann, 'viewaccount', null, account('birch.bakes', 'birch'))).status).toBe(200)
    const pasted = linesIn('Link\tViews\tLikes\tComments\tShares\tDay\nhttps://example.test/p/P1\t1,200\t30\t2\t1\t\nhttps://example.test/p/P2\t400\t5\t0\t0\t'); expect(pasted.bad).toBeUndefined(); expect(pasted.lines).toHaveLength(2)
    expect((await ann.put(...pasted.lines.map((line, n) => edit('viewsnap', null, snap(`s${n}`, line.views, { ...line, taken: old, at: old }))))).status).toBe(200)
    expect((await put(ann, 'viewsnap', null, snap('s9', 1_900, { taken: now, at: now, likes: 45 }))).status).toBe(200)
    os = await again(os); expect(os.box.all('viewsnap')).toHaveLength(3)
    const sum = computeClientPeriodRollup(viewsOf(os.box.all('viewaccount'), os.box.all('viewsnap')), { clientId: 'birch', startMs: old - 1, endMs: now + 1 })
    expect(sum).toMatchObject({ postCount: 2, totals: { views: 700, likes: 15 } })
  })

  it('refuses a reading on another client’s account, fewer views than before, the same moment twice, and a reading changed later', async () => {
    const os = await start(), ann = await came(os, 'ann'), now = Date.now(); await ann.put(edit('viewaccount', null, account('birch.bakes', 'birch')), edit('viewaccount', null, account('cedar.smiles', 'cedar')))
    expect(await put(ann, 'viewsnap', null, snap('x', 5, { account: 'cedar.smiles' }))).toMatchObject(refuses(os, 'gone'))
    const one = snap('s1', 500, { taken: now - HOUR }); expect((await put(ann, 'viewsnap', null, one)).status).toBe(200)
    expect(await put(ann, 'viewsnap', null, snap('s2', 400))).toMatchObject(refuses(os, 'recount'))
    expect(await put(ann, 'viewsnap', null, snap('s3', 600, { taken: now - HOUR }))).toMatchObject(refuses(os, 'said'))
    expect(await put(ann, 'viewsnap', one, { ...one, views: 9_999 })).toMatchObject(refuses(os, 'fixed'))
    const had = os.box.one('viewaccount', 'birch.bakes')!; expect(await put(ann, 'viewaccount', had, { ...had, client: 'cedar' })).toMatchObject({ status: 404 })
    expect(os.box.all('viewsnap')).toEqual([one])
  })
})

describe('post targets', () => {
  const month = monthIn(Date.now(), 'UTC')
  const target = (more: Partial<Kinds['posttarget']> = {}): Kinds['posttarget'] => { const at = Date.now(); return { id: 't1', client: 'birch', account: 'birch.bakes', month, zone: 'UTC', many: 2, changed: at, by: 'ann', at, ...more } }
  const post = (id: string, more: Partial<Kinds['clientpost']> = {}): Kinds['clientpost'] => ({ id, client: 'birch', account: 'birch.bakes', form: 'post', words: `Post ${id}`, state: 'published', post: id, link: `https://example.test/p/${id}`, on: Date.now() - 1000, by: 'bob', at: Date.now(), ...more })
  const far = (os: Os) => progressOf(os.box.one('posttarget', 't1')!, os.box.all('clientpost'), os.box.all('viewaccount'), os.box.all('viewsnap'), Date.now())

  it('counts only what is out and was looked at by somebody else, or read on the account, and keeps it on the disk', async () => {
    let os = await start(); const ann = await came(os, 'ann'), bob = await came(os, 'bob'); await put(ann, 'viewaccount', null, account('birch.bakes', 'birch'))
    expect((await put(ann, 'posttarget', null, target())).status).toBe(200)
    expect((await bob.put(edit('clientpost', null, post('A')), edit('clientpost', null, post('B')), edit('clientpost', null, post('C', { state: 'scheduled', post: undefined, link: undefined, on: undefined })))).status).toBe(200)
    expect(far(os)).toMatchObject({ counted: 0, target: 2, exclusionCounts: { POST_NOT_VERIFIED: 2, NOT_PUBLISHED_SCHEDULED: 1 } })
    const a = os.box.one('clientpost', 'A')!; expect((await put(ann, 'clientpost', a, { ...a, checked: { by: 'ann', at: Date.now() } })).status).toBe(200)
    const at = Date.now(); expect((await put(ann, 'viewsnap', null, { id: 'v', client: 'birch', account: 'birch.bakes', post: 'B', taken: at, views: 9, likes: 0, comments: 0, shares: 0, by: 'ann', at })).status).toBe(200)
    os = await again(os); expect(far(os)).toMatchObject({ counted: 2, met: true }); expect(far(os).countedPosts.map((one) => one.id).sort()).toEqual(['A', 'B'])
  })

  it('refuses a word on one’s own post, one without its link, one that is still to come, the same one twice, and another client’s account', async () => {
    const os = await start(), ann = await came(os, 'ann'), bob = await came(os, 'bob'); await ann.put(edit('viewaccount', null, account('birch.bakes', 'birch')), edit('viewaccount', null, account('cedar.smiles', 'cedar')))
    expect(await put(bob, 'clientpost', null, post('A', { checked: { by: 'bob', at: 1 } }))).toMatchObject(refuses(os, 'own'))
    expect(await put(bob, 'clientpost', null, post('A', { checked: { by: 'ann', at: 1 } }))).toMatchObject(refuses(os, 'name'))
    expect(await put(bob, 'clientpost', null, post('A', { link: undefined }))).toMatchObject(refuses(os, 'unfilled'))
    expect(await put(bob, 'clientpost', null, post('A', { on: Date.now() + 24 * HOUR }))).toMatchObject(refuses(os, 'early'))
    expect((await put(bob, 'clientpost', null, post('A'))).status).toBe(200); expect(await put(bob, 'clientpost', null, post('A2', { post: 'A' }))).toMatchObject(refuses(os, 'said'))
    expect(await put(bob, 'clientpost', null, post('B', { account: 'cedar.smiles' }))).toMatchObject(refuses(os, 'gone'))
    expect((await put(ann, 'posttarget', null, target())).status).toBe(200); expect(await put(ann, 'posttarget', null, target({ id: 't2' }))).toMatchObject(refuses(os, 'said'))
    expect(await put(ann, 'posttarget', null, target({ id: 't3', account: 'cedar.smiles' }))).toMatchObject(refuses(os, 'gone'))
  })
})

const print = 'b'.repeat(64)
const drive = (id: string, client: string, more: Partial<Kinds['driveitem']> = {}): Kinds['driveitem'] => { const at = Date.now(); return { id, client, path: `shoot/${id}.jpg`, type: 'image/jpeg', size: 900, sha: print.replace(/b$/, id.slice(-1) === '1' ? '1' : '2'), state: 'new', changed: at, seen: [], by: 'ann', at, ...more } }
const bytes = (id: string, client: string, by = 'ann'): Kinds['file'] => ({ id, name: `${id}.jpg`, folder: null, type: 'image/jpeg', size: 900, by, at: Date.now(), of: `row/${client}` })

describe('client drive', () => {
  it('takes a file in as new, keeps who looked at it, puts it away and brings it back, all on the disk', async () => {
    let os = await start(); const ann = await came(os, 'ann'), one = drive('d1', 'birch')
    expect((await ann.put(edit('file', null, bytes('d1', 'birch')), edit('driveitem', null, one))).status).toBe(200)
    os = await again(os); expect(os.box.one('driveitem', 'd1')).toEqual(one); expect(newFor(os.box.all('driveitem'), os.box.all('drivemark'), 'birch', 'bob')).toEqual(['d1'])
    let bob = await came(os, 'bob'), at = Date.now(); const seen: Kinds['driveitem'] = { ...one, state: 'reviewed', changed: at, seen: [{ by: 'bob', at }] }
    expect((await bob.put(edit('driveitem', one, seen), edit('drivemark', null, { id: 'birch~bob', client: 'birch', who: 'bob', upTo: at, at }))).status).toBe(200)
    os = await again(os); expect(os.box.one('driveitem', 'd1')).toEqual(seen); expect(newFor(os.box.all('driveitem'), os.box.all('drivemark'), 'birch', 'bob')).toEqual([])
    bob = await came(os, 'bob'); at = Date.now(); const away: Kinds['driveitem'] = { ...seen, state: 'archived', changed: at, away: { by: 'bob', at, why: 'Old take' } }; expect((await put(bob, 'driveitem', seen, away)).status).toBe(200)
    const { away: _away, ...rest } = away, back: Kinds['driveitem'] = { ...rest, state: 'reviewed', changed: Date.now() }; expect((await put(bob, 'driveitem', away, back)).status).toBe(200)
    os = await again(os); expect(os.box.one('driveitem', 'd1')).toEqual(back)
  })

  it('refuses a file that hangs on another client, a file moved to another client, the same one twice, a way out of the folder, and somebody else’s mark', async () => {
    const os = await start(), ann = await came(os, 'ann'), bob = await came(os, 'bob'), one = drive('d1', 'birch')
    await ann.put(edit('file', null, bytes('d1', 'cedar'))); expect(await put(ann, 'driveitem', null, one)).toMatchObject(refuses(os, 'gone'))
    await ann.put(edit('file', null, bytes('d2', 'birch')), edit('file', null, bytes('d3', 'birch'))); const two = drive('d2', 'birch'); expect((await put(ann, 'driveitem', null, two)).status).toBe(200)
    expect(await put(ann, 'driveitem', two, { ...two, client: 'cedar' })).toMatchObject(refuses(os, 'gone'))
    expect(await put(ann, 'driveitem', null, drive('d3', 'birch', { sha: two.sha }))).toMatchObject(refuses(os, 'said'))
    expect(await put(ann, 'driveitem', null, drive('d3', 'birch', { path: '../cedar/plan.jpg', sha: 'c'.repeat(64) }))).toMatchObject(refuses(os, 'unfilled'))
    expect(await put(bob, 'driveitem', two, { ...two, state: 'reviewed', changed: Date.now(), seen: [{ by: 'ann', at: Date.now() }] })).toMatchObject(refuses(os, 'fixed'))
    expect(await put(bob, 'drivemark', null, { id: 'birch~ann', client: 'birch', who: 'ann', upTo: 1, at: 1 })).toMatchObject(refuses(os, 'name'))
    expect(os.box.all('driveitem')).toEqual([two])
  })
})

describe('room automations', () => {
  const room = (id: string, people: string[]) => ({ id, name: id, kind: 'room' as const, people, order: 1, closed: true, read: {} })
  const own = (id: string, client: string): Kinds['clientroom'] => { const at = Date.now(); return { id, client, name: id, status: 'active', changed: at, by: 'ann', at } }
  const rule = (more: Partial<Kinds['roomrule']> = {}): Kinds['roomrule'] => { const at = Date.now(); return { id: 'r1', client: 'birch', room: 'birch-room', name: 'New files', when: 'file.new', words: 'New for you: {name}', on: true, most: 2, changed: at, by: 'ann', at, ...more } }
  const spoke = (n: string, event: string, more: Partial<Kinds['roomrun']> = {}): Kinds['roomrun'] => ({ id: `run${n}`, rule: 'r1', client: 'birch', room: 'birch-room', when: 'file.new', event, words: `New for you: ${event}.jpg`, message: `m${n}`, by: 'ann', at: Date.now(), ...more })
  /** The message and the run go together, as the page sends them. */
  const say = (who: Browser, one: Kinds['roomrun'], into = one.room) => who.put(edit('message', null, { id: one.message, room: into, by: 'ann', at: Date.now(), words: one.words, marks: {} }), edit('roomrun', null, one))
  /** Two clients with a room each; Ann stands in both, Bob only in the one of Cedar. A file lies in each drive. */
  const two = async () => {
    const os = await start(), ann = await came(os, 'ann')
    const done = await ann.put(edit('room', null, room('birch-room', ['ann'])), edit('room', null, room('cedar-room', ['ann', 'bob'])), edit('clientroom', null, own('birch-room', 'birch')), edit('clientroom', null, own('cedar-room', 'cedar')), ...(['d1', 'd2', 'd3', 'd4'] as const).flatMap((id, n) => { const client = id === 'd4' ? 'cedar' : 'birch'; return [edit('file', null, bytes(id, client)), edit('driveitem', null, drive(id, client, { sha: String(n).repeat(64) }))] })); expect(done).toMatchObject({ status: 200 })
    return { os, ann }
  }

  it('says a new file in the client’s own room, once, and the room, the rule and the run stand on the disk', async () => {
    let { os, ann } = await two(); expect((await put(ann, 'roomrule', null, rule())).status).toBe(200)
    const one = spoke('1', 'd1'); expect(await say(ann, one)).toMatchObject({ status: 200 })
    os = await again(os); ann = await came(os, 'ann'); expect(os.box.one('roomrun', 'run1')).toEqual(one); expect(os.box.one('message', 'm1')).toMatchObject({ room: 'birch-room', words: 'New for you: d1.jpg' }); expect(os.box.one('clientroom', 'birch-room')?.client).toBe('birch')
    expect(await say(ann, spoke('2', 'd1'))).toMatchObject(refuses(os, 'said')); expect(os.box.one('message', 'm2')).toBeUndefined()
  })

  it('refuses to be set on, speak in, or be set off by the room and the news of another client', async () => {
    const { os, ann } = await two()
    // Set on another client's room.
    expect(await put(ann, 'roomrule', null, rule({ room: 'cedar-room' }))).toMatchObject(refuses(os, 'gone'))
    expect((await put(ann, 'roomrule', null, rule())).status).toBe(200); const had = os.box.one('roomrule', 'r1')!
    expect(await put(ann, 'roomrule', had, { ...had, room: 'cedar-room' })).toMatchObject(refuses(os, 'gone'))
    // Speaking there, as itself or as the other client.
    expect(await say(ann, spoke('1', 'd1', { room: 'cedar-room' }))).toMatchObject(refuses(os, 'gone'))
    expect(await say(ann, spoke('1', 'd1', { room: 'cedar-room', client: 'cedar' }))).toMatchObject(refuses(os, 'gone'))
    // The run says the right room and the message goes to the other one.
    expect(await say(ann, spoke('1', 'd1'), 'cedar-room')).toMatchObject(refuses(os, 'gone'))
    // Another client's file, said to be this one's.
    expect(await say(ann, spoke('1', 'd4'))).toMatchObject(refuses(os, 'gone'))
    // A room does not change hands.
    const mine = os.box.one('clientroom', 'birch-room')!; expect(await put(ann, 'clientroom', mine, { ...mine, client: 'cedar' })).toMatchObject(refuses(os, 'gone'))
    expect(os.box.all('roomrun')).toHaveLength(0); expect(os.box.all('message').filter((one) => /^m\d/.test(one.id))).toHaveLength(0)
  })

  it('shows nothing of a client’s room to somebody who does not stand in it', async () => {
    const { os, ann } = await two(); await put(ann, 'roomrule', null, rule()); await say(ann, spoke('1', 'd1'))
    const run = os.box.one('roomrun', 'run1')!; for (const who of ['bob', 'gus']) { expect(sees(os.box, who, 'roomrun', run), who).toBe(false); expect(sees(os.box, who, 'roomrule', os.box.one('roomrule', 'r1')!), who).toBe(false); expect(sees(os.box, who, 'clientroom', os.box.one('clientroom', 'birch-room')!), who).toBe(false) }
    expect(sees(os.box, 'ann', 'roomrun', run)).toBe(true); expect(sees(os.box, 'bob', 'clientroom', os.box.one('clientroom', 'cedar-room')!)).toBe(true)
    const all = await (await (await came(os, 'bob')).ask('GET', '/api/all')).text(); expect(all).toContain('cedar-room'); expect(all).not.toContain('birch-room'); expect(all).not.toContain('New for you')
  })

  it('stops at so many an hour, in a quiet room, when it is off, and at words of its own', async () => {
    const { os, ann } = await two(); await put(ann, 'roomrule', null, rule())
    expect(await say(ann, { ...spoke('9', 'd1'), words: 'Something else' })).toMatchObject(refuses(os, 'fixed'))
    for (const n of ['1', '2']) expect(await say(ann, spoke(n, `d${n}`))).toMatchObject({ status: 200 })
    expect(await say(ann, spoke('3', 'd3'))).toMatchObject(refuses(os, 'busy')); expect(await say(ann, spoke('3', 'd3', { at: Date.now() - 2 * HOUR }))).toMatchObject(refuses(os, 'recount'))
    const had = os.box.one('roomrule', 'r1')!, off = { ...had, on: false, changed: Date.now() }; expect((await put(ann, 'roomrule', had, off)).status).toBe(200); expect(await say(ann, spoke('3', 'd3'))).toMatchObject(refuses(os, 'fixed'))
    await put(ann, 'roomrule', off, { ...off, on: true, most: 9 }); const mine = os.box.one('clientroom', 'birch-room')!; await put(ann, 'clientroom', mine, { ...mine, status: 'locked', changed: Date.now() })
    expect(await say(ann, spoke('3', 'd3'))).toMatchObject(refuses(os, 'fixed')); expect(os.box.all('roomrun')).toHaveLength(2)
  })
})
