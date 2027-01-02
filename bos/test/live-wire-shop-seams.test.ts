// Live-wire proofs: the three shop seams, driven through the running server's own routes. Every name, number and key here is made up.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { act, createElement as h } from 'react'
import { ToastProvider } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createVietnamCountryPack } from '../workspace/packages/vietnam/country-pack.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { packSummary, type CountryPack } from '../workspace/src/base/country-pack.ts'
import type { Change, Held, Order } from '../workspace/src/base/model.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { Sold } from '../workspace/src/orders/sold.tsx'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { WEBHOOK_HEADERS, signWebhookPayload } from '../workspace/src/storefront-webhooks/index.ts'
import { Webhooks } from '../workspace/src/shop-desk/webhooks.tsx'
import { createFakeTvanTransport, type EinvoiceService, type TvanTransport } from '../workspace/src/vn-einvoice/index.ts'
import { secondYes } from './second-yes.ts'
import { shopHeld } from './shop-goods.ts'

/** The one part of jsdom these tests use: a page to mount a screen in. */
type Page = new (html: string, at?: { url: string }) => { window: Window & typeof globalThis }
const { JSDOM } = createRequire(import.meta.url)('jsdom') as { JSDOM: Page }

// What goes out to another storefront is caught here: the address, the lines on top, the words, and the number it answers with.
const out = vi.hoisted(() => ({ sent: [] as { url: string; headers: Record<string, string>; body: string }[], answers: [] as number[] }))
vi.mock('../workspace/src/server/reach.ts', async (real) => ({ ...(await real<typeof import('../workspace/src/server/reach.ts')>()), openPost: () => async (url: URL, headers: Record<string, string>, body: string) => { out.sent.push({ url: url.href, headers, body }); return out.answers.shift() ?? 200 } }))

