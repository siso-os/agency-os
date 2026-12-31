// A sheet on a phone adds one step to the browser's back, and takes it away when it closes. A place tapped in the sheet closes it too, and the step back once
// came before the place was opened: every tap in "All places" ended on Home. Only a real browser follows a link the way a phone does.
import type { Browser, Page } from 'playwright-core'
import { build, type Rolldown } from 'vite'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'

const file = (path: string) => new URL(path, import.meta.url).pathname
const page = `
import { createElement as h, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { usePhoneSheets } from ${JSON.stringify(file('../workspace/src/shell/use-phone-sheets.ts'))}
function App() {
  const [is, setIs] = useState('shut'), box = useRef(null), close = () => setIs('leaves')
  usePhoneSheets(true)
  // It leaves with a movement: marked at once, gone a moment later, as our sheets do.
  useLayoutEffect(() => { if (is === 'open') box.current.showModal(); if (is !== 'leaves') return; const gone = setTimeout(() => { box.current.close(); setIs('shut') }, 200); return () => clearTimeout(gone) }, [is])
  return [h('button', { key: 1, id: 'open', onClick: () => setIs('open') }, 'All places'),
    h('dialog', { key: 2, ref: box, className: 'bos-thumb-sheet', 'data-leaving': is === 'leaves' ? '' : undefined, onCancel: (event) => { event.preventDefault(); close() } },
      h('a', { id: 'money', href: '#/money', onClick: close }, 'Money'), h('a', { id: 'here', href: '#/', onClick: close }, 'Home'), h('a', { id: 'call', href: 'tel:+440000', onClick: (event) => { event.preventDefault(); close() } }, 'Call'), h('button', { id: 'shut', onClick: close }, 'Close'))]
}
createRoot(document.body.appendChild(document.createElement('main'))).render(h(App))
`

describe.skipIf(!chromePath())('a sheet on a phone and the back button', () => {
  let browser: Browser, tab: Page, code = ''
  beforeAll(async () => {
    const made = await build({
      configFile: false, logLevel: 'silent', mode: 'production', oxc: { jsx: { runtime: 'automatic', development: false } }, define: { 'process.env.NODE_ENV': '"production"' },
      resolve: { alias: { '@siso-blocks/bos': file('../src/loved/use-sheet.ts') } },
      plugins: [{ name: 'page', resolveId: (id) => (id === 'the-page' ? '\0the-page.js' : undefined), load: (id) => (id === '\0the-page.js' ? page : undefined) }],
      build: { write: false, minify: false, rolldownOptions: { input: 'the-page', output: { format: 'iife', codeSplitting: false } } },
    }) as Rolldown.RolldownOutput
    code = made.output.find((one) => one.type === 'chunk')?.code ?? ''
    browser = await launch()
  }, 120_000)
  afterAll(() => browser?.close())
  beforeEach(async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    tab = await context.newPage(); tab.setDefaultTimeout(5_000)
    await tab.route('https://shop.test/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }))
    await tab.goto('https://shop.test/#/'); await tab.addScriptTag({ content: code })
    await tab.locator('#open').tap(); await tab.locator('dialog[open]').waitFor()
    expect(await tab.evaluate(() => history.state?.phoneLayer)).toBe(1)
    return () => context.close()
  })
  /** The address once everything a tap set going has come to rest. */
  const rests = async () => { await tab.locator('dialog[open]').waitFor({ state: 'detached' }); await tab.waitForTimeout(700); return tab.evaluate(() => location.hash) }

  it('stays on the place that was tapped in it, and one step back is Home', async () => {
    await tab.locator('#money').tap(); expect(await rests()).toBe('#/money')
    await tab.goBack(); expect(await tab.evaluate(() => location.hash)).toBe('#/')
  }, 30_000)
  it('takes its own step away when it is closed, or leads to where they already are, or nowhere', async () => {
    for (const way of ['#shut', '#here', '#call']) {
      if (!await tab.locator('dialog[open]').count()) { await tab.locator('#open').tap(); await tab.locator('dialog[open]').waitFor() }
      await tab.locator(way).tap(); expect(await rests(), way).toBe('#/'); expect(await tab.evaluate(() => history.state?.phoneLayer ?? 0), way).toBe(0)
    }
  }, 30_000)
  it('closes at the first step back and stays where it was', async () => {
    await tab.goBack(); expect(await rests()).toBe('#/')
  }, 30_000)
})
