// Real-browser Playwright walk for Part C (#2348 v2) on Home:
// - Owner sees self-stopped jobs in the loud warning banner (no close button)
// - Owner sees switched-off jobs as one quiet line with "Bật lại" + persistent close ("Đóng")
// - Closing persists across full page reload via SQLite house.dismissedOffJobs
// - Deputy and seller see neither banner nor quiet line, with zero console errors or overflow at 1440 and 390 px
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

const origin = 'http://localhost'
const root = resolve(import.meta.dirname, '..')
const SEAL_KEY = 'synthetic-seal-key-for-part-c-browser-0123456789'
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
    { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' },
  ],
  stock: { field: 'level', moves: [] },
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

const SELLER_ROW: Row = {
  ...BASE,
  id: 'sup-demo',
  table: 'sellers',
  order: 1,
  made: 1,
  values: { name: 'Nguồn mẫu C' },
}

const SHEET_OFF: Supply = {
  id: 'sheet-off-1',
  name: 'Bảng Sheet tắt tay',
  seller: 'sup-demo',
  way: 'link',
  url: 'https://docs.google.com/spreadsheets/d/SYNTH_SHEET_OFF_1/edit',
  sheetId: 'SYNTH_SHEET_OFF_1',
  daily: false,
  currency: 'VND',
  lines: [],
  reads: [],
  changes: [],
  by: 'owner1',
  at: 1,
}

function makeHeld(): Held {
  const base = bare({ name: 'Cửa hàng mẫu', currency: 'VND', lang: 'vi', frame: 'side' }, { id: 'owner1', name: 'Chủ mẫu' })
  const deputyRole: Role = {
    ...draftOf({ one: () => undefined, all: () => [GOODS, SELLERS] } as never, 'manager', true),
    id: 'role-deputy',
    name: 'Phó quản lý',
    order: 1,
    opens: ['home', 'supply', 'goods'],
    tables: {
      goods: { sees: 'all', make: false, change: true, drop: false, money: 'show' },
      sellers: { sees: 'all', make: true, change: true, drop: false, money: 'show' },
    },
    ...BASE,
  } as unknown as Role
  const sellerRole: Role = {
    ...draftOf({ one: () => undefined, all: () => [GOODS, SELLERS] } as never, 'sales', true),
    id: 'role-seller',
    name: 'Bán hàng',
    order: 2,
    hideSuppliers: true,
    opens: ['home', 'sell'],
    tables: {
      goods: { sees: 'all', make: false, change: false, drop: false, money: 'hidden' },
    },
    ...BASE,
  } as unknown as Role
  const people: Person[] = [
    ...base.person!,
    { id: 'deputy1', name: 'Phó mẫu', role: 'Phó', team: '', email: 'deputy@example.test', access: 'member', roles: ['role-deputy'] },
    { id: 'seller1', name: 'Bán mẫu', role: 'Bán', team: '', email: 'seller@example.test', access: 'member', roles: ['role-seller'] },
  ]
  return {
    ...base,
    person: people,
    role: [deputyRole, sellerRole],
    table: [GOODS, SELLERS],
    row: [SELLER_ROW],
    supply: [SHEET_OFF],
  }
}

describe.skipIf(!chromePath())('Part C browser walk: owner, deputy, seller at 1440 and 390 px (VI)', () => {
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

  async function openAs(os: Awaited<ReturnType<typeof serve>>, person: string, width: number, run: (page: Page) => Promise<void>) {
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

  it.each([1440, 390])('owner closes quiet off-job line persistently while deputy and seller see nothing at %ipx', async (width) => {
    const dir = mkdtempSync(join(tmpdir(), 'partc-browser-'))
    const os = await serve({
      keep: sqliteKeep(dir),
      first: () => makeHeld(),
      seal: SEAL_KEY,
      env: () => undefined,
      listsTickMs: 0,
      fetch: async () => new Response('{}', { status: 503 }),
    })
    try {
      await openAs(os, 'owner1', width, async (page) => {
        // Intercept /api/auto-jobs/status so we verify both a switched-off job (quiet + closeable)
        // and a self-stopped job (loud warning, no close button) inside the running app.
        const now = Date.now()
        await page.route('**/api/auto-jobs/status', async (route) => {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              ok: false,
              checkedAt: now,
              items: [
                {
                  id: 'supply_sheets:off',
                  kind: 'supply_sheets',
                  severity: 'warn',
                  reason: 'off',
                  title: 'Đọc tồn kho nhà cung cấp',
                  detail: 'Công tắc tự đọc tồn kho nhà cung cấp đang tắt.',
                  action: { kind: 'enable', label: 'Bật lại', target: 'supply_sheets' },
                },
                {
                  id: 'shop_job:money_watch:error',
                  kind: 'shop_jobs',
                  severity: 'error',
                  reason: 'error',
                  title: 'Soát công nợ và tiền vào',
                  detail: 'Đang lỗi từ 07:05 — chưa chạy xong hôm nay.',
                  action: { kind: 'run', label: 'Chạy ngay', target: 'shop_job:money_watch' },
                },
              ],
            }),
          })
        })

        await page.goto(`${origin}/#/home`)
        const loud = page.locator('[data-testid="stopped-auto-jobs"]')
        const quiet = page.locator('[data-testid="switched-off-auto-jobs"]')
        await loud.waitFor()
        await quiet.waitFor()
        expect(await loud.innerText()).toContain('Soát công nợ và tiền vào')
        expect(await loud.locator('button').count()).toBe(1)
        expect(await quiet.innerText()).toContain('Đọc tồn kho nhà cung cấp')
        expect(await quiet.innerText()).not.toMatch(/API|cron|timer|JSON|401|403/i)
        await checkNoOverflow(page)

        // Close the quiet line and verify it stays closed after a full page reload.
        await quiet.locator('button[aria-label^="Đóng thông báo cho"]').click()
        await quiet.waitFor({ state: 'detached' })
        // Give the live change write a moment to commit to SQLite.
        await page.waitForTimeout(300)
        await page.reload()
        await loud.waitFor()
        expect(await quiet.count()).toBe(0)
        expect(await loud.innerText()).toContain('Soát công nợ và tiền vào')
        await checkNoOverflow(page)
      })

      for (const role of ['deputy1', 'seller1']) {
        await openAs(os, role, width, async (page) => {
          await page.goto(`${origin}/#/home`)
          await page.waitForSelector('.ws-today, .ws-home')
          await page.waitForTimeout(200)
          expect(await page.locator('[data-testid="stopped-auto-jobs"]').count()).toBe(0)
          expect(await page.locator('[data-testid="switched-off-auto-jobs"]').count()).toBe(0)
          await checkNoOverflow(page)
        })
      }
    } finally {
      await os.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
