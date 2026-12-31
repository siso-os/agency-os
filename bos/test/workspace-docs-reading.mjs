// With the showroom dev server running, node bos/test/workspace-docs-reading.mjs <workspace.html URL>
import { strict as assert } from 'node:assert'
import { chromium } from 'playwright-core'
import { LOOKS } from '../src/frame/looks.ts'

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--disable-gpu'] })
try {
  for (const width of [390, 1280, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: width === 390, hasTouch: width === 390, reducedMotion: 'reduce' })
    const target = new URL(process.argv[2])
    target.searchParams.set('fresh', '')
    target.hash = '/docs/plan'
    await page.goto(target.href, { waitUntil: 'commit' })
    await page.waitForSelector('.ws-editor input[type=checkbox]:checked', { timeout: 60000 })
    await page.waitForSelector('.ws-paper > .ws-who-did')
    for (const mode of ['light', 'dark']) for (const look of LOOKS) {
      const result = await page.evaluate(({ mode, look }) => {
        document.documentElement.dataset.mode = mode
        const input = document.querySelector('.ws-editor input[type=checkbox]:checked')
        const owner = input.closest('[data-look]') ?? document.documentElement
        owner.dataset.look = look
        const style = getComputedStyle(input)
        const ticks = ['::before', '::after'].filter(part => getComputedStyle(input, part).content !== 'none')
        const x = selector => document.querySelector(selector).getBoundingClientRect().left
        return { ticks, grid: style.placeItems, delta: x('.ws-paper > .ws-who-did') - x('.ws-paper > header') }
      }, { mode, look })
      assert.deepEqual(result, { ticks: ['::after'], grid: 'center', delta: 0 }, [width, mode, look].join(' '))
    }
    if (process.env.D) {
      await page.locator('.ws-paper > .ws-who-did').scrollIntoViewIfNeeded()
      await page.screenshot({ path: process.env.D + '/ticks-' + width + '.png' })
    }
    console.log(width, LOOKS.length * 2, 'looks and modes passed')
    await page.close()
  }
} finally { await browser.close() }
