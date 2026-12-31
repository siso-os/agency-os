// The customer's screen, the paper of the receipt printer and the drawer that is added up again, without a browser.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createVietnamCountryPack } from '../workspace/packages/vietnam/country-pack.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Change, type Drawer, type Held, type Kind, type Order, type Payment, type TakenNumber } from '../workspace/src/base/model.ts'
import { encodePictureJob, knownPort, packDots, pickPort, portsHere, readPictureJob, verifyVietQrPayload, type Hardware } from '../workspace/src/pos-hardware/index.ts'
import { takenIn } from '../workspace/src/proof/numbers.ts'
import { turns } from '../workspace/src/server/turns.ts'
import { readShowing } from '../workspace/src/till/display-door.ts'
import { drawRoll, readRoll, rollLines, textJob } from '../workspace/src/till/roll.ts'
import { recount } from '../workspace/src/till/recount.ts'
import { again } from '../workspace/src/till/basket.ts'
import { hold, openDrawer, recall, sell } from '../workspace/src/till/acts.ts'
import { otherNumber, payShows } from '../workspace/src/till/number.ts'
import { openDisplays } from '../workspace/src/till/display-door.ts'
import { laid } from '../workspace/src/till/split.ts'
import { AGAIN, checkedQr, shownHtml, shownOf } from '../workspace/src/till/shown.ts'
import type { Slip } from '../workspace/src/till/slip.ts'
import { came, open, stop, type Os } from './workspace-ways-kit.ts'

const pack = createVietnamCountryPack({ env: () => undefined, httpGet: async () => ({ ok: false, status: 404, text: async () => '{}' }) }), shut: Os[] = []
afterEach(async () => { for (const os of shut.splice(0)) await os.close().catch(() => {}) })
const lines = [{ id: 'a', words: 'Đèn <b>gốm</b>', count: 1, price: 1_200_000, tax: '0' }, { id: 'b', words: 'Bình hoa', count: 2, price: 650_000, tax: '0' }]
const said = { stage: 'pay', way: 'transfer', transfer: 2_500_000, number: '1-0042', sale: 'b1', basket: { lines, taxIn: true } }
async function shop() {
  const os = await open(undefined, { countryPack: pack, first: () => { const held = bare({ name: 'Cửa Hàng Mẫu Ánh Dương', lang: 'vi', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'ann', name: 'Ann' }); Object.assign(held.house![0]!, { payto: { holder: 'SHOP MAU', number: '0011001234567', bank: 'VCB' }, till: { names: ['Quầy 1', 'Quầy 2'] } }); held.person!.push({ ...held.person![0]!, id: 'gus', name: 'Gus', access: 'guest', email: 'gus@team.test' }, { ...held.person![0]!, id: 'mia', name: 'Mia', access: 'member', email: 'mia@team.test' }); return held } }); shut.push(os)
  return { os, ann: await came(os, 'ann') }
}
type Back = { status: number; shown: import('../workspace/src/till/shown.ts').Shown; path: string; url: string }
/** The door of the screens by itself, with a clock that can be turned. */
async function counter() {
  const kept = new Map<string, string>(), full = { now: false }, book: Order[] = [], { inTurn } = turns(), clock = { now: 1_800_000_000_000 }, house = { name: 'Cửa Hàng Mẫu', lang: 'vi', currency: 'VND', mode: 'light', payto: { holder: 'SHOP MAU', number: '0011001234567', bank: 'VCB' }, till: { names: ['Quầy 1', 'Quầy 2'], round: 1000 } }
  const keep = { secrets: { get: async (id: string) => kept.get(id), put: async (id: string, text: string) => { if (full.now) throw new Error('The disk is full'); kept.set(id, text) }, take: async (id: string) => { kept.delete(id) }, list: async (lead: string) => [...kept].filter(([id]) => id.startsWith(lead)) } }
  const start = () => openDisplays({ keep: keep as never, box: { one: (of: Kind, id: string) => (of === 'house' ? house : book.find((one) => one.id === id)), all: (of: Kind) => (of === 'order' ? book : []) } as never, inTurn, taken: takenIn, qr: pack.transferQr, now: () => clock.now }), desk = await start()
  return { desk, start, clock, house, kept, full, book, inTurn, get: (path: string, of = desk) => of.handle(new Request(`http://team.test${path}`), path.slice(9).split('?')[0]!, '10.1.1.1') }
}
const look = (os: Os, path: string, ip = '10.1.1.1') => os.fetch(new Request(`http://team.test${path}`), ip)

