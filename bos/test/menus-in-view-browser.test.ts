// What opens from the top edge stays on the glass. The sheet behind More once hung from the right side of its button: on a laptop its first column lay off the left
// edge, and three columns stood where there are four. Only a real browser knows where a thing lies, so the real app is opened and every sheet is measured.
import { existsSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import type { Browser, Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { serve } from '../bin/see-app.mjs'
import { pageSays, pageStands } from '../checks/page.mjs'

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

async function open(lang: 'en' | 'vi', dress = {}, here = '.bos-notch-rest > button'): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 1440, height: 780 }, reducedMotion: 'reduce' }); page.setDefaultTimeout(12_000)
  await page.goto(at + '#/home', { timeout: 60_000 }); await page.waitForFunction(() => 'startSee' in window, undefined, { timeout: 60_000 })
  await page.evaluate(({ lang, dress }) => (window as unknown as { startSee: (one: object) => Promise<void> }).startSee({ id: 'home', lang, mode: 'light', rows: {}, dress }), { lang, dress })
  await page.waitForSelector(here); return page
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

/** How far the words of the places stand from what is painted behind them, and how light that is: the browser itself is asked for both colours. */
const words = (page: Page, menu: string) => page.evaluate((menu) => {
  const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!
  const light = (...over: string[]) => { pen.clearRect(0, 0, 1, 1); for (const one of over) { pen.fillStyle = one; pen.fillRect(0, 0, 1, 1) } const [r, g, b] = [...pen.getImageData(0, 0, 1, 1).data].map((n) => (n / 255 <= .04045 ? n / 255 / 12.92 : ((n / 255 + .055) / 1.055) ** 2.4)); return .2126 * r! + .7152 * g! + .0722 * b! }
  const behind = (at: Element | null): string => { for (; at; at = at.parentElement) { const said = getComputedStyle(at).backgroundColor; if (!/^rgba\(.*, 0\)$|^transparent$|\/ 0\)$/.test(said)) return said } return '#fff' }
  const places = [...document.querySelectorAll(`${menu} nav [data-sidebar='menu-button']:not([data-active='true'])`)], ground = behind(document.querySelector(`${menu} .ws-side-deep`)), dark = light(ground)
  return { ground: dark, places: places.length, least: Math.min(...places.map((one) => { const on = light(ground, getComputedStyle(one).color); return (Math.max(on, dark) + .05) / (Math.min(on, dark) + .05) })) }
}, menu)
describe.skipIf(!has)('a side menu on the deep colour of the business', () => {
  // On a phone the menu is a sheet of its own, hung elsewhere on the page: it stayed white there, and a light logo could not be seen on it (31 Dec 2026).
  it('is dark with words that read, beside the page and as the sheet a phone opens', async () => {
    const page = await open('en', { frame: 'side', side: 'deep', look: '#ff5fa2' }, '.ws-side-deep')
    try {
      const beside = await words(page, '.ws-side-bar'); expect(beside.places).toBeGreaterThan(3); expect(beside.ground).toBeLessThan(.05); expect(beside.least).toBeGreaterThan(4.5)
      await turn(page, 390, 844); await page.locator('.kit-tabbar button[aria-expanded]').last().click(); await page.waitForSelector("[data-mobile='true'] .ws-side-deep")
      const sheet = await words(page, "[data-mobile='true']"); expect(sheet.places).toBeGreaterThan(3); expect(sheet.ground).toBeLessThan(.05); expect(sheet.least).toBeGreaterThan(4.5)
    } finally { await page.close() }
  }, 90_000)
})
describe.skipIf(!has)('what a page says, as an app\'s own test reads it', () => {
  // An app whose logo is its name in letters failed its own first test: the name was there, as a picture (31 Dec 2026).
  it('holds the name of a picture that is on the glass, and of no other', async () => {
    const page = await browser.newPage()
    try {
      await page.setContent('<h1>Today</h1><img alt="Tarn" width="40" height="20"><span role="img" aria-label="Rowan">x</span><img alt="Hidden" style="display:none"><img alt="">')
      const said = await pageSays(page); expect(said).toContain('Today'); expect(said).toContain('Tarn'); expect(said).toContain('Rowan'); expect(said).not.toContain('Hidden')
    } finally { await page.close() }
  })
  it('waits for the page, however long its records are on their way', async () => {
    const page = await browser.newPage()
    try {
      await page.setContent('<div id="root"></div><script>const root = document.querySelector("#root"); setTimeout(() => { root.innerHTML = "<p data-waiting>Loading</p>" }, 50); setTimeout(() => { root.innerHTML = "<h1>Today</h1>" }, 900)</script>')
      await pageStands(page); expect(await pageSays(page)).toBe('Today')
    } finally { await page.close() }
  })
})
