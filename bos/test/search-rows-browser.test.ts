// The search on a phone's glass, in a real browser, at two widths and in both languages: opened the way a thumb does (All places, then the field in that sheet),
// every row says whole what it is, why it was found and what it comes to, and nothing under the thumb changes places.
import { existsSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import type { Browser, Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { serve } from '../bin/see-app.mjs'

const HAS = !!process.env.CI || existsSync(chromePath() ?? ''), F = '.ws-finder', FIELD = `${F} [role=combobox]`, WHO = 'Mai Trinh', CROSS = `${F} div:has(> [role=combobox]) > button:visible`
let browser: Browser, server: { httpServer: { address: () => unknown } | null; close: () => Promise<void> }, at = ''
beforeAll(async () => { if (!HAS) return; [server, browser] = await Promise.all([serve(), launch()]); at = `http://127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}/see.html` }, 120_000)
afterAll(async () => { await browser?.close(); await server?.close() })

async function home(width: number, lang: 'en' | 'vi', first?: (page: Page) => Promise<void>, rows = {}): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' }), page = await context.newPage(); page.setDefaultTimeout(10_000); page.setDefaultNavigationTimeout(60_000)
  // A browser without hearing has no microphone in the field.
  await page.addInitScript(() => { Object.assign(window, { webkitSpeechRecognition: class { start() {} stop() {} abort() {} } }) })
  await first?.(page); await page.goto(`${at}#/home`); await page.waitForFunction(() => 'startSee' in window, undefined, { timeout: 60_000 })
  await page.evaluate(({ lang, rows }) => (window as unknown as { startSee: (how: object) => Promise<void> }).startSee({ id: 'home', lang, mode: 'light', rows, pictures: '' }), { lang, rows }); await page.waitForSelector('.bos-thumb nav'); await page.waitForTimeout(900)
  return page
}
/** The road of a thumb. Not the button in the page's head, and not the keys. */
async function byThumb(page: Page) {
  await page.locator('.bos-thumb nav li:last-child button').tap(); await page.locator('dialog.bos-thumb-sheet[open] .bos-thumb-head button').first().tap()
  await page.waitForSelector(FIELD); await page.waitForTimeout(500)
}
/** What of a row is not to be read whole: it ends outside the row or the copy it stands in, or is cut in it. */
const cut = (page: Page) => page.evaluate((all) => [...document.querySelectorAll<HTMLElement>(all)].flatMap((row) => {
  const copy = row.querySelector('strong')!.parentElement!, inside = (one: DOMRect, of: DOMRect) => one.left >= of.left - 1 && one.right <= of.right + 1 && one.top >= of.top - 1 && one.bottom <= of.bottom + 1
  return [...copy.querySelectorAll<HTMLElement>('strong, small, b, mark')].flatMap((one) => {
    const box = one.getBoundingClientRect(), says = `${one.tagName.toLowerCase()} “${one.textContent}”`
    if (!inside(box, row.getBoundingClientRect()) || !inside(box, one.parentElement!.getBoundingClientRect())) return [`outside: ${says}`]
    return one.matches('strong, small') && (one.scrollWidth > one.clientWidth + 1 || one.scrollHeight > one.clientHeight + 1) ? [`cut: ${says}`] : []
  })
}), `${F} [role=option]:not([aria-hidden])`)
const middle = async (page: Page, what: string) => { const box = await page.locator(what).boundingBox(); return Math.round(box!.x + box!.width / 2) }

describe.skipIf(!HAS).each([[390, 'en'], [390, 'vi'], [360, 'en'], [360, 'vi']] as const)('the search on a phone %i wide, in %s', (width, lang) => {
  it('opens from All places with the cursor in it, reads whole, and Enter opens who was typed', async () => {
    const page = await home(width, lang); try {
      await byThumb(page)
      expect(await page.locator(`dialog ${F}`).count()).toBe(0); expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).toBe('combobox')
      // The hint in the empty field is whole, and ends before the microphone.
      expect(await page.locator(FIELD).evaluate((field: HTMLInputElement) => { const pen = document.createElement('canvas').getContext('2d')!; pen.font = getComputedStyle(field).font; const words = pen.measureText(field.placeholder).width, box = field.getBoundingClientRect(), drawn = document.querySelector('.ws-find-mic > svg')!.getBoundingClientRect(); return [words <= field.clientWidth, box.left + words < drawn.left] })).toEqual([true, true])
      // Before anything is typed: sums under "Needs you", and faces inside the margin.
      expect(await cut(page)).toEqual([]); expect(await page.locator(`${F} [role=option] small > b`).allInnerTexts()).toEqual(expect.arrayContaining([expect.stringMatching(/\d.*\p{Sc}|\p{Sc}.*\d/u)]))
      const edge = await page.locator(F).boundingBox(); for (const look of ['faces', 'pictures']) { const words = await page.locator(`${F} [role=option][data-look=${look}]`).nth(3).locator('strong, small').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().right)); for (const right of words) expect(right).toBeLessThanOrEqual(edge!.x + edge!.width - 16) }
      const mic = await middle(page, '.ws-find-mic'), cross = await middle(page, CROSS); expect(cross).toBeGreaterThan(mic)

      await page.keyboard.type(WHO, { delay: 20 }); await page.waitForTimeout(700); expect(await page.locator(FIELD).inputValue()).toBe(WHO)
      expect(await middle(page, '.ws-find-mic')).toBe(mic); expect(await middle(page, CROSS)).toBe(cross)
      // Why each of them is here is lit in it, and each stands under a heading that says what it is.
      expect(await cut(page)).toEqual([]); const rows = await page.locator(`${F} [role=group] [role=option]`).evaluateAll((all) => all.map((one) => ({ says: one.textContent, lit: !!one.querySelector('mark') }))); expect(rows.length).toBeGreaterThan(3); expect(rows.filter((one) => !one.lit)).toEqual([])
      const heads = await page.locator(`${F} [role=group]`).evaluateAll((all) => all.map((one) => ({ name: one.getAttribute('aria-label'), head: !one.hasAttribute('data-alone') }))); expect(heads.map((one) => one.name)).not.toContain(lang === 'vi' ? 'Bảng' : 'Tables'); const first = heads.findIndex((one) => one.head); if (first >= 0) expect(heads.slice(first).every((one) => one.head)).toBe(true)
      await page.keyboard.press('Enter'); await page.waitForFunction(() => location.hash.startsWith('#/people/')); await page.locator(F).waitFor({ state: 'detached', timeout: 2_000 })
    } finally { await page.context().close() }
  }, 90_000)
})