const AT = 'http://shop.test'
const folders: string[] = [], opened: Served[] = []
afterEach(async () => {
  vi.unstubAllGlobals(); out.sent.length = 0; out.answers.length = 0
  for (const os of opened.splice(0)) await os.close().catch(() => {})
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})
const folder = () => { const dir = mkdtempSync(join(tmpdir(), 'os-seams-')); folders.push(dir); return dir }
const send = (os: Served, method: string, path: string, body?: unknown, who = 'owner1') => os.fetch(new Request(AT + path, {
  method, headers: { 'x-who': who, ...(method === 'GET' ? {} : { origin: AT, 'content-type': 'application/json' }) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
}), '127.0.0.1')

const sale = (id: string): Order => ({
  id, number: `S-${id}`, who: 'Khách Mẫu', currency: 'VND', state: 'over', by: 'owner1', at: 1_700_000_000_000, taxIn: true, steps: [],
  lines: [{ id: 'l1', words: 'Mặt hàng A', count: 3, price: 110_000, tax: '10' }, { id: 'l2', words: 'Mặt hàng B', count: 1, price: 99_999, tax: '8' }],
} as unknown as Order)
const first = (): Held => {
  const held = bare({ name: 'Shop', currency: 'VND' }, { id: 'owner1', name: 'Minh' })
  return { ...held, person: [...held.person!, { ...held.person![0]!, id: 'owner2', name: 'Thu' }], house: [{ ...held.house![0]!, sellingPolicy: { editSoldInvoice: true } }], order: [sale('o1'), sale('o2')] } as Held
}
const service = (transport: TvanTransport): EinvoiceService => ({
  seller: { mst: '0100100008', legalName: 'Cửa Hàng Mẫu', address: '1 Đường Mẫu' }, series: 'C26TAA', sealKey: 'made-up-seal-key-for-tests', transport,
  sign: async (payload) => ({ signerCertSerial: 'CERT-TEST', signatureHash: payload.idempotencyKey, signedAtMs: Date.now() }),
})
async function open(dir: string, einvoice?: Partial<NonNullable<CountryPack['einvoice']>>) {
  const pack = createVietnamCountryPack() as CountryPack
  const os = await serve({ keep: sqliteKeep(dir), first, who: (request) => request.headers.get('x-who') ?? 'owner1', countryPack: { ...pack, einvoice: { sources: [], standIn: true, ...einvoice } } })
  opened.push(os)
  return os
}
const change = (os: Served, was: Order, now: Order) => send(os, 'POST', '/api/changes', { changes: [{ id: crypto.randomUUID(), of: 'order', item: was.id, was, now }] })
/** A return waits for the other owner, and is on the sale only after their yes. */
async function goesBack(os: Served, was: Order, back: NonNullable<Order['back']>) {
  expect((await change(os, was, { ...was, back })).status).toBe(202)
  expect(os.box.one('order', was.id)!.back).toBeUndefined()
  await secondYes(os, 'owner2')
  expect(os.box.one('order', was.id)!.back).toMatchObject(back)
}

describe('e-invoice desk', () => {
  // The last day the desk's format was the law.
  const LAST = Date.parse('2025-05-31T23:59:00+07:00'), NEXT = Date.parse('2025-06-01T00:00:00+07:00')
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: LAST }) })
  afterEach(() => { vi.useRealTimers() })
  it('is 403 while off and 503 when on with nobody to file them', async () => {
    expect((await send(await open(folder()), 'POST', '/api/pack/einvoice/issue', { order: 'o1' })).status).toBe(403)
    expect((await send(await open(folder(), { enabled: true }), 'POST', '/api/pack/einvoice/issue', { order: 'o1' })).status).toBe(503)
  })
  it('issues once to the dong, locks the sale, and still knows it after a restart', async () => {
    const dir = folder(), tvan = createFakeTvanTransport({ clockMs: Date.now }), on = { enabled: true, service: service(tvan) }
    let os = await open(dir, on)
    const made = await send(os, 'POST', '/api/pack/einvoice/issue', { order: 'o1' })
    expect([made.status, await made.clone().json()]).toMatchObject([201, { reference: '1C26TAA/00000001', status: 'submitted_tvan', total: 429_999 }])
    expect((await send(os, 'POST', '/api/pack/einvoice/issue', { order: 'o1' })).status).toBe(200)
    expect(tvan.submissions.size).toBe(1)
    await os.close(); opened.splice(0)
    os = await open(dir, on)
    const known = await (await send(os, 'POST', '/api/pack/einvoice/status', { order: 'o1' })).json() as { einvoice: string; invoices: { status: string }[] }
    expect(known).toMatchObject({ einvoice: '1C26TAA/00000001', invoices: [{ status: 'tax_authority_accepted' }] })
    expect((await send(os, 'POST', '/api/pack/einvoice/adjust', { order: 'o1', correction: 'nothing-filed' })).status).toBe(409)
  })
  it('sends a lost invoice again under the same number', async () => {
    const tvan = createFakeTvanTransport({ clockMs: Date.now }); let down = true
    const os = await open(folder(), { enabled: true, service: service({ ...tvan, issue: async (...said) => { if (down) throw new Error('down'); return tvan.issue(...said) } }) })
    expect((await send(os, 'POST', '/api/pack/einvoice/issue', { order: 'o1' })).status).toBe(502)
    down = false
    expect(await (await send(os, 'POST', '/api/pack/einvoice/issue', { order: 'o1' })).json()).toMatchObject({ reference: '1C26TAA/00000001', status: 'submitted_tvan' })
    expect(await (await send(os, 'POST', '/api/pack/einvoice/issue', { order: 'o2' })).json()).toMatchObject({ reference: '1C26TAA/00000002' })
  })
  /** Two sales, invoiced as 1 and 2 and accepted. */
  async function filed() {
    const on = { enabled: true, service: service(createFakeTvanTransport({ clockMs: Date.now })) }, os = await open(folder(), on)
    for (const order of ['o1', 'o2']) for (const step of ['issue', 'status']) expect((await send(os, 'POST', `/api/pack/einvoice/${step}`, { order })).ok).toBe(true)
    return os
  }
  const orderOf = (os: Served, id: string) => os.box.one('order', id)!
  it('refuses a changed price on an invoiced sale, and adjusts or replaces only what was filed', async () => {
    const os = await filed(), was = orderOf(os, 'o1')
    expect(was).toMatchObject({ einvoice: '1C26TAA/00000001', seller: 'owner1' })
    const refused = await change(os, was, { ...was, lines: was.lines.map((line) => ({ ...line, price: 1_000 })) })
    expect(refused.ok).toBe(false)
    expect((await change(os, was, { ...was, einvoice: '1C26TAA/00000009' })).ok).toBe(false)
    expect(orderOf(os, 'o1')).toEqual(was)

    await goesBack(os, was, [{ id: 'b1', by: 'owner1', at: 1_700_000_100_000, why: 'Hỏng', lines: [{ line: 'l1', count: 1 }] }])
    const adjusted = await send(os, 'POST', '/api/pack/einvoice/adjust', { order: 'o1', correction: 'b1' })
    expect([adjusted.status, await adjusted.json()]).toMatchObject([201, { reference: '1C26TAA/00000003', total: 110_000, adjustment: { direction: 'decrease', correction: 'b1' } }])
    expect((await send(os, 'POST', '/api/pack/einvoice/status', { order: 'o1' })).status).toBe(200)
    expect((await send(os, 'POST', '/api/pack/einvoice/adjust', { order: 'o1', correction: 'b1' })).status).toBe(409)

    const two = orderOf(os, 'o2')
    await goesBack(os, two, [{ id: 'b2', by: 'owner1', at: 1_700_000_100_000, lines: [{ line: 'l2', count: 1 }] }])
    const replaced = await send(os, 'POST', '/api/pack/einvoice/replace', { order: 'o2', correction: 'b2' })
    expect([replaced.status, await replaced.json()]).toMatchObject([201, { reference: '1C26TAA/00000004', total: 330_000, replaces: 'einv-C26TAA-00000002' }])
  })
  it('PLANTED: enforces Circular 32/2025 & Decree 70/2025 from 2025-06-01 (requires written agreement, bans silent cancel, refuses pre-2022)', async () => {
    const tvan = createFakeTvanTransport({ clockMs: Date.now })
    const os = await open(folder(), { enabled: true, service: service(tvan) })
    const rows = () => os.box.all('row').filter((one) => one.table === 'einvoices')

    // Pre-2022-07-01 date is refused before issuing or allocating any number
    vi.setSystemTime(Date.parse('2022-06-30T23:59:00+07:00'))
    expect((await send(os, 'POST', '/api/pack/einvoice/issue', { order: 'o1' })).status).toBe(409)
    expect(rows()).toEqual([])

    // From 2025-06-01 onwards, desk issues Circular 32/2025 (PBan 2.1.0), supports POS M-series & buyer CCCD
    vi.setSystemTime(NEXT)
    const issued = await send(os, 'POST', '/api/pack/einvoice/issue', {
      order: 'o1',
      series: 'C25MAA',
      buyer: { legalName: 'Khách lẻ POS', personalId: '001099000123' },
    })
    expect([issued.status, await issued.json()]).toMatchObject([
      201,
      { reference: '1C25MAA/00000001', schemaVersion: 'CIRCULAR_32_2025', xmlVersion: '2.1.0', isCashRegisterPos: true },
    ])
    expect((await send(os, 'POST', '/api/pack/einvoice/status', { order: 'o1' })).status).toBe(200)

    const one = orderOf(os, 'o1')
    await goesBack(os, one, [{ id: 'b2', by: 'owner1', at: 1_700_000_100_000, why: 'Trả một phần', lines: [{ line: 'l1', count: 1 }] }])

    // Decree 70/2025: adjust or replace WITHOUT writtenAgreement is refused (422) and makes zero cancel calls
    const before = structuredClone(rows())
    for (const what of ['adjust', 'replace']) {
      const no = await send(os, 'POST', `/api/pack/einvoice/${what}`, { order: 'o1', correction: 'b2' })
      expect(no.status).toBe(422)
    }
    expect(rows()).toEqual(before)
    expect([...tvan.submissions.values()].every((s) => !s.cancelled)).toBe(true)

    // Decree 70/2025: replace WITH writtenAgreement succeeds directly (tax_authority_accepted -> replaced) WITHOUT calling transport.cancel
    const replaced = await send(os, 'POST', '/api/pack/einvoice/replace', {
      order: 'o1',
      correction: 'b2',
      writtenAgreement: { documentNo: 'BBTT-2025-001', signedAtMs: NEXT, reason: 'Trả một phần theo biên bản', buyerConfirmed: true },
    })
    expect([replaced.status, await replaced.json()]).toMatchObject([
      201,
      { schemaVersion: 'CIRCULAR_32_2025', replaces: 'einv-C25MAA-00000001', writtenAgreement: { documentNo: 'BBTT-2025-001' } },
    ])
    expect([...tvan.submissions.values()].every((s) => !s.cancelled)).toBe(true)
    const statusAfter = await (await send(os, 'POST', '/api/pack/einvoice/status', { order: 'o1' })).json() as { invoices: { status: string }[] }
    expect(statusAfter.invoices.map((i) => i.status)).toEqual(['replaced', 'tax_authority_accepted'])
  })
  it('PLANTED: issues nothing once a register row was edited, or taken away', async () => {
    const os = await filed(), row = os.box.one('row', 'einv-C26TAA-00000001')!
    const plant = async (was: unknown, now: unknown) => { expect((await send(os, 'POST', '/api/changes', { changes: [{ id: crypto.randomUUID(), of: 'row', item: row.id, was, now }] })).status).toBe(200) }
    const false_ = { ...row, values: { ...row.values, record: String(row.values.record).replace('"$vnd":"429999"', '"$vnd":"9999"') } }
    expect(false_.values.record).not.toBe(row.values.record)
    await plant(row, false_)
    const edited = await send(os, 'POST', '/api/pack/einvoice/status', { order: 'o1' })
    expect([edited.status, ((await edited.json()) as { why: string }).why]).toEqual([409, expect.stringContaining('changed by hand')])
    await plant(false_, null)
    expect((await send(os, 'POST', '/api/pack/einvoice/status', { order: 'o1' })).status).toBe(409)
  })
  it('refuses a house whose sales may not carry a number, before anything is signed', async () => {
    const os = await open(folder(), { enabled: true, service: service(createFakeTvanTransport({ clockMs: Date.now })) }), house = os.box.one('house', 'house')!
    await os.write('owner1', [{ id: 'policy', of: 'house', item: 'house', was: house, now: { ...house, sellingPolicy: { editSoldInvoice: false } } } as Change])
    expect((await send(os, 'POST', '/api/pack/einvoice/issue', { order: 'o1' })).status).toBe(409)
    expect(os.box.all('row').filter((one) => one.table === 'einvoices')).toEqual([])
  })
  it.each([
    ['vi', ['Số lượng của “Mặt hàng A” trên hoá đơn phải là số nguyên.', '“Mặt hàng A” chưa có thuế suất GTGT.', 'Hoá đơn cần ít nhất một dòng hàng.']],
    ['en', ['"Mặt hàng A": only whole counts can stand on a tax invoice.', '"Mặt hàng A" has no VAT rate.', 'At least one invoice line is required.']],
  ] as const)('says in %s which line stops an invoice, and gives out no number', async (lang, says) => {
    const os = await open(folder(), { enabled: true, service: service(createFakeTvanTransport({ clockMs: Date.now })) }), [line] = sale('o1').lines
    os.box.patch('house', 'house', { lang })
    for (const [n, lines] of [[{ ...line!, count: 1.5 }], [{ ...line!, tax: '' }], []].entries()) {
      os.box.put('order', { ...sale(`odd${n}`), lines } as Order)
      const said = await send(os, 'POST', '/api/pack/einvoice/issue', { order: `odd${n}` })
      expect([said.status, await said.json()]).toEqual([422, expect.objectContaining({ why: says[n] })])
    }
    expect(os.box.all('row').filter((one) => one.table === 'einvoices')).toEqual([])
  })
  it('offers an owner the next step on the sold sale, and the hand-typed number only where the desk is off', async () => {
    const { window } = new JSDOM('<main></main>')
    for (const [name, value] of Object.entries({ window, document: window.document, HTMLElement: window.HTMLElement, Element: window.Element, Node: window.Node })) vi.stubGlobal(name, value)
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const { createRoot } = await import('react-dom/client'), asked: unknown[] = []
    vi.stubGlobal('fetch', async (path: string, { body }: { body: string }) => { asked.push([path, JSON.parse(body)]); return Response.json({ why: 'No service here' }, { status: 503 }) })
    const draw = async (enabled: boolean, order: Order, state?: string, press?: string) => {
      const pack = { ...createVietnamCountryPack(), einvoice: { sources: [], standIn: true, enabled } } as unknown as CountryPack
      const row = { id: 'einv-C26TAA-00000001', table: 'einvoices', order: 1, by: 'owner1', at: 1, made: 1, values: { number: '1C26TAA/00000001', order: order.id, state } }
      const box = new Box({ ...memorySource(), pack: { summary: packSummary(pack) } } as never, { ...first(), order: [order], row: state ? [row] : [] } as Held)
      const host = window.document.createElement('div'), root = createRoot(host)
      act(() => { root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(Sold, { order, children: () => null })))) })
      if (press) await act(async () => { [...host.querySelectorAll('button')].find((one) => one.textContent === press)!.click() })
      const said = host.textContent ?? ''
      act(() => { root.unmount() })
      return said
    }
    const filed_ = { ...sale('o1'), einvoice: '1C26TAA/00000001' }
    expect(await draw(true, sale('o1'))).toContain('Issue e-invoice')
    expect(await draw(true, sale('o1'))).not.toContain('Record issued invoice')
    expect(await draw(false, sale('o1'))).toContain('Record issued invoice')
    expect(await draw(false, sale('o1'))).not.toContain('Issue e-invoice')
    expect(await draw(true, filed_, 'submitted_tvan')).toMatch(/Sent to the tax office.*Check status/)
    expect(await draw(true, { ...filed_, back: [{ id: 'b1', by: 'owner1', at: 2, lines: [{ line: 'l1', count: 1 }] }] }, 'tax_authority_accepted')).toContain('Issue adjustment invoice')
    expect(await draw(true, sale('o1'), undefined, 'Issue e-invoice')).toContain('No service here')
    expect(asked).toEqual([['/api/pack/einvoice/issue', { order: 'o1' }]])
  })
})

