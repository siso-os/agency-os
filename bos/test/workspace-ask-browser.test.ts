// The button of Ask in a real browser: on Home, a long list and a bill, at three widths, no word of the page lies under it, neither at the top of the page nor at its
// end. It opens the conversation from there and from the keyboard, and the conversation hides nothing of itself either.
import { existsSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import type { Browser, Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch, settle } from '../bin/look/run.mjs'
import { serve } from '../bin/see-app.mjs'

const HAS = !!process.env.CI || existsSync(chromePath() ?? ''), PAGES = [['home', 'home'], ['a long list', 'orders'], ['a bill', 'money/iT1004']] as const, WIDTHS = [1440, 900, 390] as const
let browser: Browser, server: { httpServer: { address: () => unknown } | null; close: () => Promise<void> }, at = ''
beforeAll(async () => { if (!HAS) return; [server, browser] = await Promise.all([serve(), launch()]); at = `http://127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}/see.html` }, 120_000)
afterAll(async () => { await browser?.close(); await server?.close() })
const open = async (width: number, hash: string) => {
  const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, isMobile: width === 390, hasTouch: width === 390, reducedMotion: 'reduce' }), page = await context.newPage()
  await page.goto(`${at}#/${hash}`); await page.waitForFunction(() => 'startSee' in window, undefined, { timeout: 60_000 })
  await page.evaluate(() => (window as unknown as { startSee: (how: object) => Promise<void> }).startSee({ id: 'home', lang: 'en', mode: 'light', rows: {}, pictures: '' })); await page.waitForSelector('.ws-ask, .bos-thumb'); expect(await settle(page), `${hash} came in`).toBe(true); return page
}
/** The words of the page that lie under the button. What is cut off by the part it scrolls in is not there to be read, so it is not covered either. */
const under = (page: Page, end: boolean) => page.evaluate(async (end) => {
  const long = [...document.querySelectorAll<HTMLElement>('*')].filter((one) => one.scrollHeight > one.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(one).overflowY) && one.clientHeight > innerHeight / 2).sort((a, z) => z.clientHeight * z.clientWidth - a.clientHeight * a.clientWidth)[0] ?? document.scrollingElement!
  long.scrollTop = end ? long.scrollHeight : 0; await new Promise((go) => setTimeout(go, 400))
  const door = [...document.querySelectorAll<HTMLElement>('.ws-ask, .bos-thumb button')].find((one) => one.textContent?.trim() === 'Ask' && one.getClientRects().length); if (!door) return ['there is no button']
  const at = door.getBoundingClientRect(), hits: string[] = [], words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = words.nextNode(); node; node = words.nextNode()) {
    const text = node.textContent!.trim(), parent = node.parentElement!; if (!text || door.contains(node) || parent.closest('.sr-only, style, script') || !parent.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    const range = document.createRange(); range.selectNodeContents(node)
    for (const box of range.getClientRects()) {
      // Of a line half scrolled away only the half that shows can lie under anything.
      let top = box.top, bottom = box.bottom; for (let one: Element | null = parent; one; one = one.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(one).overflowY)) { const edge = one.getBoundingClientRect(); top = Math.max(top, edge.top); bottom = Math.min(bottom, edge.bottom) }
      if (bottom - top <= 1 || box.right <= at.left + 1 || box.left >= at.right - 1 || bottom <= at.top + 1 || top >= at.bottom - 1) continue
      // Behind the bar a page can also be cut off along a shape, which no edge of a box tells: a row that is not at that point at all is not under the button.
      const x = (Math.max(box.left, at.left) + Math.min(box.right, at.right)) / 2, y = (Math.max(top, at.top) + Math.min(bottom, at.bottom)) / 2
      if (getComputedStyle(parent).pointerEvents !== 'none' && !document.elementsFromPoint(x, y).includes(parent)) continue
      hits.push(text.slice(0, 40))
    }
  }
  return hits
}, end)

describe.runIf(HAS)('the button of Ask', () => {
  it.each(WIDTHS)('covers no word of the page at %i wide', async (width) => {
    const all = await Promise.all(PAGES.map(async ([name, hash]) => { const page = await open(width, hash); try { return [name, await under(page, false), await under(page, true)] } finally { await page.context().close() } }))
    expect(all).toEqual(PAGES.map(([name]) => [name, [], []]))
  }, 120_000)
  it.each(PAGES.slice(1))('finds the word of %s that it is put on', async (_, hash) => {
    const page = await open(390, hash); try {
      expect(await under(page, false)).toEqual([])
      const word = await page.evaluate(() => {
        const door = [...document.querySelectorAll<HTMLElement>('.bos-thumb button')].find((one) => one.textContent?.trim() === 'Ask')!, at = door.getBoundingClientRect(), words = document.createTreeWalker(document.querySelector('.bos-notch-page')!, NodeFilter.SHOW_TEXT)
        for (let node = words.nextNode(); node; node = words.nextNode()) {
          const range = document.createRange(); range.selectNodeContents(node); const box = range.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2
          if (!node.textContent!.trim() || node.parentElement!.closest('.sr-only') || box.width < 8 || document.elementFromPoint(x, y) !== node.parentElement) continue
          door.style.translate = `${x - at.left - at.width / 2}px ${y - at.top - at.height / 2}px`; return node.textContent!.trim().slice(0, 40)
        }
        return 'the page has no word'
      })
      expect(await under(page, false)).toContain(word)
    } finally { await page.context().close() }
  }, 60_000)
  it('opens the conversation, and so does the keyboard; Escape shuts it and gives the caret back', async () => {
    const page = await open(1440, 'orders'); try {
      await page.click('.ws-ask'); await page.waitForSelector('.ask textarea'); await page.waitForFunction(() => document.activeElement?.tagName === 'TEXTAREA'); await page.keyboard.press('Escape'); await page.waitForSelector('.ask', { state: 'detached' })
      expect(await page.evaluate(() => document.activeElement?.className)).toContain('ws-ask'); await page.keyboard.press('Control+j'); await page.waitForSelector('.ask textarea')
    } finally { await page.context().close() }
  }, 60_000)
  it('on a phone Escape shuts it from anywhere, the way back finds it open, and a new tap on the same page does not', async () => {
    const page = await open(390, 'orders'), chat = page.locator('.ask'), to = (hash: string) => page.evaluate((hash) => { location.hash = hash }, hash), ask = () => page.locator('.bos-thumb').getByRole('button', { name: 'Ask', exact: true }).tap(); try {
      await ask(); await chat.waitFor(); await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); await page.keyboard.press('Escape'); await chat.waitFor({ state: 'detached' })
      await ask(); await chat.waitFor(); await to('#/money'); await chat.waitFor({ state: 'detached' }); await to('#/orders'); await page.waitForTimeout(600); expect(await chat.count()).toBe(0)
      await page.goBack(); await page.waitForTimeout(400); await page.goBack(); await chat.waitFor()
    } finally { await page.context().close() }
  }, 60_000)
  it('Space turns the page as it always did, and held it speaks', async () => {
    const page = await open(1440, 'orders'); try {
      const top = () => page.evaluate(() => Math.max(...[...document.querySelectorAll('*'), document.scrollingElement!].map((one) => one.scrollTop)))
      await page.mouse.move(700, 600); expect(await top()).toBe(0); await page.keyboard.press(' '); await page.waitForTimeout(700); expect(await top()).toBeGreaterThan(200); expect(await page.locator('.ask').count()).toBe(0)
      await page.keyboard.down(' '); await page.waitForSelector('.ask', { timeout: 5_000 }); await page.keyboard.up(' ')
    } finally { await page.context().close() }
  }, 60_000)
})