describe.skipIf(!HAS)('a tap on what the search found on a phone', () => {
  // A sheet that closes takes back the step it had added to the browser's back; it must not take back the page the tap opened.
  it.each([['a person', WHO, `${F} [role=option]`, /^#\/people\/./], ['an order', 'order', `${F} [role=group][aria-label=Orders] [role=option]`, /^#\/orders\/./]])('opens %s and stays there, and one step back is Home', async (_what, words, row, leads) => {
    const page = await home(390, 'en'), where = async () => { await page.waitForTimeout(1_200); return page.evaluate(() => location.hash) }; try {
      await byThumb(page); await page.keyboard.type(words, { delay: 20 }); await page.waitForTimeout(500)
      await page.locator(row).first().tap(); expect(await where()).toMatch(leads); expect(await page.locator(F).count()).toBe(0)
      await page.goBack(); expect(await where()).toBe('#/home'); expect(await page.locator(F).count()).toBe(0)
    } finally { await page.context().close() }
  }, 90_000)
})

describe.skipIf(!HAS)('the search on a phone, opened before its code is there', () => {
  it('keeps the cursor in the field and every letter, as the field that stood in for it goes', async () => {
    let releaseFind!: () => void
    const findHeld = new Promise<void>((resolve) => { releaseFind = resolve })
    const page = await home(390, 'en', async (page) => { await page.route(/\/(?:workspace\/src\/find\.tsx|assets\/workspace-find-[^/]+\.js)/, async (one) => { await findHeld; await one.continue().catch(() => {}) }) }); try {
      await page.locator('.bos-thumb nav li:last-child button').tap(); await page.locator('dialog.bos-thumb-sheet[open] .bos-thumb-head button').first().tap()
      await page.waitForSelector('.ws-finder-soon input'); await page.waitForFunction(() => document.activeElement?.matches('.ws-finder-soon input'))
      // Not only where the cursor ends: the sheet takes it a few thousandths of a second before or after the field does, and who comes last is luck. It must never have it.
      await page.evaluate(() => { const seen = window as unknown as { sheetHad: number }; seen.sheetHad = 0; document.addEventListener('focusin', (event) => { if ((event.target as Element).matches('.ws-finder')) seen.sheetHad++ }, true) }); await page.keyboard.type(WHO.slice(0, 4))
      releaseFind()
      await page.waitForSelector(FIELD); await page.waitForTimeout(500); expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).toBe('combobox')
      expect(await page.evaluate(() => (window as unknown as { sheetHad: number }).sheetHad)).toBe(0); await page.keyboard.type(WHO.slice(4)); expect(await page.locator(FIELD).inputValue()).toBe(WHO)
    } finally { releaseFind(); await page.context().close() }
  }, 90_000)
})

describe.skipIf(!HAS)('acting on a result on the phone', () => {
  it('takes a task, puts it back and opens the right chat without opening the profile', async () => {
    const page = await home(390, 'en', undefined, { row: [{ id: 'press-test', table: 'tasks', values: { name: 'Poster', who: [] }, order: 1, by: 'mai', at: Date.now(), made: Date.now() }] })
    try {
      await byThumb(page)
      const field = page.locator(FIELD), claim = page.getByRole('button', { name: /^Assign to me: Poster/ })
      await field.fill('poster')
      await claim.tap()
      await page.locator('.ws-find-done').getByText('Assigned to you').waitFor()
      expect(await field.inputValue()).toBe('poster')
      expect(await claim.count()).toBe(0)
      await page.locator('.ws-find-done button').tap()
      await claim.waitFor()
      expect(await page.locator(F + ' [role=option][aria-selected=true] strong').textContent()).toBe('Poster')
      await field.fill(WHO)
      await page.getByRole('button', { name: /^Message: Mai Trinh/ }).tap()
      await page.waitForFunction(() => location.hash.startsWith('#/talk/'))
      await page.locator(F).waitFor({ state: 'detached' })
      await page.getByText(WHO, { exact: true }).first().waitFor()
    } finally { await page.context().close() }
  }, 90_000)
})
