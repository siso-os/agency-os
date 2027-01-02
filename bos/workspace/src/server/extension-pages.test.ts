// The real workspace in Chrome, over a real server with an extension in it: its page stands in the menu, and is shown where it can do no harm.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import tailwind from '@tailwindcss/vite'
import { chromium, type Browser } from 'playwright-core'
import { build, type Rolldown } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath } from '../../../bin/look/run.mjs'
import { createRegistry, defineExtension } from '../../packages/sdk/index.ts'
import { bare } from '../bare.ts'
import { sqliteKeep } from './keep.ts'
import { serve } from './server.ts'

const AT = 'http://localhost', BOS = resolve(import.meta.dirname, '../../..'), files = new Map<string, { contentType: string; body: string | Buffer }>()
let browser: Browser | undefined
beforeAll(async () => {
  if (!chromePath()) return
  const bundle = await build({
    configFile: false, logLevel: 'error',
    plugins: [tailwind(), { name: 'entry', resolveId: (id) => id === 'entry' ? '\0entry.js' : undefined, load: (id) => id === '\0entry.js' ? `import ${JSON.stringify(join(BOS, 'kit.css'))}\nexport { begin } from ${JSON.stringify(join(BOS, 'workspace/src/begin.tsx'))}` : undefined }],
    build: { write: false, minify: false, reportCompressedSize: false, cssCodeSplit: false, rolldownOptions: { input: { start: 'entry' }, preserveEntrySignatures: 'strict', output: { entryFileNames: '[name].js' } } },
  }) as Rolldown.RolldownOutput
  for (const file of bundle.output) files.set(`/${file.fileName}`, file.type === 'chunk' ? { contentType: 'text/javascript', body: file.code } : { contentType: file.fileName.endsWith('.css') ? 'text/css' : 'font/woff2', body: Buffer.from(file.source) })
  const css = [...files.keys()].find((name) => name.endsWith('.css'))
  files.set('/', { contentType: 'text/html; charset=utf-8', body: `<!doctype html><title>Ours</title><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="${css}"><div id="root"></div><script type="module">import { begin } from '/start.js'; await begin(document.getElementById('root'), null, () => { throw Error('no workspace') })</script>` })
  browser = await chromium.launch({ executablePath: chromePath(), args: ['--disable-gpu'] })
}, 300_000)
afterAll(async () => { await browser?.close() })

describe.skipIf(!chromePath())('a page of an extension, in Chrome', () => {
  it('stands in the menu, is drawn with its script dead, and can be asked again when it did not open', async () => {
    let asked = 0
    const extensions = createRegistry().add(defineExtension({
      contract: 1, id: 'aquarium', version: '1.0.0', name: { en: 'Aquarium' },
      pages: [
        { id: 'tank', label: { en: 'Fish tank' }, icon: 'Layers', render: ({ caller }) => `<h1>Eleven fish for ${caller.id}</h1><script>document.body.textContent = 'it ran'; parent.document.title = 'Theirs'</script>` },
        { id: 'pump', label: { en: 'Water pump' }, render: () => { if (!asked++) throw new Error('no water'); return '<p>It pumps</p>' } },
      ],
    }))
    const folder = mkdtempSync(join(tmpdir(), 'extension-pages-')), os = await serve({ keep: sqliteKeep(folder), first: () => bare({ frame: 'side', currency: 'EUR', lang: 'en' }), who: () => 'me', extensions })
    const page = await browser!.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' }), broke: string[] = []
    page.setDefaultTimeout(25_000); page.on('pageerror', (error) => broke.push(error.message))
    try {
      await page.route('**/*', async (route) => {
        const asks = route.request(), url = new URL(asks.url())
        if (url.origin !== AT) return route.abort()
        const file = files.get(url.pathname); if (file) return route.fulfill(file)
        if (url.pathname === '/api/follow') return route.fulfill({ contentType: 'text/event-stream', body: ': ready\n\n' })
        const body = asks.postDataBuffer(), answer = await os.fetch(new Request(url, { headers: asks.headers(), method: asks.method(), body: body ? new Uint8Array(body) : undefined }), '127.0.0.1')
        await route.fulfill({ status: answer.status, headers: Object.fromEntries(answer.headers), body: Buffer.from(await answer.arrayBuffer()) })
      })
      const { extensions: told } = await (await os.fetch(new Request(`${AT}/api/hello`), '127.0.0.1')).json() as { extensions: { key: string; id: string }[] }, key = (id: string) => told.find((one) => one.id === id)!.key
      await page.goto(`${AT}/#/day`); await page.locator(`a[data-page="${key('tank')}"]`).first().waitFor({ state: 'attached' })
      await page.goto(`${AT}/#/${key('tank')}`)
      const frame = page.locator('iframe[title="Fish tank"]'); await frame.waitFor()
      await page.frameLocator('iframe[title="Fish tank"]').getByRole('heading', { name: 'Eleven fish for me' }).waitFor()
      expect(await frame.getAttribute('sandbox')).toBe(''); expect(await page.title()).not.toContain('Theirs')
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })
      await page.goto(`${AT}/#/${key('pump')}`); await page.getByText('This page did not open.').waitFor()
      await page.getByRole('button', { name: 'Try again' }).click()
      await page.frameLocator('iframe[title="Water pump"]').getByText('It pumps').waitFor()
      expect(broke).toEqual([])
    } catch (error) { console.error(broke, (await page.locator('body').innerText()).slice(-600)); throw error }
    finally { await page.close(); await os.close(); rmSync(folder, { recursive: true, force: true }) }
  }, 180_000)
})