describe('storefront webhooks', () => {
  const shopFirst = (): Held => { const held = shopHeld(), me = held.person![0]!; return { ...held, person: [me, { ...me, id: 'bob', name: 'Bob', access: 'member' }] } as Held }
  const openWeb = async (dir: string) => { const os = await serve({ keep: sqliteKeep(dir), first: shopFirst }); opened.push(os); return os }
  const enter = async (os: Served, who: string) => {
    const link = (await os.link(who)).split('/').at(-1), said = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT, 'content-type': 'application/json' }, body: JSON.stringify({ link }) }), '127.0.0.1')
    expect(said.status).toBe(200); return said.headers.get('set-cookie')!.split(';')[0]!
  }
  const desk = (os: Served, cookie: string, body?: object, origin = AT) => os.fetch(new Request(`${AT}/s/webhooks`, body ? { method: 'POST', headers: { cookie, origin, 'content-type': 'application/json' }, body: JSON.stringify(body) } : { headers: { cookie } }), '127.0.0.1')
  const event = (more: object = {}) => ({ eventId: 'ev-1', channelId: 'web-2', eventType: 'order_created', orderId: 'W-1', occurredAtMs: Date.now(), lines: [{ sku: 'AL-20', quantity: 2 }], ...more })
  const deliver = async (os: Served, secret: string, said: object, { at = Date.now(), sent, to = 'web-2' }: { at?: number; sent?: string; to?: string } = {}) => {
    const rawBody = JSON.stringify(said), got = await os.fetch(new Request(`${AT}/s/webhooks/${to}`, { method: 'POST', headers: { 'content-type': 'application/json', [WEBHOOK_HEADERS.at]: String(at), [WEBHOOK_HEADERS.signature]: signWebhookPayload({ secret, timestampMs: at, rawBody }) }, body: sent ?? rawBody }), '127.0.0.9')
    return [got.status, await got.json()] as [number, Record<string, unknown>]
  }
  const start = async (more: object = {}) => {
    const dir = folder(), os = await openWeb(dir), cookie = await enter(os, 'me'), said = await desk(os, cookie, { do: 'open', channel: 'web-2', ...more }), { secret } = await said.json() as { secret: string }
    expect(said.status).toBe(200); expect(secret).toMatch(/^[0-9a-f]{64}$/)
    return { dir, os, cookie, secret }
  }
  const left = (os: Served) => os.box.one('row', 'pan')!.values.left

  it('lets only an owner of the house open a channel, and says its secret once', async () => {
    const { os, cookie, secret } = await start()
    expect(await (await desk(os, cookie)).text()).not.toContain(secret)
    expect((await desk(os, await enter(os, 'bob'))).status).toBe(404)
    expect((await desk(os, '')).status).toBe(404)
    expect((await desk(os, cookie, { do: 'open', channel: 'web-3' }, 'http://other.test')).status).toBe(403)
    expect([(await desk(os, cookie, { do: 'open', channel: 'No Name' })).status, (await desk(os, cookie, { do: 'open', channel: 'web-3', url: 'http://plain.example.com' })).status]).toEqual([422, 422])
    expect(await (await desk(os, cookie)).json()).toMatchObject({ at: `${AT}/s/webhooks/`, channels: [{ id: 'web-2', url: null }] })
  })
  it('writes one order at our own price, however often and under whatever number it is delivered', async () => {
    const { dir, os, secret } = await start(), was = left(os), said = event({ price: 1, total: 1, lines: [{ sku: 'AL-20', quantity: 2, price: 1 }] })
    const [status, answer] = await deliver(os, secret, said)
    expect([status, answer]).toMatchObject([200, { status: 'applied', did: 'created' }])
    const order = os.box.all('order')[0]!
    expect(order.lines.map(({ count, price }) => [count, price])).toEqual([[2, 3800]])
    expect(order).toMatchObject({ who: 'Web guest', number: answer.order })
    expect(await deliver(os, secret, said)).toMatchObject([200, { status: 'duplicate', order: answer.order }])
    expect(await deliver(os, secret, event({ eventId: 'ev-2' }))).toMatchObject([200, { status: 'duplicate', order: answer.order }])
    expect(await deliver(os, secret, event({ eventId: 'ev-3', lines: [{ sku: 'AL-20', quantity: 3 }] }))).toMatchObject([409, { error: 'ORDER_CONFLICT' }])
    await os.close(); opened.splice(opened.indexOf(os), 1)
    const again = await openWeb(dir)
    expect(await deliver(again, secret, said)).toMatchObject([200, { status: 'duplicate', order: answer.order }])
    expect(await deliver(again, secret, event({ lines: [{ sku: 'AL-20', quantity: 9 }] }))).toMatchObject([409, { error: 'WEBHOOK_PAYLOAD_CONFLICT' }])
    expect(again.box.all('order')).toHaveLength(1); expect(left(again)).toBe(left(os)); expect(was).toBe(12)
  })
  it('PLANTED: a changed body, a wrong secret, an old seal, a strange channel and an unknown code write nothing', async () => {
    const { os, secret } = await start(), said = event(), none = async (got: Promise<[number, Record<string, unknown>]>, status: number, error?: string) => { expect(await got).toMatchObject([status, error ? { error } : {}]); expect(os.box.all('order')).toEqual([]) }
    await none(deliver(os, secret, said, { sent: JSON.stringify({ ...said, lines: [{ sku: 'AL-20', quantity: 1 }] }) }), 401, 'WEBHOOK_SIGNATURE_INVALID')
    await none(deliver(os, 'f'.repeat(64), said), 401)
    await none(deliver(os, secret, said, { at: Date.now() - 3_600_000 }), 401, 'WEBHOOK_TIMESTAMP_EXPIRED')
    await none(deliver(os, secret, said, { to: 'web-9' }), 401)
    await none(deliver(os, secret, event({ lines: [{ sku: 'AL-20', quantity: 1 }, { sku: 'NOT-OURS', quantity: 1 }] })), 422, 'UNKNOWN_SKU')
    await none(deliver(os, secret, event({ lines: [{ sku: 'BK-103', quantity: 1 }] })), 409, 'NOT_AVAILABLE')
    expect(await deliver(os, secret, said)).toMatchObject([200, { status: 'applied' }])
  })
  it('calls an order off as a whole, and leaves money and parts to a person', async () => {
    const { os, secret } = await start(); await deliver(os, secret, event())
    const order = () => os.box.all('order')[0]!, before = order()
    expect(await deliver(os, secret, event({ eventId: 'ev-r', eventType: 'order_refunded' }))).toMatchObject([200, { did: 'asked' }])
    expect(await deliver(os, secret, event({ eventId: 'ev-p', eventType: 'order_cancelled', lines: [{ sku: 'AL-20', quantity: 1 }] }))).toMatchObject([200, { did: 'asked' }])
    expect(order()).toMatchObject({ state: before.state, lines: before.lines })
    expect(os.box.all('turn').filter((one) => JSON.stringify(one).includes('Nothing was changed'))).toHaveLength(2)
    expect(await deliver(os, secret, event({ eventId: 'ev-c', eventType: 'order_cancelled' }))).toMatchObject([200, { did: 'cancelled' }])
    expect(order().state).toBe('cancelled')
    expect(await deliver(os, secret, event({ eventId: 'ev-x', eventType: 'order_cancelled', orderId: 'W-9' }))).toMatchObject([409, { error: 'UNKNOWN_ORDER' }])
  })
  it('tells the other storefront what is left and what it costs, signed, and again after it answered 500', async () => {
    const { os, secret } = await start({ url: 'https://hooks.example.com/in' }), about = (sku: string) => out.sent.map((one) => JSON.parse(one.body) as Record<string, unknown>).filter((one) => one.sku === sku)
    await vi.waitFor(() => { expect(about('AL-20').map((one) => one.eventType).sort()).toEqual(['price_updated', 'stock_updated']) }, 8_000)
    expect(about('AL-20')).toContainEqual(expect.objectContaining({ eventType: 'price_updated', priceMinor: '3800', currency: 'GBP' }))
    for (const { url, headers, body } of out.sent) { expect(url).toBe('https://hooks.example.com/in'); expect(headers[WEBHOOK_HEADERS.signature]).toBe(signWebhookPayload({ secret, timestampMs: Number(headers[WEBHOOK_HEADERS.at]), rawBody: body })) }
    out.sent.length = 0; out.answers.push(500)
    await deliver(os, secret, event())
    await vi.waitFor(() => { expect(about('AL-20').length).toBeGreaterThanOrEqual(2) }, 15_000)
    expect(about('AL-20').every((one) => one.eventType === 'stock_updated' && one.availableQty === '10')).toBe(true)
    expect(new Set(about('AL-20').map((one) => one.eventId)).size).toBe(1); expect(out.sent).toHaveLength(2)
  }, 40_000)
  it('shows an owner the channels, and the secret of a new one', async () => {
    const { os, cookie } = await start(), dom = new JSDOM('<!doctype html><div id="root"></div>', { url: AT })
    for (const name of ['window', 'document', 'location', 'HTMLElement', 'Element', 'Node'] as const) vi.stubGlobal(name, dom.window[name]); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal('fetch', (to: string, more: RequestInit = {}) => os.fetch(new Request(new URL(to, AT), { ...more, headers: { ...(more.headers as Record<string, string>), cookie, origin: AT } }), '127.0.0.1'))
    const { createRoot } = await import('react-dom/client'), host = dom.window.document.getElementById('root')!, root = createRoot(host), box = new Box({ ...memorySource(), rules: {} } as never, shopFirst())
    await act(async () => { root.render(h(BoxContext, { value: box }, h(Webhooks, { site: os.box.one('site', 'shop')! }))) })
    await vi.waitFor(async () => { await act(async () => {}); expect(host.textContent).toContain('web-2') })
    expect(host.textContent).toContain(`${AT}/s/webhooks/web-2`)
    await act(async () => { [...host.querySelectorAll('button')].find((one) => one.textContent === 'New secret')!.click() })
    await vi.waitFor(async () => { await act(async () => {}); expect(host.textContent).toMatch(/[0-9a-f]{64}/) })
    act(() => { root.unmount() })
  })
})

