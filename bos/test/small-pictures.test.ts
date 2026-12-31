// A list of pictures to choose from shows small ones (base/small.ts). Opening it fetched every large picture, 4.7 MB, before anybody asked to see one.
import { existsSync, readdirSync, statSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import type { Browser } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { serve } from '../bin/see-app.mjs'
import { SMALL, differs } from '../bin/small-pictures.mjs'

const HAS = (() => { try { return existsSync(chromePath() ?? '') } catch { return false } })()

it('every picture somebody can choose has its small one, and none is left over', async () => {
  const { missing, over } = await differs()
  expect(missing.map((one: { name: string }) => one.name), 'run: node bos/bin/small-pictures.mjs').toEqual([]); expect(over).toEqual([])
  const files = readdirSync(SMALL); expect(files.length).toBeGreaterThan(50)
  for (const file of files) expect(statSync(path.join(SMALL, file)).size, file).toBeLessThan(16_000)
})

describe.runIf(HAS)('Settings, Look', () => {
  let browser: Browser, server: Awaited<ReturnType<typeof serve>>, at = ''
  beforeAll(async () => { [server, browser] = await Promise.all([serve(), launch()]); at = `http://127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}/see.html` }, 120_000)
  afterAll(async () => { await browser?.close(); await server?.close() })

  it('fetches no large picture for its list, and one large picture when one is chosen', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }), page = await context.newPage(), got: string[] = []
    // The sky behind the page is the lake, and it asks for its own two or three large pictures in its own time, its lamps last of all at night. They are no part of the list; that the lake's tile is a small one is asked below, with the rest.
    page.on('request', (one) => { const { pathname } = new URL(one.url()); if (!pathname.includes('/worlds/lake/') && /\/(pictures|covers|clay|worlds\/[^/]+)\/[^/]+\.webp$/.test(pathname) && !pathname.includes('/person-')) got.push(pathname.split('/').at(-1)!) })
    try {
      await page.goto(`${at}#/settings/look`); await page.waitForFunction(() => 'startSee' in window, undefined, { timeout: 60_000 })
      await page.evaluate((how) => (window as unknown as { startSee: (how: object) => Promise<void> }).startSee(how), { id: 'settings', lang: 'en', mode: 'light', rows: {}, pictures: '' })
      const list = page.locator('.ws-grounds'), shown = () => list.locator('img').evaluateAll((all) => all.every((one) => (one as HTMLImageElement).complete && (one as HTMLImageElement).naturalWidth > 0))
      // The page has one large picture of its own, the harbour. From there on nothing large may come.
      await page.locator('.ws-ground-now button').waitFor(); await expect.poll(() => [...new Set(got)], { timeout: 20_000 }).toEqual(['horizon-first-light-harbour.webp'])
      const before = got.length
      await page.locator('.ws-ground-now button').click(); await list.waitFor()
      // To its end, so that whatever comes only when it is in sight has been asked for.
      await expect.poll(async () => { await list.evaluate((one) => { one.scrollTop = one.scrollTop + one.clientHeight >= one.scrollHeight - 2 ? 0 : one.scrollTop + 300 }); return (await list.locator('img').count()) > 60 && (await shown()) }, { timeout: 20_000 }).toBe(true)
      expect(got.slice(before)).toEqual([])
      const tiles = await list.locator('img').evaluateAll((all) => all.map((tile) => new URL((tile as HTMLImageElement).src).pathname))
      expect(tiles.every((url) => url.includes('/base/small/'))).toBe(true)
      const bytes = [...new Set(tiles)].reduce((sum, url) => sum + statSync(path.join(SMALL, path.basename(url))).size, 0)
      expect(bytes).toBeLessThanOrEqual(374 * 1024)
      await list.getByRole('button', { name: 'Night liner' }).click()
      await expect.poll(() => [...new Set(got.slice(before))], { timeout: 10_000 }).toEqual(['horizon-night-liner.webp'])
    } finally { await context.close() }
  }, 90_000)
})
