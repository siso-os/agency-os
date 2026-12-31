// The field that searches a list, typed into with real keys in a real browser. A page drawn by hand in a test hears a
// letter in one step; a browser hears it in two, and a listener between the two once drew the field again with the old
// words in it: every letter was lost, on the built page only.
import type { Browser, Page } from 'playwright-core'
import { build, type Rolldown } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'

const FROM = { kit: '../../ui/src/index.ts', parts: '../src/parts/index.ts', desk: '../src/desk/parts/index.ts' }
const file = (path: string) => JSON.stringify(new URL(path, import.meta.url).pathname)
const page = `
import { createElement as h, useState } from 'react'
import { createRoot } from 'react-dom/client'
${Object.entries(FROM).map(([name, path]) => `import { SearchSelect as ${name} } from ${file(path)}`).join('\n')}
const options = [{ value: 'retail', label: 'Giá bán lẻ' }, { value: 'cost', label: 'Giá vốn' }, { value: 'name', label: 'Tên sản phẩm' }, { value: 'pot', label: 'Nồi gang 24 cm', keywords: ['8935000099999'] }]
window.typed = []; window.made = []; window.most = 0
new MutationObserver(() => { window.most = Math.max(window.most, document.querySelectorAll('[role=option]').length) }).observe(document.body, { childList: true, subtree: true })
function One({ name, Part }) {
  const [value, setValue] = useState(null)
  return h('section', { id: name, 'data-value': value ?? '' }, h(Part, { label: name, options, value, onValueChange: setValue, onQueryChange: (now) => window.typed.push(now), footer: name === 'kit' ? (words) => h('button', { type: 'button', onClick: () => window.made.push(words) }, 'New ' + words) : undefined }))
}
createRoot(document.body.appendChild(document.createElement('main'))).render([h('button', { key: 4, id: 'away' }, 'Away'), h(One, { key: 1, name: 'kit', Part: kit }), h(One, { key: 2, name: 'parts', Part: parts }), h(One, { key: 3, name: 'desk', Part: desk })])
`

describe.skipIf(!chromePath())('a search field in a real browser', () => {
  let browser: Browser, tab: Page
  beforeAll(async () => {
    const made = await build({
      configFile: false, logLevel: 'silent', mode: 'production', oxc: { jsx: { runtime: 'automatic', development: false } }, define: { 'process.env.NODE_ENV': '"production"' },
      plugins: [{ name: 'page', resolveId: (id) => (id === 'the-page' ? '\0the-page.js' : undefined), load: (id) => (id === '\0the-page.js' ? page : undefined) }],
      build: { write: false, minify: false, rolldownOptions: { input: 'the-page', output: { format: 'iife', codeSplitting: false } } },
    }) as Rolldown.RolldownOutput
    browser = await launch()
    tab = await browser.newPage({ viewport: { width: 900, height: 700 } })
    tab.setDefaultTimeout(5_000)
    const wrong: string[] = []
    tab.on('pageerror', (one) => { wrong.push(one.message) })
    await tab.setContent('<!doctype html><body></body>')
    await tab.addScriptTag({ content: made.output.find((one) => one.type === 'chunk')?.code ?? '' })
    await tab.locator('#away').waitFor().catch(() => undefined)
    expect(wrong).toEqual([])
  }, 120_000)
  afterAll(() => browser?.close())

  it.each(Object.keys(FROM))('%s keeps every letter, says what is typed, and takes the row that is meant', async (name) => {
    const field = tab.locator(`#${name} input`), typed = () => tab.evaluate(() => (window as unknown as { typed: string[] }).typed.splice(0))
    const held = () => tab.locator(`#${name}`).getAttribute('data-value')
    // Its own list: another may still be fading out beside it.
    const rows = async () => tab.locator(`[id="${await field.getAttribute('aria-controls')}"] [role=option]`).allInnerTexts()
    await field.click(); await typed()
    // In one breath, nothing waited for: the row that fits the words, never one of the list as it stood a letter before.
    await tab.keyboard.type('ten'); await tab.keyboard.press('Enter')
    expect([await field.inputValue(), await held(), await typed()]).toEqual(['Tên sản phẩm', 'name', ['t', 'te', 'ten', '']])
    // Another word right after a pick takes the place of the name that stands there: it once landed behind it.
    await tab.keyboard.type('gia v')
    expect(await field.inputValue()).toBe('gia v')
    expect(await rows()).toEqual(['Giá vốn'])
    expect(await typed()).toEqual(['g', 'gi', 'gia', 'gia ', 'gia v'])
    await tab.evaluate(() => { (window as unknown as { most: number }).most = 0 })
    await tab.keyboard.press('Enter')
    expect([await field.inputValue(), await held(), await typed()]).toEqual(['Giá vốn', 'cost', ['']])
    await expect.poll(() => tab.locator('[role=option]').count(), { timeout: 2_000 }).toBe(0)
    expect(await tab.evaluate(() => (window as unknown as { most: number }).most), 'rows that flashed by as the list left').toBeLessThanOrEqual(1)
    await tab.keyboard.type('nồi')
    expect([await field.inputValue(), await rows()]).toEqual(['nồi', ['Nồi gang 24 cm']])
    await tab.keyboard.press('Escape')
    expect([await field.inputValue(), (await typed()).at(-1)]).toEqual(['Giá vốn', ''])
    await field.click(); await tab.keyboard.type('te'); await tab.locator('#away').click()
    // It fades out as it was: the rows that were not asked for never show on the way.
    expect(await tab.locator('[role=option]').allInnerTexts()).not.toContain('Nồi gang 24 cm')
    expect([await field.inputValue(), (await typed()).at(-1), await field.getAttribute('aria-expanded')]).toEqual(['Giá vốn', '', 'false'])
    // It fades for 90 ms before it leaves the page; two seconds are for a machine that is busy with more.
    await expect.poll(() => tab.locator('[role=option]').count(), { timeout: 2_000 }).toBe(0)
  }, 60_000)

  it('the foot of a list: Tab lands on it, Escape goes back and shuts the list, a press on it shuts the list', async () => {
    const field = tab.locator('#kit input'), foot = tab.locator('.kit-ss-foot button')
    await tab.locator('#away').click(); await field.click()
    await tab.keyboard.type('chao gang'); await tab.keyboard.press('Tab')
    expect(await tab.evaluate(() => document.activeElement?.textContent)).toBe('New chao gang')
    await tab.keyboard.press('Escape')
    expect([await tab.evaluate(() => document.activeElement?.closest('section')?.id), await field.getAttribute('aria-expanded')]).toEqual(['kit', 'false'])
    await tab.keyboard.type('chao gang'); await foot.click()
    expect([await field.getAttribute('aria-expanded'), await tab.evaluate(() => (window as unknown as { made: string[] }).made)]).toEqual(['false', ['chao gang']])
    await expect.poll(() => foot.count(), { timeout: 2_000 }).toBe(0)
  }, 60_000)
})