describe('the screen that faces the customer', () => {
  it('shows what the till says at its own address, with a code to the account of the business', async () => {
    const { os, ann } = await shop(), back = await ann.say<Back>('POST', '/api/display', { till: 'Quầy 1', said }); expect(back.status, JSON.stringify(back)).toBe(200)
    expect(back.path).toMatch(/^\/display\/[\w-]{24}$/); expect(back.shown).toMatchObject({ stage: 'pay', all: 2_500_000, qr: { amount: 2_500_000, account: '0011001234567', ref: 'POS 1-0042' } })
    expect(verifyVietQrPayload(back.shown.qr!.payload)).toMatchObject({ valid: true, accountNumber: '0011001234567', amountVndMinor: 2_500_000n })
    const page = await look(os, back.path), text = await page.text(); expect(page.status).toBe(200); expect(text).toContain('Quét mã để thanh toán'); expect(text).toContain('Đèn &lt;b&gt;gốm&lt;/b&gt;'); expect(text).not.toContain('<b>gốm</b>')
    const nonce = /script-src 'nonce-([\w-]+)'/.exec(page.headers.get('content-security-policy')!)![1]; expect(text).toContain(`<script nonce="${nonce}">`); expect(page.headers.get('cache-control')).toBe('no-store'); expect(page.headers.get('x-frame-options')).toBe('DENY')
    // The other till has a screen of its own, and nothing of this one stands on it.
    const other = await ann.say<Back>('POST', '/api/display', { till: 'Quầy 2', said: { stage: 'idle', basket: { lines: [] } } }); expect(other.path).not.toBe(back.path); expect(await (await look(os, other.path)).text()).not.toContain('Bình hoa')
  })
  it('tells a screen that waits at the moment something changes', async () => {
    const { os, ann } = await shop(), { path } = await ann.say<Back>('POST', '/api/display', { till: 'Quầy 1', said }), n = Number(/let n=(\d+)/.exec(await (await look(os, path)).text())![1]), began = Date.now()
    const waits = look(os, `${path}/now?n=${n}`).then((one) => one.json() as Promise<{ n: number; html: string }>); await new Promise((done) => setTimeout(done, 60)); await ann.say('POST', '/api/display', { till: 'Quầy 1', said: { ...said, stage: 'paid' } })
    const next = await waits; expect(Date.now() - began).toBeLessThan(5_000); expect(next.n).toBeGreaterThan(n); expect(next.html).toContain('Đã thanh toán')
  })
  it('takes no address, no account and no sum from anybody but the till, and never says whose sale it is', async () => {
    const { os, ann } = await shop()
    expect((await look(os, '/display/aaaaaaaaaaaaaaaaaaaaaaaa')).status).toBe(404); expect((await look(os, '/display/')).status).toBe(404)
    expect((await os.fetch(new Request('http://team.test/api/display', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ till: 'Quầy 1', said }) }), '10.1.1.2')).status).toBe(403)
    expect((await (await came(os, 'gus')).say('POST', '/api/display', { till: 'Quầy 1', said })).status).toBe(404)
    expect((await ann.say('POST', '/api/display', { till: 'Another', said })).status).toBe(400)
    const back = await ann.say<Back>('POST', '/api/display', { till: 'Quầy 1', said: { ...said, transfer: 9_999_999, all: 1, qr: { payload: 'x', account: '666' }, basket: { ...said.basket, who: 'Chị Hoa', note: 'VIP', lines: lines.map((one) => ({ ...one, note: 'secret', cost: 5 })) } } })
    // More than the sale by transfer: no code at all. The address is made up anew each time and may hold any letters by chance, so it is looked at without it.
    expect(back.shown.qr).toBeUndefined(); expect(back.shown.all).toBe(2_500_000); expect(JSON.stringify({ ...back, path: '' })).not.toMatch(/Hoa Đặng|Chị Hoa|VIP|secret|666/); expect(back.path).toMatch(/^\/display\/[\w-]{20,}$/)
    // Guessing at addresses ends.
    let last = 0; for (let n = 0; n < 70; n += 1) last = (await look(os, `/display/${String(n).padStart(24, 'b')}`, '10.6.6.6')).status; expect(last).toBe(429)
  })
  it('refuses a code in which a second reader finds another account, sum or reference', () => {
    const payto = { payto: { holder: 'S', number: '0011001234567', bank: 'VCB' }, name: 'S' }, made = pack.transferQr!.build({ bankBin: 'VCB', account: '0011001234567', amountMinor: 50_000n, currency: 'VND', reference: 'POS 1-0001', kind: 'receipt' })
    const ready = { ready: true as const, payload: made.payload, bankBin: made.bankBin, bankName: 'VCB', account: made.account, holder: payto.payto.holder, amountMinor: 50_000, currency: 'VND', reference: 'POS 1-0001', kind: 'receipt' as const, proofOfPayment: false as const }
    expect(checkedQr(ready, 50_000, '0011001234567')).toMatchObject({ amount: 50_000 })
    expect(checkedQr(ready, 60_000, '0011001234567')).toBeUndefined(); expect(checkedQr(ready, 50_000, '999')).toBeUndefined(); expect(checkedQr({ ...ready, reference: 'POS 1-0002' }, 50_000, '0011001234567')).toBeUndefined(); expect(checkedQr({ ...ready, payload: `${ready.payload.slice(0, -1)}0` }, 50_000, '0011001234567')).toBeUndefined()
  })
  it('refuses a code to the same account at another bank', () => {
    const made = pack.transferQr!.build({ bankBin: 'VCB', account: '0011001234567', amountMinor: 50_000n, currency: 'VND', reference: 'POS 1-0001', kind: 'receipt' }), ready = { ready: true as const, payload: made.payload, bankBin: made.bankBin, bankName: 'VCB', account: made.account, holder: 'S', amountMinor: 50_000, currency: 'VND', reference: 'POS 1-0001', kind: 'receipt' as const, proofOfPayment: false as const }
    expect(checkedQr(ready, 50_000, '0011001234567')).toBeDefined(); expect(checkedQr({ ...ready, bankBin: made.bankBin === '970415' ? '970436' : '970415' }, 50_000, '0011001234567')).toBeUndefined()
  })
  it('knows the reference again when the bank writes it without its marks', () => {
    const made = pack.transferQr!.build({ bankBin: 'VCB', account: '0011001234567', amountMinor: 50_000n, currency: 'VND', reference: 'DON 1-0001', kind: 'receipt' }), ready = { ready: true as const, payload: made.payload, bankBin: made.bankBin, bankName: 'VCB', account: made.account, holder: 'S', amountMinor: 50_000, currency: 'VND', reference: 'ĐƠN 1-0001', kind: 'receipt' as const, proofOfPayment: false as const }
    expect(checkedQr(ready, 50_000, '0011001234567')).toMatchObject({ ref: 'ĐƠN 1-0001' }); expect(checkedQr({ ...ready, reference: 'ĐƠN 1-0002' }, 50_000, '0011001234567')).toBeUndefined()
  })
  it('never asks for more than the sale comes to, whatever the till says', async () => {
    const { desk } = await counter(), ask = async (more: object) => (await desk.show('Quầy 1', { ...said, ...more }))!.shown
    expect(await ask({ transfer: 9_999_999, ask: 9_999_999 })).toMatchObject({ all: 2_500_000 }); expect((await ask({ transfer: 9_999_999, ask: 9_999_999 })).qr).toBeUndefined(); expect((await ask({ ask: 9_999_999 })).ask).toBeUndefined()
    // Less than all of it is what a part paid is.
    expect(await ask({ transfer: 500_000, ask: 1_000_000 })).toMatchObject({ ask: 1_000_000, qr: { amount: 500_000 } }); expect((await ask({ transfer: 1_500_000, ask: 1_000_000 })).qr).toBeUndefined()
    // Cash goes to the next coin there is, up as well as down. A transfer does not.
    const odd = { lines: [{ ...lines[0]!, price: 1_200_600 }], taxIn: true }, cash = async (n: number) => (await ask({ basket: odd, way: 'cash', transfer: undefined, ask: n })).ask
    expect(await cash(1_201_000)).toBe(1_201_000); expect(await cash(1_300_000)).toBe(1_201_000); expect((await ask({ basket: odd, transfer: 1_201_000, ask: 1_201_000 })).qr).toBeUndefined()
  })
  it('takes no count, tax or cut that no till can have', () => {
    const one = (more: object) => readShowing({ stage: 'cart', basket: { lines: [{ ...lines[0]!, ...more }] } }), cut = (percent: string) => readShowing({ stage: 'cart', basket: { lines, off: { percent } } })
    for (const bad of [{ count: 1e300 }, { count: 1_000_001 }, { count: 1_000_000, price: Number.MAX_SAFE_INTEGER }, { tax: '101' }]) expect(one(bad), JSON.stringify(bad)).toBeUndefined()
    for (const bad of ['-500', 'NaN', '', '1e9']) expect(cut(bad), bad).toBeUndefined()
    expect(one({ count: 0.355, tax: '8.5' })).toBeDefined(); expect(one({ tax: '8 %' })!.basket.lines[0]!.tax).toBe('8'); expect(one({ tax: 'NaN' })!.basket.lines[0]!.tax).toBe('0'); expect(cut('12.5')).toBeDefined()
    // More than all of it off is typed in a moment, and the till shows nothing to pay then: so does the screen.
    expect(shownOf(cut('150')!, 'VND').all).toBe(0)
  })
  it('takes the code away once the till is quiet for two of its heartbeats, and shows it again when it speaks', async () => {
    const { desk, clock, get } = await counter(), { path } = (await desk.show('Quầy 1', said))!, n = Number(/let n=(\d+)/.exec(await (await get(path)).text())![1])
    clock.now += 2 * AGAIN; expect(await (await get(path)).text()).toContain('ws-shown-qr')
    clock.now += 1; const next = (await (await get(`${path}/now?n=${n}`)).json()) as { n: number; html: string }; expect(next.n).toBeGreaterThan(n); expect(next.html).not.toContain('ws-shown-qr'); expect(next.html).toContain('Bình hoa')
    await desk.show('Quầy 1', said); expect(await (await get(path)).text()).toContain('ws-shown-qr')
  })
  it('tells the ninth screen to wait a little, and it does', async () => {
    const { desk, get } = await counter(), { path } = (await desk.show('Quầy 1', said))!, page = await (await get(path)).text(), n = Number(/let n=(\d+)/.exec(page)![1])
    const eight = Array.from({ length: 8 }, () => get(`${path}/now?n=${n}`)); await new Promise((done) => setTimeout(done, 20))
    const ninth = await get(`${path}/now?n=${n}`); expect(ninth.status).toBe(429); expect(Number(ninth.headers.get('retry-after'))).toBeGreaterThanOrEqual(2)
    // The page itself, told so three times and then something new: it waits as long as it was told, and the sale stays on the glass.
    const put = { dataset: {} as Record<string, string>, innerHTML: 'was' }, mark = { hidden: true, textContent: '' }, waits: number[] = []; let asked = 0
    await new Promise<void>((done) => { new Function('document', 'fetch', 'location', 'setTimeout', /<script[^>]*>([^]*)<\/script>/.exec(page)![1]!)({ getElementById: (id: string) => (id === 'shown' ? put : mark) }, async () => { asked += 1; if (asked > 6) { done(); return new Promise(() => {}) } return asked < 6 ? new Response(JSON.stringify({ n, html: '' }), { status: 429, headers: { 'retry-after': '5' } }) : new Response(JSON.stringify({ n: n + 1, html: 'new' })) }, { reload() {} }, (run: () => void, ms: number) => { waits.push(ms); queueMicrotask(run) }) })
    expect(waits).toEqual([5000, 5000, 5000, 5000, 5000]); expect(put).toEqual({ dataset: {}, innerHTML: 'new' }); expect(mark.hidden).toBe(true)
    desk.close(); await Promise.all(eight)
  })
  it('gives a till a new address, and the old one stops at once, for a screen that waits on it too', async () => {
    const { desk, start, get } = await counter(), old = (await desk.show('Quầy 1', said))!.path, other = desk.pathFor('Quầy 2')!, n = Number(/let n=(\d+)/.exec(await (await get(old)).text())![1]), began = Date.now()
    const waits = get(`${old}/now?n=${n}`); await new Promise((done) => setTimeout(done, 20)); const anew = (await desk.renew('Quầy 1'))!
    // Not one more answer with the sale on it: the page loads itself again on a 404, and says there where the new address is.
    const last = await waits; expect(last.status).toBe(404); expect(await last.text()).toBe('{}'); expect(Date.now() - began).toBeLessThan(5_000)
    expect(anew).not.toBe(old); expect((await get(old)).status).toBe(404); expect(await (await get(anew)).text()).toContain('Bình hoa'); expect((await desk.show('Quầy 1', said))!.path).toBe(anew); expect(desk.pathFor('Quầy 2')).toBe(other)
    // It lasts: a server that starts again knows the new one and not the old one.
    const later = await start(); expect(later.pathFor('Quầy 1')).toBe(anew); expect(later.pathFor('Quầy 2')).toBe(other); expect((await get(old, later)).status).toBe(404)
    expect(await desk.renew('Another')).toBeUndefined(); expect(await desk.renew(7)).toBeUndefined()
  })
  it('answers a till that tells no screen, and leaves what stands on the screen as it is', async () => {
    const { desk, get } = await counter(), { path } = (await desk.show('Quầy 1', said))!, stands = async () => (await get(`${path}/now?n=0`)).json(), was = await stands(); expect(JSON.stringify(was)).toContain('Bình hoa')
    // Another machine at this till with its switch off. It asks for the address, and then for the code beside its cashier: it gets both, and nobody else sees a thing.
    expect(await desk.show('Quầy 1', { stage: 'idle', basket: { lines: [] }, aside: true })).toMatchObject({ path, shown: { stage: 'idle' } }); expect(await stands()).toEqual(was)
    const own = (await desk.show('Quầy 1', { ...said, sale: 'b7', number: '1-0077', aside: true }))!; expect(own.shown.qr).toMatchObject({ ref: 'POS 1-0077' }); expect(await stands()).toEqual(was)
    // Only the word itself counts, and the machine that does tell the screen is still heard.
    await desk.show('Quầy 1', { stage: 'idle', basket: { lines: [] }, aside: 'yes' }); expect(JSON.stringify(await stands())).not.toContain('Bình hoa')
  })
  it('gives a new address to nobody but an owner', async () => {
    const { os, ann } = await shop(), { path } = await ann.say<Back>('POST', '/api/display', { till: 'Quầy 1', said })
    for (const [who, status] of [['mia', 403], ['gus', 404]] as const) expect((await (await came(os, who)).say('POST', '/api/display', { till: 'Quầy 1', renew: true })).status, who).toBe(status)
    expect((await look(os, path)).status).toBe(200); expect((await ann.say('POST', '/api/display', { till: 'Another', renew: true })).status).toBe(400)
    const back = await ann.say<Back>('POST', '/api/display', { till: 'Quầy 1', renew: true }); expect(back.status).toBe(200); expect(back.path).toMatch(/^\/display\/[\w-]{24}$/); expect(back.url.endsWith(back.path)).toBe(true)
    expect((await look(os, path)).status).toBe(404); expect((await look(os, back.path)).status).toBe(200)
  })
  it('reads only what a till may say', () => {
    expect(readShowing(said)).toMatchObject({ stage: 'pay', number: '1-0042' })
    for (const bad of [null, {}, { stage: 'other', basket: { lines } }, { stage: 'cart', basket: { lines: [{ words: 'x', count: -1, price: 1 }] } }, { stage: 'cart', basket: { lines: [{ words: 'x', count: 1, price: 1.5 }] } }, { stage: 'cart', basket: { lines, off: { cents: -5 } } }, { stage: 'cart', basket: { lines: Array.from({ length: 301 }, () => lines[0]) } }]) expect(readShowing(bad), JSON.stringify(bad)?.slice(0, 80)).toBeUndefined()
    expect(readShowing({ ...said, number: '"><script>' })!.number).toBeUndefined()
    expect(readShowing(said)!.sale).toBe('b1'); for (const sale of ['', 7, 'x'.repeat(301), null]) expect(readShowing({ ...said, sale })!.sale, String(sale).slice(0, 9)).toBeUndefined()
  })
  it('adds up to the total it shows: a cut on a line, one on everything, and tax on top', () => {
    const basket = { lines: [{ ...lines[0]!, off: { cents: 200_000 } }, lines[1]!], off: { percent: '10' } }, shown = shownOf({ stage: 'cart', basket }, 'VND'); expect(shown.lines.reduce((n, one) => n + one.sum, 0) - shown.off + (shown.tax ?? 0)).toBe(shown.all)
    const taxed = shownOf({ stage: 'cart', basket: { lines: lines.map((one) => ({ ...one, tax: '8' })) } }, 'VND'); expect(taxed.tax).toBe(200_000); expect(taxed.lines.reduce((n, one) => n + one.sum, 0) + taxed.tax!).toBe(taxed.all); expect(shownHtml({ name: 'S', lang: 'vi' } as never, taxed)).toContain('Thuế')
  })
})

