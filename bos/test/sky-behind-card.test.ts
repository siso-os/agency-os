// Home on a desk: the first card lies over the lower edge of the picture, and beside the card the picture goes on down to its own end (base/sky/sky.css).
// The browser of these tests has no graphics card. That is where it broke: what the bar at the top covers of the sky, Chromium left out at its foot, and a band stood on both sides of the card.
import { existsSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import type { Browser, Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { serve } from '../bin/see-app.mjs'

const HAS = (() => { try { return existsSync(chromePath() ?? '') } catch { return false } })()

describe.runIf(HAS)('the picture beside the first card of Home', () => {
  let browser: Browser, server: Awaited<ReturnType<typeof serve>>, at = ''
  beforeAll(async () => { [server, browser] = await Promise.all([serve(), launch()]); at = `http://127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}/see.html` }, 120_000)
  afterAll(async () => { await browser?.close(); await server?.close() })

  const open = async (mode: string, hour: string) => {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })).newPage()
    await page.clock.setSystemTime(new Date(`2026-12-30T${hour}:00Z`))
    await page.goto(`${at}#/`); await page.waitForFunction(() => 'startSee' in window, undefined, { timeout: 60_000 })
    await page.evaluate((how) => (window as unknown as { startSee: (how: object) => Promise<void> }).startSee(how), { id: 'home', lang: 'en', mode, rows: {}, pictures: '' })
    await page.waitForSelector(".ws-lake[data-drawn='here']", { state: 'attached', timeout: 30_000 }); await page.waitForSelector('.ws-home-first'); await page.evaluate(() => document.fonts.ready)
    return page
  }
  /** The largest step of a colour, 0 to 255, from one row to the next in the ground left of the card, where the picture is even: down to where the picture ends. */
  const step = async (page: Page, width: number) => {
    await page.setViewportSize({ width, height: 900 }); await page.evaluate(() => new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(go, 150)))))
    const part = await page.evaluate(() => {
      const box = (of: string) => document.querySelector(of)!.getBoundingClientRect(), card = box('.ws-home-first'), hero = box('.ws-hero'), y = Math.round(card.top) - 20
      return { x: Math.round(hero.left) + 2, y, width: Math.floor(card.left - hero.left) - 8, height: Math.round(hero.bottom) - 2 - y }
    })
    expect(part.width, `room beside the card, ${width} wide`).toBeGreaterThan(12); expect(part.height, `the card lies over the picture, ${width} wide`).toBeGreaterThan(50)
    // The whole page, cut afterwards: asked for a part of it, the browser draws that part anew and the fault is gone from the picture.
    return page.evaluate(async ([png, { x, y, width, height }]) => {
      const map = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()), sheet = new OffscreenCanvas(map.width, map.height).getContext('2d')!; sheet.drawImage(map, 0, 0)
      const { data } = sheet.getImageData(x, y, width, height), rows = Array.from({ length: height }, (_, row) => [0, 1, 2].map((c) => { let sum = 0; for (let n = 0; n < width; n += 1) sum += data[(row * width + n) * 4 + c]!; return sum / width }))
      return Math.max(...rows.slice(1).flatMap((row, n) => row.map((value, c) => Math.abs(value - rows[n]![c]!))))
    }, [(await page.screenshot()).toString('base64'), part] as const)
  }

  it.each([['light', '07:40'], ['dark', '21:30']])('goes on to its own end at every width, alone and beside Ask (%s, %s)', async (mode, hour) => {
    const page = await open(mode, hour), wrong: string[] = []
    try {
      // Beside Customize the cards stand in a board of their own under the picture, so nothing lies over it there.
      for (const panel of ['alone', 'Ask']) {
        if (panel === 'Ask') { await page.locator('.ws-ask').click(); await page.waitForSelector('.ws-beside .ask') }
        for (const width of [900, 1100, 1440, 1920]) { const most = await step(page, width); if (most > 5) wrong.push(`${width} wide, ${panel}: a step of ${Math.round(most)}`) }
      }
      expect(wrong).toEqual([])
    } finally { await page.context().close() }
  }, 120_000)
})