describe('daily figures beside the old system', () => {
  const HOUR = 3_600_000, noon = new Date(); noon.setHours(12, 0, 0, 0)
  const back = (n: number) => { const at = new Date(noon); at.setDate(at.getDate() - n); return at.getTime() }
  const D3 = dayKey(back(3)), D2 = dayKey(back(2)), D1 = dayKey(back(1))
  const goods = { id: 'goods', name: 'Goods', one: 'thing', icon: 'Package', order: 1, by: 'owner1', at: 1, views: [], stock: { field: 'left', moves: [] }, sell: { price: 'price', code: 'code' },
    fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'left', name: 'Left', type: 'number' }] }
  // Day 3: SO-1 sold with 20,000 off and paid in cash. Day 2: SO-2 sold, sent with a driver; one piece of SO-1 comes back and is paid back. Day 1: the driver brings the money of SO-2.
  const books = (): Held => {
    const held = first(), order = (id: string, number: string, n: number, more: object) => ({ ...sale(id), id, number, at: back(n), ...more })
    const pay = (id: string, on: string, n: number, more: object) => ({ id, dir: 'in', way: 'cash', for: 'rest', amount: 0, currency: 'VND', order: on, by: 'owner1', at: back(n) + HOUR, ...more })
    return { ...held, person: [held.person![0]!, { ...held.person![0]!, id: 'bob', name: 'Bob', access: 'member' }], table: [...(held.table ?? []), goods], row: [...(held.row ?? []), { id: 'r1', table: 'goods', values: { name: 'Mặt hàng A', price: 110_000, code: 'AA-1', left: { n: 7, at: back(5), on: dayKey(back(5)), by: 'owner1' } }, by: 'owner1', at: back(5), slips: [{ id: 's1', n: 4, at: back(1), by: 'owner1' }] },
        // Typed in once and never moved since.
        { id: 'r2', table: 'goods', values: { name: 'Mặt hàng B', price: 99_999, code: 'BB-2', left: 5 }, by: 'owner1', at: back(5) }],
      order: [order('o1', 'SO-1', 3, { off: { cents: 20_000 }, back: [{ id: 'b1', by: 'owner1', at: back(2), lines: [{ line: 'l2', count: 1 }] }] }), order('o2', 'SO-2', 2, {}), order('o3', 'SO-3', 2, { state: 'cancelled' })],
      payment: [pay('p1', 'o1', 3, { amount: 409_999 }), pay('p2', 'o1', 2, { dir: 'back', way: 'transfer', amount: 95_348 }), pay('p3', 'o2', 1, { amount: 429_999 })],
      transit: [{ id: 't1', how: 'carrier', cents: 429_999, currency: 'VND', order: 'o2', on: D2, by: 'owner1', at: back(2) + HOUR }] } as unknown as Held
  }
  const line = (orderId: string, more: object) => ({ orderId, grossSalesVnd: '0', discountVnd: '0', returnsVnd: '0', netRevenueVnd: '0', cashCollectedVnd: '0', bankCollectedVnd: '0', codCollectedVnd: '0', ...more })
  // What the old system printed, worked out by hand.
  const printed: Record<string, { orders: object[]; left: string }> = {
    [D3]: { left: '7', orders: [line('SO-1', { grossSalesVnd: '429999', discountVnd: '20000', netRevenueVnd: '409999', cashCollectedVnd: '409999' })] },
    [D2]: { left: '7', orders: [line('SO-1', { returnsVnd: '95348', netRevenueVnd: '-95348', bankCollectedVnd: '-95348' }), line('SO-2', { grossSalesVnd: '429999', netRevenueVnd: '429999' })] },
    [D1]: { left: '11', orders: [line('SO-2', { codCollectedVnd: '429999' })] },
  }
  const run = (...args: string[]) => { const { status, stdout, stderr } = spawnSync(process.execPath, [fileURLToPath(new URL('../bin/before-after.mjs', import.meta.url)), ...args], { encoding: 'utf8' }); return { status, said: stdout + stderr } }
  async function week() {
    const os = await serve({ keep: sqliteKeep(folder()), first: books, who: (request) => request.headers.get('x-who') ?? 'owner1', countryPack: createVietnamCountryPack() as CountryPack }); opened.push(os)
    const dir = folder()
    for (const [localDay, { orders, left }] of Object.entries(printed)) {
      const answer = await send(os, 'GET', `/api/pack/figures/${localDay}`), ours = await answer.text()
      expect([answer.status, ours]).toEqual([200, expect.any(String)])
      writeFileSync(join(dir, `agency-os-${localDay}.json`), ours)
      writeFileSync(join(dir, `legacy-${localDay}.json`), JSON.stringify({ source: 'legacy', businessId: 'Shop', localDay, orders, stockBySku: [{ sku: 'AA-1', onHandQty: left }, { sku: 'BB-2', onHandQty: 5 }] }))
    }
    return { os, dir }
  }
  const plant = (dir: string, name: string, was: string, now: string) => { const file = join(dir, name), text = readFileSync(file, 'utf8'); expect(text).toContain(was); writeFileSync(file, text.replace(was, now)) }

  it('is ready only when the real books match the old system for as many days as asked', async () => {
    const { dir } = await week()
    expect(run('--shadow', dir, '--days', '3')).toEqual({ status: 0, said: `${D3}  matches\n${D2}  matches\n${D1}  matches\nREADY: 3 of 3 matching days in a row up to ${D1}\n` })
    const early = run('--shadow', dir, '--days', '2', '--as-of', D3)
    expect([early.status, early.said]).toEqual([3, expect.stringContaining('NOT READY: 1 of 2')])
  })
  it('PLANTED: one đồng, one piece, a missing order or a missing day stops it, and it says which', async () => {
    const { dir } = await week()
    plant(dir, `legacy-${D1}.json`, '"codCollectedVnd":"429999"', '"codCollectedVnd":"429998"')
    const drift = run('--shadow', dir, '--days', '3')
    expect(drift.status).toBe(1)
    expect(drift.said).toContain('order SO-2: codCollectedVnd old 429998, Agency OS 429999 (+1)')
    expect(drift.said).toContain(`NOT READY: 0 of 3 matching days in a row up to ${D1}`)
    expect(JSON.parse(run('--shadow', dir, '--days', '3', '--json').said)).toMatchObject({ cutoverSafe: false, consecutiveCleanDays: 0, days: [{ status: 'matched' }, { status: 'matched' }, { status: 'drifted', report: { totalAbsVndDrift: '2' } }] })
    plant(dir, `legacy-${D1}.json`, '429998', '429999')
    plant(dir, `legacy-${D2}.json`, '"onHandQty":"7"', '"onHandQty":"8"')
    plant(dir, `legacy-${D2}.json`, '"SO-2"', '"SO-9"')
    const other = run('--shadow', dir, '--days', '3')
    expect(other.status).toBe(1)
    for (const said of ['order SO-9: only in the old system', 'order SO-2: only in Agency OS', 'stock AA-1: old 8, Agency OS 7 (-1)', 'NOT READY: 1 of 3']) expect(other.said).toContain(said)
    rmSync(join(dir, `legacy-${D2}.json`))
    expect(run('--shadow', dir, '--days', '3')).toMatchObject({ status: 1, said: expect.stringContaining(`${D2}  FAILED  no legacy-${D2}.json`) })
    plant(dir, `legacy-${D1}.json`, '"429999"', '429999.5')
    expect(run('--shadow', dir, '--days', '3')).toMatchObject({ status: 2, said: expect.stringContaining(`legacy-${D1}.json: SO-2 codCollectedVnd must be a whole number.`) })
  })
  it('gives a finished day to an owner and to nobody else', async () => {
    const { os } = await week()
    expect((await send(os, 'GET', `/api/pack/figures/${D1}`, undefined, 'bob')).status).toBe(403)
    expect([(await send(os, 'GET', `/api/pack/figures/${dayKey(Date.now())}`)).status, (await send(os, 'GET', '/api/pack/figures/2026-02-30')).status]).toEqual([409, 422])
  })
})