/** What a till hears when it shows a sale: the number it has, and the code when there is one. */
const code = async (desk: Awaited<ReturnType<typeof counter>>['desk'], sale: string | undefined, number: string, more: object = {}) => { const { shown } = (await desk.show('Quầy 1', { ...said, sale, number, ...more }))!; return [shown.number, shown.qr?.ref] }
/** A browser that has the shop open. What it sells is made here and sent by hand, so a test says when it arrives. */
async function sitting(os: Os) {
  const page = await came(os, 'ann'), { held, installationId } = await page.say<{ held: Held; installationId: string }>('GET', '/api/all'), out: Change[] = []
  const box = new Box({ read: async () => held, write: async (step: Change[]) => { out.push(...step) } } as never, held)
  const made = async (run: () => unknown) => { out.length = 0; const done = run(); if (typeof done === 'string') throw new Error(done); await box.settled(); return structuredClone(out) }
  return {
    page, box, made,
    sale: (id: string, number: string, way: 'cash' | 'transfer' = 'cash') => made(() => sell(box, { id, lines, taxIn: true, number }, [{ way, amount: 2_500_000 }], box.all('drawer')[0]!)),
    send: (id: string, changes: Change[], till = true) => page.say<{ taken?: TakenNumber[]; why?: string }>('POST', '/api/changes', { changes, ...(till ? { till: { installationId, house: held.house![0]!.id, principal: 'ann', id } } : {}) }),
    show: async (sale: string, number: string) => { const back = await page.say<Back>('POST', '/api/display', { till: 'Quầy 1', said: { ...said, sale, number } }); expect(back.status, JSON.stringify(back)).toBe(200); expect(JSON.stringify(back)).not.toContain(sale); return [back.shown.number, back.shown.qr?.ref] },
  }
}
/** The same step with another number in it, as a till sends it again. */
const turned = (step: Change[], was: string, now: string) => JSON.parse(JSON.stringify(step).replaceAll(was, now)) as Change[]
async function selling() {
  const { os } = await shop(), first = await sitting(os), drawer = await first.made(() => openDrawer(first.box, 'Quầy 1', 0)), back = await first.send('drawer', drawer, false); expect(back.status, JSON.stringify(back)).toBe(200)
  return os
}
const receipts = (os: Os) => os.keep.beside((run) => Number([...run('SELECT count(*) AS n FROM till_receipt')][0]!.n)), numbersIn = (os: Os) => Object.fromEntries(os.box.all('order').map((one) => [one.id, one.number]))

