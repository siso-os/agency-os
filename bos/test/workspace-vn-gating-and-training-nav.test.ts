// Exercise the real workspace routes against isolated, synthetic SQLite businesses.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import tailwind from '@tailwindcss/vite'
import { chromium, type Browser, type Page } from 'playwright-core'
import { build, type Rolldown } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createVietnamCountryPack } from '../workspace/packages/vietnam/country-pack.ts'
import { chromePath } from '../bin/look/run.mjs'
import { bare } from '../workspace/src/bare.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { packSummary, prepareTransferQr } from '../workspace/src/base/country-pack.ts'
import { regionalShop } from '../workspace/src/shop/settings.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'

const origin = 'http://localhost'
const root = resolve(import.meta.dirname, '..')
let browser: Browser
const files = new Map<string, { contentType: string; body: string | Buffer }>()

function business(currency: string, lang: Lang): Held {
  const data = bare({ frame: 'side', currency, lang, payto: { bank: 'VCB', number: '0011001234567', holder: 'TEST' } })
  data.order = [{
    id: 'test', number: 'T001', who: 'Buyer', place: '12 Test, Bình Dương', state: 'confirmed', currency,
    lines: [{ id: 'item', words: 'Cup', count: 1, price: 55000, tax: '0' }],
    steps: [{ id: 'step', to: 'confirmed', by: 'me', at: 1 }], by: 'me', at: 1,
  }]
  return data
}

