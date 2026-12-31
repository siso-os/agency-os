// What opens from the top edge stays on the glass. The sheet behind More once hung from the right side of its button: on a laptop its first column lay off the left
// edge, and three columns stood where there are four. Only a real browser knows where a thing lies, so the real app is opened and every sheet is measured.
import { existsSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import type { Browser, Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { serve } from '../bin/see-app.mjs'

const has = !!process.env.CI || existsSync(chromePath() ?? '')
// Laptops and their full screens, a wide screen, and a window beside another: there the places fold behind the one you are in, and that is the sheet.
const SIZES = [[1920, 1000], [1512, 860], [1440, 780], [1366, 650], [1280, 640]] as const, FOLDED = [[1100, 700], [900, 700], [700, 600]] as const
let browser: Browser, server: { httpServer: { address: () => unknown } | null; close: () => Promise<void> }, at = ''
beforeAll(async () => {
  if (!has) return
  server = await serve(); browser = await launch()
  at = 'http://127.0.0.1:' + (server.httpServer!.address() as AddressInfo).port + '/see.html'
}, 120_000)
afterAll(async () => { await browser?.close(); await server?.close() })

async function open(lang: 'en' | 'vi'): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 1440, height: 780 }, reducedMotion: 'reduce' }); page.setDefaultTimeout(12_000)
  await page.goto(at + '#/home', { timeout: 60_000 }); await page.waitForFunction(() => 'startSee' in window, undefined, { timeout: 60_000 })
  await page.evaluate((lang) => (window as unknown as { startSee: (one: object) => Promise<void> }).startSee({ id: 'home', lang, mode: 'light', rows: {} }), lang)
  await page.waitForSelector('.bos-notch-rest > button'); return page
}
const turn = async (page: Page, width: number, height: number) => { await page.setViewportSize({ width, height }); await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))) }
/** How far this goes over each side of the glass, and what of its rows lies outside its sides. */
const over = (page: Page, sheet: string) => page.waitForSelector(sheet).then(() => page.evaluate((sheet) => {
  const one = document.querySelector<HTMLElement>(sheet)!, box = one.getBoundingClientRect(), rows = [...one.querySelectorAll<HTMLElement>('a, button')].filter((row) => row.getClientRects().length)
  const off = Math.max(0, -box.left, -box.top, box.right - innerWidth, box.bottom - innerHeight)
  return { off: Math.round(off), below: Math.max(0, one.scrollHeight - one.clientHeight), rows: rows.length, cut: rows.filter((row) => { const r = row.getBoundingClientRect(); return r.left < Math.max(0, box.left) - 1 || r.right > Math.min(innerWidth, box.right) + 1 }).map((row) => row.title || row.textContent) }
}, sheet))

describe.skipIf(!has)('what opens from the top edge', () => {
  it.each(['en', 'vi'] as const)('keeps every column of More on the glass at every width, also while the window changes: %s', async (lang) => {
    const page = await open(lang)
    try {
      await page.click('.bos-notch-rest > button')
      for (const [width, height] of SIZES) {
        await turn(page, width, height)
        // Nothing is left below the edge either: on a laptop the whole of it is seen at once.
        const said = await over(page, '.bos-notch-all'); expect(said, `${width} wide`).toMatchObject({ off: 0, below: 0, cut: [] }); expect(said.rows, `${width} wide`).toBeGreaterThan(20)
      }
      for (const [width, height] of FOLDED) {
        await turn(page, width, height); if (!(await page.$('.bos-notch-bit[data-open] > ul'))) await page.click('.bos-notch-now')
        const said = await over(page, '.bos-notch-bit[data-open] > ul'); expect(said, `${width} wide`).toMatchObject({ off: 0, cut: [] }); expect(said.rows, `${width} wide`).toBeGreaterThan(20)
      }
    } finally { await page.close() }
  }, 90_000)
})