describe('one number, one sale', () => {
  it('keeps the number of a code for the sale it was shown for, also when the server starts again', async () => {
    const { desk, start, kept } = await counter()
    expect(await code(desk, 'a', '1-0001')).toEqual(['1-0001', 'POS 1-0001']); expect([...kept.keys()]).toContain('till/number/1-0001')
    // Another sale hears which one is free, without a code, and gets its own when it asks with that.
    expect(await code(desk, 'b', '1-0001')).toEqual(['1-0002', undefined]); expect(await code(desk, 'b', '1-0002')).toEqual(['1-0002', 'POS 1-0002'])
    // The code of a sale is out already: it does not get a second number.
    expect(await code(desk, 'a', '1-0007')).toEqual(['1-0001', undefined]); expect(kept.has('till/number/1-0007')).toBe(false)
    const later = await start(); expect(await code(later, 'c', '1-0001')).toEqual(['1-0003', undefined]); expect(await code(later, 'c', '1-0002')).toEqual(['1-0003', undefined]); expect(await code(later, 'a', '1-0001')).toEqual(['1-0001', 'POS 1-0001'])
  })
  it('shows no code when the number could not be kept, and none to a till that does not say which sale it is', async () => {
    const { desk, full, kept } = await counter(), quiet = vi.spyOn(console, 'error').mockImplementation(() => {}); full.now = true
    try { expect(await code(desk, 'a', '1-0001')).toEqual(['1-0001', undefined]); expect(quiet).toHaveBeenCalled() } finally { quiet.mockRestore() }
    // Nothing is left of it: whoever asks next has the number.
    full.now = false; expect(await code(desk, 'b', '1-0001')).toEqual(['1-0001', 'POS 1-0001']); expect(await code(desk, undefined, '1-0009')).toEqual(['1-0009', undefined]); expect(kept.has('till/number/1-0009')).toBe(false)
  })
  it('leaves what the till said last on the screen, when an earlier question had to wait for a sale', async () => {
    const { desk, inTurn, get } = await counter(); let go = () => {}; const busy = inTurn(() => new Promise<void>((done) => { go = done })), early = code(desk, 'a', '1-0001')
    const { path } = (await desk.show('Quầy 1', { stage: 'cart', basket: { lines: [lines[1]] } }))!; go(); await busy; expect(await early).toEqual(['1-0001', 'POS 1-0001'])
    const page = await (await get(path)).text(); expect(page).toContain('Bình hoa'); expect(page).not.toContain('ws-shown-qr')
  })
  it('keeps no number for a sale that shows no code', async () => {
    const { desk, kept } = await counter()
    for (const more of [{ way: 'cash', transfer: undefined }, { stage: 'cart' }, { transfer: 9_999_999 }]) expect((await code(desk, 'a', '1-0001', more))[1]).toBeUndefined()
    expect(await desk.show('Another', { ...said, sale: 'a' })).toBeUndefined(); expect([...kept.keys()].filter((id) => id.startsWith('till/number/'))).toEqual([])
  })
  it('gives thirty sales that ask at the same moment thirty numbers', async () => {
    const { desk } = await counter(), has = new Map<string, string>()
    let left = Array.from({ length: 30 }, (_, n) => ({ sale: `s${n}`, number: '1-0001' }))
    for (let round = 0; left.length && round < 40; round += 1) { const back = await Promise.all(left.map(async (one) => [one, await code(desk, one.sale, one.number)] as const)); left = back.flatMap(([one, [number, ref]]) => { if (!ref) return [{ ...one, number: number! }]; expect(has.has(number!), number).toBe(false); has.set(number!, one.sale); return [] }) }
    expect(has.size).toBe(30)
  })
  it('knows the book: a sale that is in it shows its code, and nobody else gets that number', async () => {
    const { desk, book, kept } = await counter(); book.push({ id: 'old', number: '1-0001', state: 'over' } as Order)
    expect(await code(desk, 'old', '1-0001')).toEqual(['1-0001', 'POS 1-0001']); expect(await code(desk, 'a', '1-0001')).toEqual(['1-0002', undefined])
    // One on hold can still be thrown away, and its code is out: that number is kept too, until the sale is done.
    book.push({ id: 'b', number: '1-0005', state: 'draft' } as Order); expect(await code(desk, 'b', '1-0005')).toEqual(['1-0005', 'POS 1-0005']); await desk.settled([{ of: 'order', item: 'b' }]); expect(kept.has('till/number/1-0005')).toBe(true)
    const done = book.pop()!; expect(await code(desk, 'c', '1-0005')).toEqual(['1-0006', undefined]); book.push({ ...done, state: 'over' }); await desk.settled([{ of: 'order', item: 'b' }]); expect(kept.has('till/number/1-0005')).toBe(false); expect(await code(desk, 'c', '1-0005')).toEqual(['1-0006', undefined])
  })
  it('keeps two thousand at most, and only lets go of those nobody showed for a week', async () => {
    const { start, kept, clock } = await counter(), day = 86_400_000, one = (sale: string, at: number) => JSON.stringify({ sale, at })
    for (let n = 1; n <= 2_000; n += 1) kept.set(`till/number/2-${n}`, one(`s${n}`, clock.now - 6 * day))
    const desk = await start(); expect(await code(desk, 'a', '1-0001')).toEqual(['1-0001', undefined]); expect(await code(desk, 's7', '2-7')).toEqual(['2-7', 'POS 2-7'])
    clock.now += day + 1; expect(await code(desk, 'a', '1-0001')).toEqual(['1-0001', 'POS 1-0001']); expect([...kept.keys()].filter((id) => id.startsWith('till/number/')).sort()).toEqual(['till/number/1-0001', 'till/number/2-7'])
  })
  it('answers with the next free number for one that is kept for another sale, with an index on the disk and without', () => {
    const kept = new Map([['1-0004', 'a'], ['1-0009', 'z']]), held = { saleOf: (number: string) => kept.get(number), numberOf: (sale: string) => [...kept].find(([, one]) => one === sale)?.[0], numbers: () => kept.keys() }
    const order = (id: string, number: string, was: Order | null = null): Pick<Change, 'of' | 'item' | 'was' | 'now'> => ({ of: 'order', item: id, was, now: { id, number } as Order })
    for (const here of [{ one: () => undefined, all: () => [] }, { one: () => undefined, all: () => { throw new Error('The index is there for this') }, numbers: () => ({ has: () => [], highest: () => undefined }) }] as never[]) {
      expect(takenIn(here, [order('b', '1-0004')], held)).toEqual([{ of: 'order', item: 'b', number: '1-0010', made: true }]); expect(takenIn(here, [order('b', '1-0004')])).toEqual([])
      expect(takenIn(here, [order('a', '1-0004')], held)).toEqual([]); expect(takenIn(here, [order('b', '1-0005')], held)).toEqual([])
      // Its code says 1-0004, so that is the number it has to go in with.
      expect(takenIn(here, [order('a', '1-0003')], held)).toEqual([{ of: 'order', item: 'a', number: '1-0004', made: true }])
      // Somebody changes the number of a sale that is there already.
      expect(takenIn(here, [order('b', '1-0004', { id: 'b', number: '1-0002' } as Order)], held)).toMatchObject([{ number: '1-0010', made: false }])
      // An invoice counts by itself.
      expect(takenIn(here, [{ of: 'bill', item: 'i', was: null, now: { id: 'i', way: 'in', number: '1-0004' } as never }], held)).toEqual([])
    }
  })
  it('refuses another sale that arrives with the number of a code, from a till and from the office, also after a restart, and takes the one it belongs to', async () => {
    const was = await selling(), ann = await sitting(was); expect(await ann.show('sale-a', '1-0001')).toEqual(['1-0001', 'POS 1-0001'])
    const mine = await ann.sale('sale-a', '1-0001', 'transfer'); await stop(was); shut.splice(shut.indexOf(was), 1)
    const os = await open(was.data, { countryPack: pack }); shut.push(os)
    const other = await sitting(os), cash = await other.sale('sale-b', '1-0001'), before = await receipts(os), no = await other.send('sale-b', cash)
    expect(no.status, JSON.stringify(no)).toBe(409); expect(no.taken).toEqual([{ of: 'order', item: 'sale-b', number: '1-0002' }]); expect(await receipts(os)).toBe(before); expect(numbersIn(os)).toEqual({})
    const office = await other.send('sale-c', turned(cash, 'sale-b', 'sale-c').map((one) => ({ ...one, id: newId() })), false); expect(office.status, JSON.stringify(office)).toBe(409); expect(office.taken?.[0]?.number).toBe('1-0002')
    // The refused one goes in under the free number, with the same ids, and the one whose code it was goes in with its own.
    const yes = await other.send('sale-b', turned(cash, '1-0001', '1-0002')); expect(yes.status, JSON.stringify(yes)).toBe(200)
    const own = await (await sitting(os)).send('sale-a', mine); expect(own.status, JSON.stringify(own)).toBe(200); expect(numbersIn(os)).toEqual({ 'sale-a': '1-0001', 'sale-b': '1-0002' })
    // It is in the book now, and that keeps the number from here on.
    expect(await os.keep.secrets.list('till/number/')).toEqual([])
  })
  it('sends a sale back that arrives with another number than its code says', async () => {
    const os = await selling(), ann = await sitting(os); expect(await ann.show('sale-a', '1-0002')).toEqual(['1-0002', 'POS 1-0002'])
    const step = await ann.sale('sale-a', '1-0001', 'transfer'), no = await ann.send('sale-a', step); expect(no.status, JSON.stringify(no)).toBe(409); expect(no.taken?.[0]?.number).toBe('1-0002')
    const yes = await ann.send('sale-a', turned(step, '1-0001', '1-0002')); expect(yes.status, JSON.stringify(yes)).toBe(200); expect(numbersIn(os)).toEqual({ 'sale-a': '1-0002' })
  })
  it('never gives one number to a code and to a cash sale that come at the same moment', async () => {
    const os = await selling(), one = await sitting(os), two = await sitting(os); let codes = 0, sales = 0
    for (let n = 1; n <= 12; n += 1) {
      const number = `1-${String(n * 10).padStart(4, '0')}`, step = await two.sale(`cash-${n}`, number), shows = () => one.show(`code-${n}`, number), sends = () => two.send(`cash-${n}`, step)
      const [[, ref], back] = n % 2 ? await Promise.all([shows(), sends()]) : await Promise.all([sends(), shows()]).then(([b, a]) => [a, b] as const)
      expect(ref ? 409 : 200, `${number} ${JSON.stringify(back)}`).toBe(back.status); if (ref) codes += 1; else sales += 1
    }
    expect(codes + sales).toBe(12)
  })
})