async function visit(currency: string, lang: Lang, width: number, mounted: boolean, check: (page: Page) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'workspace-training-'))
  const os = await serve({
    keep: sqliteKeep(dir), first: () => business(currency, lang), who: () => 'me',
    countryPack: mounted ? createVietnamCountryPack({
      env: () => undefined,
      httpGet: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ data: { name: 'Synthetic Company' } }) }),
    }) : undefined,
  })
  const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' })
  const errors: string[] = []
  page.setDefaultTimeout(25_000)
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.location().url + ' ' + msg.text()) })
  try {
    await page.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url())
      if (url.origin !== origin) return route.abort()
      const file = files.get(url.pathname)
      if (file) return route.fulfill(file)
      if (url.pathname === '/api/follow') return route.fulfill({ contentType: 'text/event-stream', body: ': ready\n\n' })
      const body = req.postDataBuffer()
      const response = await os.fetch(new Request(url, {
        headers: req.headers(), method: req.method(), body: body ? new Uint8Array(body) : undefined,
      }), '127.0.0.1')
      await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: Buffer.from(await response.arrayBuffer()) })
    })
    await check(page)
    expect(errors).toEqual([])
  } catch (error) {
    console.error(errors, (await page.locator('body').innerText()).slice(-450))
    throw error
  } finally {
    await page.close()
    await os.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

it('reads a directly mounted pack without enabling payment confirmation or disabled tools', () => {
  const held = business('VND', 'en')
  const source = memorySource(held)
  const pack = createVietnamCountryPack()
  source.countryPack = pack
  const box = new Box(source, held)
  expect(box.pack).toMatchObject({ addresses: true, carriers: ['ghtk', 'vtp'], taxLookup: true, transferQr: true, payroll: false })
  expect(box.pack?.carrierStatus?.every(carrier => !carrier.configured)).toBe(true)
  expect(prepareTransferQr(pack.transferQr, held.house![0]!, 'receipt', 'T001', 55000, 'VND'))
    .toMatchObject({ ready: true, proofOfPayment: false, reference: 'POS T001' })
  source.countryPack = { ...pack, carriers: {}, addresses: undefined, taxLookup: undefined, transferQr: undefined, payroll: undefined }
  expect(box.pack).toMatchObject({ addresses: false, carriers: [], taxLookup: false, transferQr: false, payroll: false })
  expect(box.pack?.accountantReviewRequired).not.toContain('payroll')
})

it('drops saved QR settings on a currency change and respects individual capabilities', () => {
  const held = business('VND', 'en')
  const pack = createVietnamCountryPack({ accountantApproved: { payroll: true } })
  const summary = packSummary(pack)!
  const source = memorySource(held)
  source.pack = { summary }
  const box = new Box(source, held)
  const scan = { bin: '970436', account: '0011001234567' }
  expect(box.pack?.payroll).toBe(true)
  expect(regionalShop({ scan }, box.pack).scan).toEqual(scan)
  expect(regionalShop({ scan }, { ...summary, transferQr: false }).scan).toBeUndefined()
  box.patch('house', 'house', { currency: 'GBP' })
  expect(box.pack).toBeUndefined()
  expect(regionalShop({ scan, bank: 'Manual transfer' }, box.pack)).toMatchObject({ bank: 'Manual transfer', scan: undefined })
})

describe.skipIf(!chromePath())('Regional tools and staff training in Chrome', () => {
  beforeAll(async () => {
    const bundle = await build({
      configFile: false, plugins: [tailwind(), {
        name: 'workspace-entry',
        resolveId: id => id === 'workspace-entry' ? '\0workspace-entry.js' : undefined,
        load: id => id === '\0workspace-entry.js' ? `
          import ${JSON.stringify(join(root, 'kit.css'))}
          export { begin } from ${JSON.stringify(join(root, 'workspace/src/begin.tsx'))}
        ` : undefined,
      }], logLevel: 'error',
      build: { write: false, minify: false, reportCompressedSize: false, cssCodeSplit: false,
        rolldownOptions: { input: { start: 'workspace-entry' },
          preserveEntrySignatures: 'strict', output: { entryFileNames: '[name].js' } } },
    }) as Rolldown.RolldownOutput
    for (const file of bundle.output) {
      if (file.type === 'chunk') files.set('/' + file.fileName, { contentType: 'text/javascript', body: file.code })
      else files.set('/' + file.fileName, { contentType: file.fileName.endsWith('.css') ? 'text/css' : 'font/woff2', body: Buffer.from(file.source) })
    }
    const css = [...files.keys()].find(name => name.endsWith('.css'))
    files.set('/', { contentType: 'text/html; charset=utf-8', body: `<!doctype html><meta name="viewport" content="width=device-width">
      <link rel="stylesheet" href="${css}"><div id="root"></div><script type="module">
      import { begin } from '/start.js'
      await begin(document.getElementById('root'), null, () => { throw Error('Missing workspace') })
    </script>` })
    browser = await chromium.launch({ executablePath: chromePath(), args: ['--disable-gpu'] })
  })
  afterAll(async () => { await browser?.close(); files.clear() })

  it.each([
    ['VND', true, 'vi'], ['GBP', false, 'en'], ['USD', true, 'vi'], ['VND', false, 'vi'],
  ] as const)('%s, mounted=%s, %s shows only the active pack', async (currency, mounted, lang) => {
    const active = currency === 'VND' && mounted
    await visit(currency, lang, 1440, mounted, async page => {
      await page.goto(origin + '/#/settings/papers')
      const letterhead = page.locator('.ws-print-head')
      await letterhead.waitFor()
      const tax = letterhead.getByLabel(/Tax number|Mã số thuế/i)
      const lookup = letterhead.getByRole('button', { name: /Look up company|Tra cứu doanh nghiệp/ })
      expect(await tax.count()).toBe(Number(active))
      expect(await lookup.count()).toBe(Number(active))
      if (active) {
        await tax.fill('0100109106')
        await lookup.click()
        await letterhead.getByText('Synthetic Company').waitFor()
      }
      await page.goto(origin + '/#/till/sale/test')
      await page.locator('.ws-till-sold').waitFor()
      if (active) await page.locator('[data-pack-qr] svg[role=img]').waitFor()
      else expect(await page.locator('[data-pack-qr]').count()).toBe(0)

      await page.goto(origin + '/#/deliver/make/test')
      const form = page.locator('form.ws-dlv-form')
      await form.waitFor()
      expect(await form.getByText(/GHTK|Viettel Post/).count()).toBe(active ? 2 : 0)
      if (active) await form.locator('.ws-where').waitFor()
      else expect(await form.locator('.ws-where').count()).toBe(0)

      await page.goto(origin + '/#/pay')
      await page.locator('.ws-work [role=tablist]').first().waitFor()
      const rules = page.locator('summary').filter({ hasText: /Pay rules|Quy định tính lương/ })
      expect(await rules.count()).toBe(Number(active))
      if (active) {
        await rules.click()
        await page.getByText(/Tạm tắt cho đến khi kế toán/).waitFor()
        await page.getByText(/41\/2024\/QH15/).first().waitFor()
      }
    })
  })

  it.each([['en', 390], ['vi', 390], ['en', 1440], ['vi', 1440]] as const)(
    'redirects #/training into the unified learn drawer in %s at %i px', async (lang, width) => {
      await visit('GBP', lang, width, false, async page => {
        const vi = lang === 'vi', ownerTab = vi ? '6 bài dùng trợ lý' : 'Running agents'
        await page.goto(origin + '/#/day')
        if (width === 390) await page.getByRole('navigation', { name: vi ? 'Các mục' : 'Places' }).getByRole('button', { name: vi ? 'Thêm' : 'More', exact: true }).click()
        await page.getByRole('button', { name: vi ? /^Mọi người:/ : /^People:/ }).click()
        expect(await page.locator('a[data-page="training"]').count()).toBe(0)
        if (width === 390) await page.keyboard.press('Escape')
        await page.goto(origin + '/#/training')
        await page.locator('.ln-drawer').waitFor()
        await page.getByRole('heading', { name: ownerTab, exact: true }).waitFor()
        expect(new URL(page.url()).hash).toBe('#/home')
        expect(await page.locator('.ln-lessons > li').count()).toBe(6)
        await page.evaluate(() => document.fonts.ready.then(() => true))
        expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('.ws-main, .ln-drawer')]
          .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className))).toEqual([])
      })
    })
})
