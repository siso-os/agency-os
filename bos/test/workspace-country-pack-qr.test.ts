// Real end-to-end tests for CountryPack transfer QR on till receipts and invoices:
// - Pack off: nothing changes on server or screen.
// - Pack on: receipt and invoice show QR, "money arrived" books once through the server, and undo reverses it.
// - Real Chromium browser test at 390 px in Vietnamese.
import { createServer, type Server } from 'node:http'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Browser } from 'playwright-core'
import { build, type Rolldown } from 'vite'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { createVietnamCountryPack } from '../workspace/packages/vietnam/country-pack.ts'
import { chromePath } from '../bin/look/run.mjs'
import { bare } from '../workspace/src/bare.ts'
import type { Bill, Held, Order, Person } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { secondYes, waiting } from './second-yes.ts'

const AT = 'http://shop.test'
const folders: string[] = []
const opened: Served[] = []
const servers: Server[] = []

afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.()
    await new Promise<void>((done) => s.close(() => done()))
  }
  for (const os of opened.splice(0)) await os.close().catch(() => {})
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const folder = () => {
  const dir = mkdtempSync(join(tmpdir(), 'os-vn-qr-'))
  folders.push(dir)
  return dir
}

const PERSON = (id: string, part: Partial<Person> = {}): Person => ({
  id,
  name: id,
  role: '',
  team: '',
  email: `${id}@shop.test`,
  access: 'member',
  ...part,
})

function makeHeld(lang: 'en' | 'vi' = 'vi'): Held {
  const base = bare({ name: 'Tiệm Gốm Nam', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'owner1', name: 'Minh' })
  const house = {
    ...base.house![0]!,
    lang,
    payto: { holder: 'TIEM GOM NAM', number: '0011001234567', bank: 'VCB' },
  }
  const order: Order = {
    id: 'ord-1',
    number: 'S001',
    who: 'Khách Lẻ',
    state: 'over',
    currency: 'VND',
    lines: [{ id: 'l1', words: 'Bình gốm men ngọc', count: 1, price: 250_000, tax: '0' }],
    steps: [{ id: 'st1', to: 'over', by: 'owner1', at: 1 }],
    by: 'owner1',
    at: 1,
  }
  const bill1: Bill = {
    id: 'bill-1',
    way: 'in',
    number: 'HD001',
    who: 'Công ty Mẫu',
    lines: [{ id: 'bl1', words: 'Bộ ấm trà', count: 2, price: 200_000 }],
    tax: '0',
    currency: 'VND',
    sent: '2026-12-27',
    due: '2027-01-10',
    state: 'sent',
    by: 'owner1',
    at: 1,
  }
  const bill2: Bill = {
    id: 'bill-2',
    way: 'in',
    number: 'HD002',
    who: 'Công ty Hai',
    lines: [{ id: 'bl2', words: 'Khay trà', count: 1, price: 150_000 }],
    tax: '0',
    currency: 'VND',
    sent: '2026-12-27',
    due: '2027-01-10',
    state: 'sent',
    by: 'owner1',
    at: 2,
  }
  return {
    ...base,
    house: [house],
    person: [...base.person!, PERSON('staff1'), PERSON('owner2', { access: 'owner' })],
    order: [order],
    bill: [bill1, bill2],
  }
}