const slip: Slip = { name: 'Cửa Hàng Mẫu Ánh Dương', head: ['12 Đường Mẫu'], title: 'Hoá đơn bán lẻ 1-0042', when: '10:00 30/12', by: 'Linh', foot: 'Cảm ơn quý khách', rows: [{ kind: 'line', left: '2 × Bình hoa sứ trắng rất là dài để phải xuống dòng', right: '1.300.000 ₫' }, { kind: 'rule', left: '' }, { kind: 'total', left: 'Tổng cộng', right: '1.300.000 ₫' }] }
const KICK = [0x1b, 0x70], holds = (bytes: Uint8Array, seek: number[]) => bytes.some((_, at) => seek.every((one, n) => bytes[at + n] === one))
describe('the receipt printer', () => {
  it('prints the picture dot for dot, in pieces a small printer can hold', () => {
    const width = 384, height = 300, data = new Uint8ClampedArray(width * height * 4).fill(255); for (let n = 0; n < 900; n += 1) { const at = ((n * 7919) % (width * height)) * 4; data[at] = data[at + 1] = data[at + 2] = 0 }
    const job = encodePictureJob({ paperWidth: '58mm', dots: { width, height, data } }), back = readPictureJob(job); expect([back.width, back.height]).toEqual([width, height]); expect(back.packed).toEqual(packDots({ width, height, data })); expect(back.packed.some((one) => one > 0)).toBe(true); expect([...job.slice(0, 2)]).toEqual([0x1b, 0x40])
    expect(() => encodePictureJob({ paperWidth: '80mm', dots: { width, height, data } })).toThrow()
  })
  it('opens the drawer for cash, and for nothing else', () => {
    const set = { paper: '80mm', how: 'tcvn3', cut: true, drawer: true } as const
    expect(holds(textJob(slip, { set, cash: 50_000 }), KICK)).toBe(true); expect(holds(textJob(slip, { set, cash: 0 }), KICK)).toBe(false); expect(holds(textJob(slip, { set: { ...set, drawer: false }, cash: 50_000 }), KICK)).toBe(false)
    const dots = { width: 576, height: 8, data: new Uint8ClampedArray(576 * 8 * 4).fill(255) }; expect(() => encodePictureJob({ paperWidth: '80mm', dots, drawer: { cashReceivedMinor: 0n } })).toThrow(/refused/)
  })
  it('draws three hundred things whole, and says so when a picture would be too long for a browser', () => {
    // Letters as wide as the widest there are on average, so a real one is shorter.
    const paper = () => { let size = 0; const pen = { set font(text: string) { size = Number(/(\d+)px/.exec(text)![1]) }, measureText: (text: string) => ({ width: text.length * size * 0.6 }), fillRect() {}, fillText() {} }; return { width: 0, height: 0, getContext: () => pen } }
    const many = (n: number): Slip => ({ ...slip, rows: Array.from({ length: n }, () => ({ kind: 'line' as const, left: '2 × Bình hoa sứ trắng vẽ tay', right: '1.300.000 ₫' })) }), tall = (n: number, wide: '58mm' | '80mm') => { const one = paper(), done = drawRoll(many(n), wide, 'x', one as never); return done ? one.height : undefined }
    expect(tall(300, '58mm')).toBeGreaterThan(8_000); expect(tall(300, '80mm')).toBeGreaterThan(8_000); expect(tall(5_000, '58mm')).toBeUndefined(); expect(tall(5_000, '80mm')).toBeUndefined()
  })
  it('writes no line wider than the paper, on either', () => { for (const [paper, wide] of [['58mm', 32], ['80mm', 48]] as const) for (const { text } of rollLines(slip, paper)) expect(text.length, `${paper} ${text}`).toBeLessThanOrEqual(wide) })
  it('reads back what a machine kept, whatever stands there', () => { expect(readRoll('{"paper":"58mm","how":"cp1258","cut":false}')).toEqual({ paper: '58mm', how: 'cp1258', cut: false, drawer: true }); for (const bad of [null, 'x', '[]', '{"how":"rm"}']) expect(readRoll(bad).how).toBe('picture') })
  it('sends every byte over USB in order, lets go of the printer after it, also when it fails, and over the air in small pieces', async () => {
    const got: number[] = [], did: string[] = []; let fails = false
    const device = { productName: 'POS-58', opened: false, configuration: null as unknown, async open() { this.opened = true; did.push('open') }, async close() { this.opened = false; did.push('close') }, async selectConfiguration() { this.configuration = { interfaces: [{ interfaceNumber: 1, claimed: false, alternates: [{ interfaceClass: 3, endpoints: [] }] }, { interfaceNumber: 0, claimed: false, alternates: [{ interfaceClass: 7, endpoints: [{ endpointNumber: 2, direction: 'in', type: 'bulk' }, { endpointNumber: 1, direction: 'out', type: 'bulk' }] }] }] } }, async claimInterface(n: number) { did.push(`claim ${n}`) }, async releaseInterface(n: number) { did.push(`release ${n}`) }, async transferOut(end: number, data: Uint8Array) { if (fails) throw new Error('No paper'); expect(end).toBe(1); got.push(...data); return { status: 'ok' } } }
    const at = { usb: { getDevices: async () => [device], requestDevice: async () => device } } as unknown as Hardware, bytes = Uint8Array.from({ length: 10_000 }, (_, n) => n % 251), port = await pickPort('usb', at)
    expect(portsHere(at)).toEqual(['usb']); await port.write(bytes); expect(got).toEqual([...bytes]); expect(did).toEqual(['open', 'claim 0', 'release 0', 'close']); expect((await knownPort(at))!.name).toBe('POS-58')
    fails = true; did.length = 0; await expect(port.write(bytes)).rejects.toThrow('No paper'); expect(did.slice(-2)).toEqual(['release 0', 'close'])
    const air: number[] = [], most: number[] = [], line = { properties: { write: true, writeWithoutResponse: true }, writeValueWithResponse: async (one: Uint8Array) => { air.push(...one); most.push(one.length) } }, gatt = { connect: async () => ({ getPrimaryServices: async () => [{ getCharacteristics: async () => [line] }] }), disconnect() { did.push('off') } }
    await (await pickPort('bluetooth', { bluetooth: { requestDevice: async () => ({ name: 'MTP-II', gatt }) } } as unknown as Hardware)).write(bytes.slice(0, 1000)); expect(air).toEqual([...bytes.slice(0, 1000)]); expect(Math.max(...most)).toBeLessThanOrEqual(180); expect(did.at(-1)).toBe('off')
  })
})
describe('the sale on the counter', () => {
  it('says which sale a code is for, and only when it wants one', () => {
    const sale = { id: 'b1', lines, taxIn: true as const, number: '1-0001' }
    expect(payShows(sale, 'transfer', 2_500_000, 2_500_000)).toEqual({ stage: 'pay', basket: { lines, taxIn: true }, way: 'transfer', ask: 2_500_000, transfer: 2_500_000, number: '1-0001', sale: 'b1' })
    expect(payShows(sale, 'cash', 2_500_000)).toEqual({ stage: 'pay', basket: { lines, taxIn: true }, way: 'cash', ask: 2_500_000, number: '1-0001' }); expect(payShows({ id: 'b1', lines: [] }, 'cash', 0)).toBeUndefined()
  })
  it('takes the number the server says into the basket, asks again, and then has its code', async () => {
    const os = await selling(), first = await sitting(os), second = await sitting(os); expect(await first.show('sale-one', '1-0001')).toEqual(['1-0001', 'POS 1-0001'])
    const [told, none] = await second.show('sale-two', '1-0001'); expect(none).toBeUndefined(); const next = otherNumber('1-0001', { shown: { number: told } } as never); expect(next).toBe('1-0002'); expect(await second.show('sale-two', next!)).toEqual(['1-0002', 'POS 1-0002'])
    for (const [number, back] of [['1-0002', { shown: { number: '1-0002' } }], ['1-0002', {}], ['1-0002', { failed: true }], [undefined, { shown: { number: '1-0002' } }]] as const) expect(otherNumber(number, back as never)).toBeUndefined()
  })
  it('keeps the new number when something that was kept after it still says the old one', async () => {
    const os = await selling(), one = await sitting(os), two = await sitting(os); expect((await one.send('sale/X', await one.sale('X', '1-0001'))).status).toBe(200)
    const sold = await two.sale('A', '1-0001'), after = await two.made(() => two.box.patch('order', 'A', { note: 'Gói quà' })); expect(JSON.stringify(after)).toContain('1-0001')
    expect((await two.send('sale/A', turned(sold, '1-0001', '1-0002'))).status).toBe(200); expect((await two.send('after', after)).status).toBe(200); expect(numbersIn(os)).toEqual({ X: '1-0001', A: '1-0002' }); expect(os.box.one('order', 'A')?.note).toBe('Gói quà')
  })
  it('has the number again that it was put on hold with, so the code and the sale are one', () => {
    const box = new Box(memorySource(), bare({ name: 'Mẫu', lang: 'vi', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'ann', name: 'Ann' })), drawer = openDrawer(box, 'Quầy 1', 0) as Drawer
    expect(hold(box, { id: 'b1', lines, taxIn: true }, drawer)).toBeUndefined(); const { number } = box.one('order', 'b1')!, back = recall(box, 'b1', { id: 'b2', lines: [] }, drawer); if (typeof back === 'string') throw new Error(back)
    expect(back.number).toBe(number); expect(again(box.one('order', 'b1')!).number).toBe(number); expect(sell(box, back, [{ way: 'transfer', amount: 2_500_000 }], drawer)).toMatchObject({ number })
  })
  it('keeps the way that was tapped for all of it at what is due, when that changes', () => {
    expect(laid('transfer', 2_500_000, { transfer: 0, card: 0, debt: 0 })).toEqual({ transfer: 2_500_000, card: 0, debt: 0 }); expect(laid('transfer', 2_300_000, { transfer: 2_500_000, card: 0, debt: 0 })).toEqual({ transfer: 2_300_000, card: 0, debt: 0 })
    expect(laid('debt', -5, { transfer: 9, card: 0, debt: 0 })).toEqual({ transfer: 0, card: 0, debt: 0 }); expect(laid(undefined, 2_300_000, { transfer: 1_000_000, card: 0, debt: 0 })).toEqual({ transfer: 1_000_000, card: 0, debt: 0 })
  })
})
describe('a drawer that is closed', () => {
  const drawer = { id: 'd1', till: 'Quầy 1', currency: 'VND', by: 'ann', at: 1_000, float: 2_000_000, moves: [{ id: 'm1', dir: 'out', amount: 500_000, why: 'Ngân hàng', by: 'ann', at: 2_000 }], closed: { by: 'ann', at: 9_000, count: 2_700_000, expected: 2_700_000 } } as Drawer
  const pay = (id: string, amount: number, more: Partial<Payment> = {}) => ({ id, dir: 'in', way: 'cash', amount, currency: 'VND', at: 3_000, by: 'ann', drawer: 'd1', ...more }) as Payment, all = [pay('p1', 1_300_000), pay('p2', 100_000, { dir: 'back' }), pay('p3', 900_000, { way: 'transfer' })]
  it('is added up again from its entries', () => { expect(recount(drawer, all)).toEqual({ expected: 2_700_000, moved: 0, many: 4 }) })
  it('says so when a sale came in after it was closed', () => { expect(recount(drawer, [...all, pay('late', 450_000)])).toMatchObject({ expected: 3_150_000, moved: 450_000 }) })
  it('says nothing of one that is open or in a money it cannot count', () => { expect(recount({ ...drawer, closed: undefined }, all)).toBeUndefined(); expect(recount({ ...drawer, currency: 'EUR' }, all)).toBeUndefined() })
})
