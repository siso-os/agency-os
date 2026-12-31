// origin: siso build. Opt in with SCALE_CHROME=/path/to/chrome-headless-shell.
// The same production bundle sees the old /all answer and then the paged API.
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright-core'
import { build } from 'vite'
import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'

function shop(): Held {
  const id = (n: number) => String(n).padStart(6, '0')
  return {
    ...bare({ frame: 'side', places: ['home', 'orders', 'money', 'tables', 'goods'] }),
    table: [{ id: 'goods', name: 'Products', one: 'Product', icon: 'Table2', order: 1, at: 1, by: 'me', views: [],
      stock: { field: 'level', moves: [] }, fields: [{ id: 'sku', name: 'SKU', type: 'text' }, { id: 'level', name: 'Stock', type: 'number' }] }],
    row: Array.from({ length: 50_000 }, (_, n) => ({ id: id(n), table: 'goods', order: n, by: 'me', made: 1, at: 1, values: { sku: 'SKU-' + id(n), level: n % 20 } })),
    bill: Array.from({ length: 100_000 }, (_, n) => ({ id: id(n), number: id(n), who: 'Buyer ' + n % 500, by: 'me', at: 1,
      way: 'in', state: n % 100 ? 'paid' : 'sent', currency: 'USD', sent: '2020-01-01', due: '2020-01-30', tax: '0',
      lines: [{ id: 'line', words: 'Item ' + id(n % 50_000), price: 100, count: 1 }] })),
  }
}

it.skipIf(!process.env.SCALE_CHROME)('measures first usable Home and completed hydration with 150k records', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'open-shop-')), outDir = join(dir, 'web')
  // The old storage interface has no paged tables. Use the same file for both servers.
  const old = sqliteKeep(dir)
  delete old.big
  let os = await serve({ keep: old, first: shop, who: () => 'me' })
  let legacy = true, first = Buffer.alloc(0), rest = Buffer.alloc(0), pages = 0
  const http = createServer(async (req, res) => {
    const path = req.url!
    if (path === '/') {
      res.setHeader('content-type', 'text/html')
      return res.end(`<!doctype html><html lang="en"><body><main id="root"></main><script type="module">
        import { begin } from '/start.js'
        performance.mark('start')
        await begin(document.querySelector('main'), null, () => { throw Error('No seed') })
      </script></body></html>`)
    }
    if (path.startsWith('/api/')) {
      if (path.startsWith('/api/follow')) { res.writeHead(200, { 'content-type': 'text/event-stream' }); return res.write(': ready\\n\\n') }
      if (req.method !== 'GET') { res.writeHead(204); return res.end() }
      const boot = path.startsWith('/api/boot')
      const headers = req.headers['x-opening'] === 'preview' ? { 'x-opening': 'preview' } : undefined
      const answer = await os.fetch(new Request('http://localhost' + (legacy && boot ? '/api/all' : path), { headers }))
      const bytes = Buffer.from(await answer.arrayBuffer())
      if (boot) first = bytes
      if (path.startsWith('/api/parts')) rest = bytes
      if (path.startsWith('/api/k/')) pages++
      res.writeHead(answer.status, { 'content-type': 'application/json' })
      return res.end(bytes)
    }
    if (!/^\/[\w./-]+$/.test(path) || path.includes('..')) { res.writeHead(404); return res.end() }
    try {
      res.setHeader('content-type', path.endsWith('.css') ? 'text/css' : 'text/javascript')
      res.end(readFileSync(join(outDir, path)))
    } catch { res.writeHead(404); res.end() }
  })
  try {
    await build({ configFile: false, logLevel: 'error', build: { outDir, reportCompressedSize: false, minify: false,
      rollupOptions: { input: resolve('bos/workspace/src/begin.tsx'), preserveEntrySignatures: 'strict', output: { entryFileNames: 'start.js' } } } })
    await new Promise<void>(done => http.listen(0, '127.0.0.1', done))
    const address = http.address()
    if (!address || typeof address === 'string') throw Error('No port')
    const browser = await chromium.launch({ executablePath: process.env.SCALE_CHROME, args: ['--disable-gpu'] })
    try {
      let legacyFigures: string[] | undefined
      for (legacy of [true, false]) {
        if (!legacy) {
          await os.close()
          os = await serve({ keep: sqliteKeep(dir), first: shop, who: () => 'me' })
          expect((await os.fetch(new Request('http://localhost/api/all'))).status).toBe(409)
        }
        const page = await browser.newPage({ timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone })
        page.on('pageerror', e => console.error(e.message))
        const cdp = await page.context().newCDPSession(page)
        const measure = async () => ({
          ms: Math.round(await page.evaluate(() => performance.now() - performance.getEntriesByName('start')[0]!.startTime)),
          heapMiB: Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576 * 10) / 10,
        })
        await page.goto('http://127.0.0.1:' + address.port + '/#/home', { waitUntil: 'domcontentloaded' })
        const figures = page.locator('.ws-today-figures:not([aria-busy="true"]) b')
        // Read in the same look that finds them: Home redraws when the rest arrives, and a second look can land between.
        const seen = await page.waitForFunction(() => {
          const texts = [...document.querySelectorAll('.ws-today-figures:not([aria-busy="true"]) b')].map(b => b.textContent)
          return texts.length > 2 && texts
        }, null, { timeout: 90_000 }).catch(async error => {
          console.error(await page.locator('body').innerText().then(text => text.slice(0, 400)))
          throw error
        })
        const home = await measure(), shown = await seen.jsonValue()
        if (shown === false) throw new Error('Home figures were still missing after polling')
        await page.locator('.ws-today-board').waitFor({ timeout: 120_000 })
        const complete = await measure()
        console.log(JSON.stringify({ legacy, first: first.length, gzip: gzipSync(first).length, rest: rest.length, pages, home, complete, shown }))
        expect(await figures.allTextContents()).toEqual(shown)
        if (legacy) {
          legacyFigures = shown
          expect(pages).toBe(0)
        } else {
          expect(shown).toEqual(legacyFigures)
          expect(gzipSync(first).length).toBeLessThan(16384)
          expect(pages).toBe(150_000 / 2_000)
          const opening = JSON.parse(first.toString())
          if (opening.soon) {
            expect(opening.overview).toBeUndefined()
            await os.overviewReady
            Object.assign(opening, await (await os.fetch(new Request('http://localhost/api/figures'))).json())
          }
          expect(opening.overview).toMatchObject({ owed: { cents: 100000 }, shelf: { kinds: 50000, none: 2500 } })
        }
        await page.close()
      }
    } finally { await browser.close() }
  } finally { http.closeAllConnections(); http.close(); await os.close(); rmSync(dir, { recursive: true, force: true }) }
}, 420_000)
