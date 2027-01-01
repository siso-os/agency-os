// Verifies supplier Google Sheet service-account email exposure (never key material) and read-only per-service job lists.
// Uses runtime-generated ephemeral RSA keys and synthetic fixtures only.
import { generateKeyPairSync } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import tailwind from '@tailwindcss/vite'
import { chromium, type Browser, type Page } from 'playwright-core'
import { build, type Rolldown } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath } from '../bin/look/run.mjs'
import { bare } from '../workspace/src/bare.ts'
import type { Held, Person, Role, Row, Table } from '../workspace/src/base/model.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import type { Supply } from '../workspace/src/supply/kinds.ts'

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const PRIVATE_KEY_PEM = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
const SA_EMAIL = 'sheet-reader@synthetic-shop.iam.gserviceaccount.test'
const SA_JSON = JSON.stringify({
  type: 'service_account',
  project_id: 'synthetic-shop',
  private_key_id: 'synth-key-id',
  private_key: PRIVATE_KEY_PEM,
  client_email: SA_EMAIL,
  token_uri: 'http://127.0.0.1:9/token',
})
const SEAL_KEY = 'synthetic-seal-key-for-part-b-tests-0123456789'
const BASE = { by: 'owner1', at: 1 }
const GOODS = {
  ...BASE,
  id: 'goods',
  name: 'Hàng hoá',
  one: 'Sản phẩm',
  icon: 'Box',
  order: 1,
  views: [],
  fields: [
    { id: 'name', name: 'Tên', type: 'text' },
    { id: 'level', name: 'Tồn kho', type: 'number' },
    { id: 'cost', name: 'Giá nhập', type: 'money', currency: 'VND' },
    { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' },
    { id: 'from', name: 'Nhà cung cấp', type: 'link', to: 'sellers' },
  ],
  stock: { field: 'level', from: 'from', cost: 'cost', moves: [] },
  sell: { price: 'price' },
} as unknown as Table
const SELLERS = {
  ...BASE,
  id: 'sellers',
  name: 'Nhà cung cấp',
  one: 'Nhà cung cấp',
  order: 2,
  views: [],
  fields: [{ id: 'name', name: 'Tên', type: 'text' }],
} as unknown as Table
const SELLER_ROW = {
  ...BASE,
  id: 'sup-demo',
  table: 'sellers',
  order: 1,
  made: 1,
  values: { name: 'Nguồn mẫu A' },
} as Row

function makeHeld(supplies: Supply[], lang: 'vi' | 'en' = 'vi'): Held {
  const base = bare({ name: 'Cửa hàng mẫu', currency: 'VND', lang, frame: 'side' }, { id: 'owner1', name: 'Chủ mẫu' })
  const deputyRole: Role = {
    ...draftOf({ one: () => undefined, all: () => [GOODS, SELLERS] } as never, 'manager', true),
    id: 'role-deputy',
    name: 'Phó quản lý',
    order: 1,
    opens: ['supply', 'goods', 'settings'],
    tables: {
      goods: { sees: 'all', make: false, change: true, drop: false, money: 'show' },
      sellers: { sees: 'all', make: true, change: true, drop: false, money: 'show' },
    },
    ...BASE,
  } as unknown as Role
  const viewerRole: Role = {
    ...draftOf({ one: () => undefined, all: () => [GOODS, SELLERS] } as never, 'sales', true),
    id: 'role-viewer',
    name: 'Chỉ xem',
    order: 2,
    opens: ['supply', 'goods'],
    tables: {
      goods: { sees: 'all', make: false, change: false, drop: false, money: 'show' },
      sellers: { sees: 'all', make: false, change: false, drop: false, money: 'show' },
    },
    ...BASE,
  } as unknown as Role
  const sellerRole: Role = {
    ...draftOf({ one: () => undefined, all: () => [GOODS, SELLERS] } as never, 'sales', true),
    id: 'role-seller',
    name: 'Bán hàng',
    order: 3,
    hideSuppliers: true,
    opens: ['sell', 'settings'],
    tables: {
      goods: { sees: 'all', make: false, change: false, drop: false, money: 'hidden' },
    },
    ...BASE,
  } as unknown as Role
  const people: Person[] = [
    ...base.person!,
    { id: 'deputy1', name: 'Phó mẫu', role: 'Phó', team: '', email: 'deputy@example.test', access: 'member', roles: ['role-deputy'] },
    { id: 'viewer1', name: 'Xem mẫu', role: 'Xem', team: '', email: 'viewer@example.test', access: 'member', roles: ['role-viewer'] },
    { id: 'seller1', name: 'Bán mẫu', role: 'Bán', team: '', email: 'seller@example.test', access: 'member', roles: ['role-seller'] },
  ]
  return {
    ...base,
    person: people,
    role: [deputyRole, viewerRole, sellerRole],
    table: [GOODS, SELLERS],
    row: [SELLER_ROW],
    supply: supplies,
    evening: [
      { id: 'ev-1', name: 'Live tối mẫu', state: 'on', by: 'owner1', at: Date.now() },
    ] as Held['evening'],
  }
}

const makeSupplies = (): Supply[] => [
  {
    id: 'sheet-auto-1',
    name: 'Bảng Sheet tự động',
    seller: 'sup-demo',
    way: 'link',
    url: 'https://docs.google.com/spreadsheets/d/SYNTH_SHEET_AUTO_1/edit',
    sheetId: 'SYNTH_SHEET_AUTO_1',
    daily: true,
    currency: 'VND',
    lines: [],
    reads: [{ id: 'r1', at: Date.now() - 60_000, by: 'owner1', many: 0, wrong: 'sheet_auth' }],
    changes: [],
    by: 'owner1',
    at: 1,
  },
  {
    id: 'sheet-paused-2',
    name: 'Bảng Sheet tạm dừng',
    seller: 'sup-demo',
    way: 'link',
    url: 'https://docs.google.com/spreadsheets/d/SYNTH_SHEET_PAUSED_2/edit',
    sheetId: 'SYNTH_SHEET_PAUSED_2',
    daily: false,
    off: true,
    currency: 'VND',
    lines: [],
    reads: [],
    changes: [],
    by: 'owner1',
    at: 2,
  },
]

const origin = 'http://localhost'
const root = resolve(import.meta.dirname, '..')

describe('GET /api/supply/sync service email safety and access control', () => {
  it('returns only the validated email (even with no sources), never leaks key material, and strips email for read-only staff', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sheets-email-api-'))
    let who = 'owner1'
    const os = await serve({
      keep: sqliteKeep(dir),
      first: () => makeHeld([]),
      who: () => who,
      env: (name) => (name === 'GOOGLE_SHEETS_SA_JSON' ? SA_JSON : undefined),
      listsTickMs: 0,
      fetch: async () => new Response('{}', { status: 503 }),
    })
    try {
      const ownerRes = await os.fetch(new Request(`${origin}/api/supply/sync`), '127.0.0.1')
      expect(ownerRes.status).toBe(200)
      const ownerText = await ownerRes.text()
      expect(ownerText).not.toContain('private_key')
      expect(ownerText).not.toContain('BEGIN PRIVATE KEY')
      expect(ownerText).not.toContain('synth-key-id')
      expect(JSON.parse(ownerText)).toEqual({
        enabled: false,
        reason: 'no_sources',
        googleSheetSources: 0,
        serviceEmail: SA_EMAIL,
        serviceEmailState: 'known',
      })

      who = 'deputy1'
      const depRes = await os.fetch(new Request(`${origin}/api/supply/sync`), '127.0.0.1')
      expect(depRes.status).toBe(200)
      expect(await depRes.json()).toMatchObject({ serviceEmail: SA_EMAIL, serviceEmailState: 'known' })

      who = 'viewer1'
      const viewRes = await os.fetch(new Request(`${origin}/api/supply/sync`), '127.0.0.1')
      expect(viewRes.status).toBe(200)
      const viewBody = await viewRes.json()
      expect(viewBody).toEqual({ enabled: false, reason: 'no_sources', googleSheetSources: 0 })
      expect('serviceEmail' in viewBody).toBe(false)
      expect('serviceEmailState' in viewBody).toBe(false)

      who = 'seller1'
      const sellRes = await os.fetch(new Request(`${origin}/api/supply/sync`), '127.0.0.1')
      expect(sellRes.status).toBe(404)
    } finally {
      await os.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('reports missing when no key is set and unknown (never guesses) when key JSON is invalid', async () => {
    const dirMissing = mkdtempSync(join(tmpdir(), 'sheets-email-miss-'))
    const osMissing = await serve({
      keep: sqliteKeep(dirMissing),
      first: () => makeHeld([]),
      who: () => 'owner1',
      env: () => undefined,
      listsTickMs: 0,
      fetch: async () => new Response('{}', { status: 503 }),
    })
    const dirBad = mkdtempSync(join(tmpdir(), 'sheets-email-bad-'))
    const osBad = await serve({
      keep: sqliteKeep(dirBad),
      first: () => makeHeld([]),
      who: () => 'owner1',
      env: (name) => (name === 'GOOGLE_SHEETS_SA_JSON' ? `{"client_email":"guess@wrong.test", broken` : undefined),
      listsTickMs: 0,
      fetch: async () => new Response('{}', { status: 503 }),
    })
    try {
      expect(await (await osMissing.fetch(new Request(`${origin}/api/supply/sync`), '127.0.0.1')).json()).toEqual({
        enabled: false,
        reason: 'no_key',
        googleSheetSources: 0,
        serviceEmailState: 'missing',
      })
      const badText = await (await osBad.fetch(new Request(`${origin}/api/supply/sync`), '127.0.0.1')).text()
      expect(badText).not.toContain('guess@wrong.test')
      expect(JSON.parse(badText)).toEqual({
        enabled: false,
        reason: 'invalid_key',
        googleSheetSources: 0,
        serviceEmailState: 'unknown',
      })
    } finally {
      await osMissing.close()
      await osBad.close()
      rmSync(dirMissing, { recursive: true, force: true })
      rmSync(dirBad, { recursive: true, force: true })
    }
  })
})

describe.skipIf(!chromePath())('Part B browser walk: owner, deputy, seller at 1440 and 390 px (VI)', () => {
  let browser: Browser
  const files = new Map<string, { contentType: string; body: string | Buffer }>()

  beforeAll(async () => {
    const bundle = await build({
      configFile: false,
      plugins: [tailwind(), {
        name: 'workspace-entry',
        resolveId: (id) => (id === 'workspace-entry' ? '\0workspace-entry.js' : undefined),
        load: (id) => (id === '\0workspace-entry.js' ? `
          import ${JSON.stringify(join(root, 'kit.css'))}
          export { begin } from ${JSON.stringify(join(root, 'workspace/src/begin.tsx'))}
        ` : undefined),
      }],
      logLevel: 'error',
      build: {
        write: false,
        minify: false,
        reportCompressedSize: false,
        cssCodeSplit: false,
        rolldownOptions: {
          input: { start: 'workspace-entry' },
          preserveEntrySignatures: 'strict',
          output: { entryFileNames: '[name].js' },
        },
      },
    }) as Rolldown.RolldownOutput
    for (const file of bundle.output) {
      if (file.type === 'chunk') files.set('/' + file.fileName, { contentType: 'text/javascript', body: file.code })
      else files.set('/' + file.fileName, { contentType: file.fileName.endsWith('.css') ? 'text/css' : 'font/woff2', body: Buffer.from(file.source) })
    }
    const css = [...files.keys()].find((name) => name.endsWith('.css'))
    files.set('/', {
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><meta name="viewport" content="width=device-width">
        <link rel="stylesheet" href="${css}"><div id="root"></div><script type="module">
        import { begin } from '/start.js'
        await begin(document.getElementById('root'), null, () => { throw Error('Missing workspace') })
      </script>`,
    })
    browser = await chromium.launch({ executablePath: chromePath(), args: ['--disable-gpu'] })
  })

  afterAll(async () => {
    await browser?.close()
    files.clear()
  })

  async function signInCookie(os: Awaited<ReturnType<typeof serve>>, person: string): Promise<string> {
    const token = (await os.link(person)).split('/').at(-1)!
    const res = await os.fetch(new Request(`${origin}/api/door`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ link: token }),
    }), '127.0.0.1')
    expect(res.status).toBe(200)
    return res.headers.getSetCookie().map((one) => one.split(';')[0]).join('; ')
  }

  async function openAs(
    os: Awaited<ReturnType<typeof serve>>,
    person: string,
    width: number,
    run: (page: Page) => Promise<void>,
  ) {
    const cookie = await signInCookie(os, person)
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' })
    const errors: string[] = []
    page.setDefaultTimeout(25_000)
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`${msg.location().url} ${msg.text()}`) })
    try {
      await page.route('**/*', async (route) => {
        const req = route.request()
        const url = new URL(req.url())
        if (url.origin !== origin) return route.abort()
        const file = files.get(url.pathname)
        if (file) return route.fulfill(file)
        if (url.pathname === '/api/follow') return route.fulfill({ contentType: 'text/event-stream', body: ': ready\n\n' })
        const body = req.postDataBuffer()
        const headers = new Headers(req.headers())
        headers.set('cookie', cookie)
        const response = await os.fetch(new Request(url, {
          headers,
          method: req.method(),
          body: body ? new Uint8Array(body) : undefined,
        }), '127.0.0.1')
        await route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        })
      })
      await run(page)
      expect(errors).toEqual([])
    } finally {
      await page.close()
    }
  }

  const checkNoOverflow = async (page: Page) => {
    const widths = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }))
    expect(widths.scroll).toBeLessThanOrEqual(widths.inner + 1)
  }

  it.each([1440, 390])('owner sees sheet email in all 3 places and accurate service job counts at %ipx', async (width) => {
    const dir = mkdtempSync(join(tmpdir(), 'partb-owner-'))
    const envVars: Record<string, string> = {
      GOOGLE_SHEETS_SA_JSON: SA_JSON,
      RESEND_KEY: `re_${'a'.repeat(16)}`,
      RESEND_FROM: 'shop@synthetic.example',
    }
    const os = await serve({
      keep: sqliteKeep(dir),
      first: () => makeHeld(makeSupplies(), 'vi'),
      seal: SEAL_KEY,
      env: (name) => envVars[name],
      listsTickMs: 0,
      fetch: async () => new Response('{}', { status: 503 }),
    })
    try {
      const ownerCookie = await signInCookie(os, 'owner1')
      // Enable email channel so Resend shows 5/6 bật (morning has no email address configured).
      const sendBefore = await (await os.fetch(new Request(`${origin}/api/send`, { headers: { cookie: ownerCookie } }), '127.0.0.1')).json()
      const enableRes = await os.fetch(new Request(`${origin}/api/send`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin, 'sec-fetch-site': 'same-origin', cookie: ownerCookie },
        body: JSON.stringify({ rules: { ...sendBefore.rules, on: { ...sendBefore.rules.on, email: true } } }),
      }), '127.0.0.1')
      expect(enableRes.status).toBe(200)

      await openAs(os, 'owner1', width, async (page) => {
        // 1. Supplier sources list shows email + working Copy button.
        await page.goto(`${origin}/#/supply/sources`)
        await page.locator('[data-sheet-email="known"]').waitFor()
        expect(await page.locator('[data-sheet-email="known"]').innerText()).toContain(SA_EMAIL)
        await page.locator('[data-sheet-email="known"] button').click()
        await page.getByText('Đã chép').waitFor()
        await checkNoOverflow(page)

        // 2. Source drawer beside sheet_auth error shows email.
        await page.goto(`${origin}/#/supply/sources/sup-demo`)
        await page.getByText('Google từ chối truy cập').waitFor()
        expect(await page.locator('.ws-sup-source [data-sheet-email="known"]').innerText()).toContain(SA_EMAIL)
        await checkNoOverflow(page)

        // 3. Add a Google Sheet step shows email.
        await page.goto(`${origin}/#/supply/sources/new`)
        await page.getByRole('radio', { name: 'Một địa chỉ' }).or(page.getByRole('button', { name: 'Một địa chỉ' })).first().click()
        await page.locator('.ws-sup-form [data-sheet-email="known"]').waitFor()
        expect(await page.locator('.ws-sup-form [data-sheet-email="known"]').innerText()).toContain(SA_EMAIL)
        await checkNoOverflow(page)

        // 4. Settings › Outside services shows Google Sheets (2/3 bật), Email (5/6 bật), Buổi live (1 job).
        await page.goto(`${origin}/#/settings/services`)
        const sheetsRow = page.locator('.ws-outkeys > ul > li', { hasText: 'Google Sheets' })
        await sheetsRow.waitFor()
        await sheetsRow.getByText('2/3 bật').waitFor()
        expect(await sheetsRow.innerText()).toContain('2/3 bật')
        expect(await sheetsRow.innerText()).not.toContain('Chưa kết nối')
        await sheetsRow.locator('> button').click()
        expect(await sheetsRow.innerText()).toContain('Bảng giá nhà cung cấp')
        expect(await sheetsRow.innerText()).toContain('Bảng Sheet tự động')
        expect(await sheetsRow.innerText()).toContain('Bảng Sheet tạm dừng')
        expect(await sheetsRow.locator('[data-sheet-email="known"]').innerText()).toContain(SA_EMAIL)

        const emailRow = page.locator('.ws-outkeys > ul > li', { hasText: 'Resend' }).or(page.locator('.ws-outkeys > ul > li', { hasText: 'Email' })).first()
        await emailRow.waitFor()
        await emailRow.getByText('5/6 bật').waitFor()
        expect(await emailRow.innerText()).toContain('5/6 bật')
        await emailRow.locator('> button').click()
        expect(await emailRow.innerText()).toContain('Gửi đi')
        expect(await emailRow.innerText()).toContain('Tin buổi sáng')
        expect(await emailRow.innerText()).toContain('Bật')
        expect(await emailRow.innerText()).toContain('Tắt')

        const videoRow = page.locator('.ws-outkeys > ul > li', { hasText: 'Buổi live' })
        await videoRow.waitFor()
        await videoRow.locator('> button').click()
        expect(await videoRow.innerText()).toContain('Số buổi live đang diễn ra: 1.')
        await checkNoOverflow(page)

        // 5. Settings › Sending outside shows 5/6 bật + inline stop confirmation without flipping email off.
        await page.goto(`${origin}/#/settings/sending`)
        const sendEmailRow = page.locator('.ws-outlet > ul > li', { hasText: 'Email' })
        await sendEmailRow.waitFor()
        await sendEmailRow.getByText('5/6 bật').waitFor()
        expect(await sendEmailRow.innerText()).toContain('5/6 bật')
        await sendEmailRow.locator('[role="switch"]').click()
        const confirm = sendEmailRow.locator('.ws-outlet-confirm')
        await confirm.waitFor()
        expect(await confirm.innerText()).toContain('Tắt Email sẽ dừng:')
        expect(await confirm.innerText()).toContain('Gửi đi')
        await confirm.getByRole('button', { name: 'Giữ bật' }).click()
        expect(await confirm.count()).toBe(0)
        expect(await sendEmailRow.locator('[role="switch"]').isChecked()).toBe(true)
        await checkNoOverflow(page)
      })

      const sendAfter = await (await os.fetch(new Request(`${origin}/api/send`, { headers: { cookie: ownerCookie } }), '127.0.0.1')).json()
      expect(sendAfter.rules.on.email).toBe(true)
    } finally {
      await os.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it.each([1440, 390])('deputy sees email on suppliers with no 403s on settings, seller sees neither at %ipx', async (width) => {
    const dir = mkdtempSync(join(tmpdir(), 'partb-roles-'))
    const os = await serve({
      keep: sqliteKeep(dir),
      first: () => makeHeld(makeSupplies(), 'vi'),
      seal: SEAL_KEY,
      env: (name) => (name === 'GOOGLE_SHEETS_SA_JSON' ? SA_JSON : undefined),
      listsTickMs: 0,
      fetch: async () => new Response('{}', { status: 503 }),
    })
    try {
      await openAs(os, 'deputy1', width, async (page) => {
        await page.goto(`${origin}/#/supply/sources`)
        await page.locator('[data-sheet-email="known"]').waitFor()
        expect(await page.locator('[data-sheet-email="known"]').innerText()).toContain(SA_EMAIL)
        await page.goto(`${origin}/#/settings/house`)
        await page.waitForSelector('.ws-settings')
        await checkNoOverflow(page)
      })

      await openAs(os, 'seller1', width, async (page) => {
        await page.goto(`${origin}/#/settings/house`)
        await page.waitForSelector('.ws-settings')
        expect(await page.locator('[data-sheet-email]').count()).toBe(0)
        await checkNoOverflow(page)
      })
    } finally {
      await os.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