async function req(os: Served, method: string, path: string, body?: unknown, who = 'owner1') {
  return os.fetch(
    new Request(AT + path, {
      method,
      headers: {
        'x-who': who,
        ...(method === 'GET' ? {} : { origin: AT, 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    '127.0.0.1',
  )
}

describe('CountryPack transfer QR server API', () => {
  it('pack off: /hello exposes no pack and /pack endpoints return 404', async () => {
    const os = await serve({
      keep: sqliteKeep(folder()),
      first: () => makeHeld('vi'),
      who: (r) => r.headers.get('x-who') ?? 'owner1',
    })
    opened.push(os)

    const hello = (await (await req(os, 'GET', '/api/hello')).json()) as { pack?: unknown }
    expect(hello.pack).toBeUndefined()

    const built = await req(os, 'POST', '/api/pack/transfer-qr/build', { kind: 'invoice', bill: 'bill-1' })
    expect(built.status).toBe(404)
  })

  it('pack on: builds VietQR, books payment once idempotently, rejects reuse, and supports undo', async () => {
    const os = await serve({
      keep: sqliteKeep(folder()),
      first: () => makeHeld('vi'),
      countryPack: createVietnamCountryPack(),
      who: (r) => r.headers.get('x-who') ?? 'owner1',
    })
    opened.push(os)

    const hello = (await (await req(os, 'GET', '/api/hello')).json()) as { pack?: { id: string; transferQr: boolean } }
    expect(hello.pack?.id).toBe('pack-vn-sea')
    expect(hello.pack?.transferQr).toBe(true)

    const anonOs = await serve({
      keep: sqliteKeep(folder()),
      first: () => makeHeld('vi'),
      countryPack: createVietnamCountryPack(),
      who: () => null,
    })
    opened.push(anonOs)
    const anonHello = (await (await req(anonOs, 'GET', '/api/hello')).json()) as { who: string | null; pack?: unknown }
    expect(anonHello.who).toBeNull()
    expect(anonHello.pack).toBeUndefined()

    // 1. Build VietQR for both receipt and invoice
    const receiptQr = (await (
      await req(os, 'POST', '/api/pack/transfer-qr/build', { kind: 'receipt', order: 'ord-1' })
    ).json()) as { ready: boolean; payload?: string; reference?: string; amountMinor?: number; proofOfPayment?: boolean }
    expect(receiptQr.ready).toBe(true)
    expect(receiptQr.payload).toMatch(/^000201/)
    expect(receiptQr.reference).toBe('POS S001')
    expect(receiptQr.amountMinor).toBe(250_000)
    expect(receiptQr.proofOfPayment).toBe(false)

    const invQr = (await (
      await req(os, 'POST', '/api/pack/transfer-qr/build', { kind: 'invoice', bill: 'bill-1' })
    ).json()) as { ready: boolean; payload?: string; reference?: string; amountMinor?: number }
    expect(invQr.ready).toBe(true)
    expect(invQr.reference).toBe('INV HD001')
    expect(invQr.amountMinor).toBe(400_000)

    // 2. Book "money arrived" once on invoice; second call with same bankTxnId is idempotent
    const badAmount = await req(os, 'POST', '/api/pack/transfer-qr/arrive', {
      kind: 'invoice',
      bill: 'bill-1',
      bankTxnId: 'FT-BAD',
      paidAmountMinor: 100_000,
    })
    expect(badAmount.status).toBe(400)

    const first = (await (
      await req(os, 'POST', '/api/pack/transfer-qr/arrive', {
        kind: 'invoice',
        bill: 'bill-1',
        bankTxnId: 'FT26361001',
      })
    ).json()) as { payment: { id: string; amount: number; key: string }; duplicate: boolean }
    expect(first.duplicate).toBe(false)
    expect(first.payment.amount).toBe(400_000)
    expect(os.box.one('bill', 'bill-1')?.state).toBe('paid')
    expect(os.box.all('payment').length).toBe(1)

    const second = (await (
      await req(os, 'POST', '/api/pack/transfer-qr/arrive', {
        kind: 'invoice',
        bill: 'bill-1',
        bankTxnId: 'FT26361001',
      })
    ).json()) as { payment: { id: string }; duplicate: boolean }
    expect(second.duplicate).toBe(true)
    expect(second.payment.id).toBe(first.payment.id)
    expect(os.box.all('payment').length).toBe(1)

    // Reusing the same bankTxnId on another invoice is rejected (409)
    const reused = await req(os, 'POST', '/api/pack/transfer-qr/arrive', {
      kind: 'invoice',
      bill: 'bill-2',
      bankTxnId: 'FT26361001',
    })
    expect(reused.status).toBe(409)

    // 3. Undo reverses the payment and flips invoice back to sent
    const noReason = await req(os, 'POST', '/api/pack/transfer-qr/undo', {
      paymentId: first.payment.id,
      reason: '   ',
    })
    expect(noReason.status).toBe(400)

    const undo = { paymentId: first.payment.id, reason: 'Khách chuyển nhầm' }
    const pending = await req(os, 'POST', '/api/pack/transfer-qr/undo', undo)
    expect(pending.status).toBe(202)
    const [deed] = waiting(os)
    expect(deed?.by).toBe('owner1')
    expect(await pending.json()).toMatchObject({ asked: { deed: deed!.id, words: expect.any(String) } })
    expect(os.box.one('bill', 'bill-1')?.state).toBe('paid')
    await expect(secondYes(os, 'owner1', deed)).rejects.toMatchObject({ status: 403 })
    expect(waiting(os)).toEqual([deed])
    expect(os.box.all('payment').some(p => p.turns === first.payment.id)).toBe(false)

    await secondYes(os, 'owner2', deed)
    expect(waiting(os)).toHaveLength(0)
    const reversals = os.box.all('payment').filter(p => p.turns === first.payment.id)
    expect(reversals).toMatchObject([{ dir: 'back', turns: first.payment.id }])
    expect(os.box.one('bill', 'bill-1')?.state).toBe('sent')
    const repeated = await req(os, 'POST', '/api/pack/transfer-qr/undo', undo)
    expect(await repeated.json()).toMatchObject({ duplicate: true, reversal: { id: reversals[0]!.id } })

    // Reusing the undone bankTxnId is refused, while a new bankTxnId can book again
    const reuseUndone = await req(os, 'POST', '/api/pack/transfer-qr/arrive', {
      kind: 'invoice',
      bill: 'bill-1',
      bankTxnId: 'FT26361001',
    })
    expect(reuseUndone.status).toBe(409)

    const rebooked = await req(os, 'POST', '/api/pack/transfer-qr/arrive', {
      kind: 'invoice',
      bill: 'bill-1',
      bankTxnId: 'FT26361009',
    })
    expect(rebooked.status).toBe(200)
    expect(os.box.one('bill', 'bill-1')?.state).toBe('paid')

    // 4. Tenant/role guard: member without bill visibility cannot generate QR for bill-1
    const hidden = await req(os, 'POST', '/api/pack/transfer-qr/build', { kind: 'invoice', bill: 'bill-1' }, 'staff1')
    expect(hidden.status).toBe(404)
  })
})

const harnessCode = `
import ${JSON.stringify(new URL('../workspace/src/workspace.css', import.meta.url).pathname)}
import { createElement as h, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider } from '@siso-blocks/ui'
import { Box, BoxContext } from ${JSON.stringify(new URL('../workspace/src/base/box.ts', import.meta.url).pathname)}
import { findServer, serverSource } from ${JSON.stringify(new URL('../workspace/src/base/server.ts', import.meta.url).pathname)}
import { Receipt } from ${JSON.stringify(new URL('../workspace/src/till/receipt.tsx', import.meta.url).pathname)}
import { Paper } from ${JSON.stringify(new URL('../workspace/src/money/paper.tsx', import.meta.url).pathname)}
import { useOne } from ${JSON.stringify(new URL('../workspace/src/base/box.ts', import.meta.url).pathname)}

function InvoiceView({ id }) {
  const bill = useOne('bill', id)
  return bill ? h(Paper, { bill }) : h('p', null, 'missing')
}

function App({ box }) {
  const [view, setView] = useState(location.hash || '#/receipt')
  useEffect(() => {
    const onHash = () => setView(location.hash || '#/receipt')
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])
  return h(
    ToastProvider,
    null,
    h(
      BoxContext.Provider,
      { value: box },
      h('main', { style: { padding: '8px', maxWidth: '100%' } }, view === '#/invoice' ? h(InvoiceView, { id: 'bill-1' }) : h(Receipt, { id: 'ord-1' })),
    ),
  )
}

async function boot() {
  const hello = await findServer('/api')
  const source = serverSource('/api', hello ?? {})
  const held = await source.read()
  const box = new Box(source, held)
  source.follow?.((changes) => box.hear(changes), (fresh) => box.reset(fresh))
  createRoot(document.getElementById('root')).render(h(App, { box }))
}
void boot()
`

const FALLBACK_DIR = join(homedir(), '.cache', 'self-serve-c48', 'temp')
const FALLBACK_CHROME = join(FALLBACK_DIR, 'chromium')
const CHROME = chromePath() ?? (existsSync(FALLBACK_CHROME) ? FALLBACK_CHROME : undefined)
const CHROME_LIB = CHROME === FALLBACK_CHROME ? join(FALLBACK_DIR, 'lib') : undefined

describe.skipIf(!CHROME)('Transfer QR in real browser at 390 px in Vietnamese', () => {
  let browser: Browser
  let bundleJs = ''
  let bundleCss = ''

  async function mountHttp(os: Served): Promise<string> {
    const server = createServer(async (reqNode, res) => {
      const url = new URL(reqNode.url ?? '/', 'http://127.0.0.1')
      if (url.pathname === '/' || url.pathname === '/index.html') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        res.end(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${bundleCss}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>`)
        return
      }
      if (url.pathname === '/app.js') {
        res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8' })
        res.end(bundleJs)
        return
      }
      const chunks: Buffer[] = []
      for await (const chunk of reqNode) chunks.push(Buffer.from(chunk))
      const body = chunks.length ? Buffer.concat(chunks) : undefined
      const headers = new Headers()
      for (const [k, v] of Object.entries(reqNode.headers)) if (typeof v === 'string') headers.set(k, v)
      const response = await os.fetch(
        new Request(`http://127.0.0.1:${(server.address() as { port: number }).port}${reqNode.url}`, {
          method: reqNode.method,
          headers,
          ...(body && reqNode.method !== 'GET' && reqNode.method !== 'HEAD' ? { body } : {}),
        }),
        '127.0.0.1',
      )
      res.writeHead(response.status, Object.fromEntries(response.headers.entries()))
      if (response.body) {
        const reader = response.body.getReader()
        try {
          for (;;) {
            const { done, value } = await reader.read()
            if (done) break
            res.write(value)
          }
        } finally {
          res.end()
        }
      } else {
        res.end()
      }
    })
    servers.push(server)
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    const { port } = server.address() as { port: number }
    return `http://127.0.0.1:${port}`
  }

  afterAll(async () => {
    await browser?.close()
  })

  it('390 px Vietnamese: shows QR on till receipt and invoice, confirms arrival once, undoes cleanly, and hides when pack is off', async () => {
    const built = (await build({
      configFile: false,
      logLevel: 'silent',
      mode: 'development',
      oxc: { jsx: { runtime: 'automatic', development: false } },
      plugins: [
        {
          name: 'vn-qr-harness',
          resolveId: (id) => (id === 'vn-qr-entry' ? '\0vn-qr-entry.js' : undefined),
          load: (id) => (id === '\0vn-qr-entry.js' ? harnessCode : undefined),
        },
      ],
      build: {
        write: false,
        minify: false,
        rolldownOptions: { input: 'vn-qr-entry', output: { format: 'es', codeSplitting: false } },
      },
    })) as Rolldown.RolldownOutput
    bundleJs = built.output.find((one) => one.type === 'chunk')?.code ?? ''
    bundleCss = built.output
      .filter((one) => one.type === 'asset' && one.fileName.endsWith('.css'))
      .map((one) => (one.type === 'asset' ? String(one.source) : ''))
      .join('\n')

    browser = await chromium.launch({
      executablePath: CHROME,
      args: ['--no-sandbox', '--disable-gpu'],
      ...(CHROME_LIB ? { env: { ...process.env, LD_LIBRARY_PATH: CHROME_LIB } } : {}),
    })

    // A) Pack ON
    const osOn = await serve({
      keep: sqliteKeep(folder()),
      first: () => makeHeld('vi'),
      countryPack: createVietnamCountryPack(),
      who: () => 'owner1',
    })
    opened.push(osOn)
    const urlOn = await mountHttp(osOn)

    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    // 1. Till receipt at 390 px in Vietnamese
    await page.goto(`${urlOn}/#/receipt`)
    const qrCard = page.locator('[data-pack-qr="receipt"]')
    await qrCard.waitFor({ timeout: 10_000 })
    await qrCard.locator('svg[aria-label="Mã QR chuyển khoản"]').waitFor({ state: 'visible', timeout: 10_000 })
    expect(await qrCard.innerText()).toContain('POS S001')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)

    // Book "Tiền đã về"
    await qrCard.locator('input').fill('FT26361001')
    await qrCard.getByRole('button', { name: 'Tiền đã về' }).click()
    await expect.poll(() => osOn.box.all('payment').filter((p) => p.order === 'ord-1' && p.dir === 'in').length).toBe(1)
    await qrCard.getByText('Đã nhận chuyển khoản').waitFor({ state: 'visible', timeout: 10_000 })

    // Undo on receipt
    await qrCard.getByRole('button', { name: 'Hoàn tác' }).click()
    await qrCard.locator('input').fill('Nhập nhầm giao dịch')
    await qrCard.getByRole('button', { name: 'Xác nhận hoàn tác' }).click()
    await qrCard.getByText('Đang chờ người khác duyệt hoàn tác').waitFor({ timeout: 10_000 })
    expect(waiting(osOn)).toHaveLength(1)
    await expect(secondYes(osOn, 'owner1')).rejects.toMatchObject({ status: 403 })
    expect(osOn.box.all('payment').filter(p => p.order === 'ord-1' && p.dir === 'back')).toHaveLength(0)
    await secondYes(osOn, 'owner2')
    await expect.poll(() => osOn.box.all('payment').filter((p) => p.order === 'ord-1' && p.dir === 'back').length).toBe(1)
    await qrCard.locator('svg[aria-label="Mã QR chuyển khoản"]').waitFor({ state: 'visible', timeout: 10_000 })

    // 2. Invoice at 390 px in Vietnamese
    await page.goto(`${urlOn}/#/invoice`)
    const invCard = page.locator('[data-pack-qr="invoice"]')
    await invCard.waitFor({ timeout: 10_000 })
    await invCard.locator('svg[aria-label="Mã QR chuyển khoản"]').waitFor({ state: 'visible', timeout: 10_000 })
    expect(await invCard.innerText()).toContain('INV HD001')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)

    await invCard.locator('input').fill('FT26361002')
    await invCard.getByRole('button', { name: 'Tiền đã về' }).click()
    await expect.poll(() => osOn.box.one('bill', 'bill-1')?.state).toBe('paid')
    await invCard.getByText('Đã nhận chuyển khoản').waitFor({ state: 'visible', timeout: 10_000 })

    await invCard.getByRole('button', { name: 'Hoàn tác' }).click()
    await invCard.locator('input').fill('Chưa thấy báo có')
    await invCard.getByRole('button', { name: 'Xác nhận hoàn tác' }).click()
    await invCard.getByText('Đang chờ người khác duyệt hoàn tác').waitFor({ timeout: 10_000 })
    expect(waiting(osOn)).toHaveLength(1)
    await expect(secondYes(osOn, 'owner1')).rejects.toMatchObject({ status: 403 })
    expect(osOn.box.one('bill', 'bill-1')?.state).toBe('paid')
    await secondYes(osOn, 'owner2')
    await expect.poll(() => osOn.box.one('bill', 'bill-1')?.state).toBe('sent')
    await invCard.locator('svg[aria-label="Mã QR chuyển khoản"]').waitFor({ state: 'visible', timeout: 10_000 })

    // B) Pack OFF — nothing shown on receipt or invoice
    const osOff = await serve({
      keep: sqliteKeep(folder()),
      first: () => makeHeld('vi'),
      who: () => 'owner1',
    })
    opened.push(osOff)
    const urlOff = await mountHttp(osOff)

    await page.goto(`${urlOff}/#/receipt`)
    await page.getByText('S001').first().waitFor({ timeout: 10_000 })
    expect(await page.locator('[data-pack-qr]').count()).toBe(0)

    await page.goto(`${urlOff}/#/invoice`)
    await page.getByText('Bộ ấm trà').first().waitFor({ timeout: 10_000 })
    expect(await page.locator('[data-pack-qr]').count()).toBe(0)

    expect(errors).toEqual([])
    await page.close()
  }, 120_000)
})
