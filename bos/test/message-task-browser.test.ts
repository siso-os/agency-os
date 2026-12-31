// Real workspace, synthetic messages. Neither a Chat message nor an Inbox reply is written.
import { existsSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import type { Browser } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { serve } from '../bin/see-app.mjs'

const has = !!process.env.CI || existsSync(chromePath() ?? '')
let browser: Browser, server: { httpServer: { address: () => unknown } | null; close: () => Promise<void> }, at = ''
beforeAll(async () => {
  if (!has) return
  server = await serve(); browser = await launch()
  at = 'http://127.0.0.1:' + (server.httpServer!.address() as AddressInfo).port + '/see.html'
}, 120_000)
afterAll(async () => { await browser?.close(); await server?.close() })

const words = 'Order cups Friday, send photos tomorrow at ten'
async function open(id: 'talk' | 'inbox' | 'day') {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })
  page.setDefaultTimeout(12_000)
  await page.goto(at + '#/' + id + (id === 'day' ? '' : '/proof'), { timeout: 60_000 })
  await page.waitForFunction(() => 'startSee' in window, undefined, { timeout: 60_000 })
  await page.evaluate(({ id, words }) => {
    const at = Date.now()
    const rows = {
      room: [{ id: 'proof', name: 'Studio', kind: 'room', people: ['nora', 'mai'], order: 1, read: {} }],
      message: [{ id: 'sample', room: 'proof', words, marks: {}, at, by: 'mai', files: ['notes'] }],
      thread: [{ id: 'proof', wire: 'pretend', who: { name: 'Northline' }, state: 'open', read: {}, at, made: at }],
      turn: [{ id: 'sample', thread: 'proof', way: 'in', words, at, by: '', files: ['notes'] }],
      file: [{ id: 'notes', name: 'Cups.pdf', type: 'application/pdf', size: 120, by: 'mai', at }],
    }
    return (window as unknown as { startSee: (how: object) => Promise<void> }).startSee({ id, lang: 'en', mode: 'light', rows, pictures: '' })
  }, { id, words })
  return page
}
describe.skipIf(!has)('a message becomes tasks', () => {
  it.each(['talk', 'inbox'] as const)('goes from %s to the whole message and back', async id => {
    const page = await open(id)
    try {
      const message = page.locator('#m-sample')
      await message.waitFor({ timeout: 30_000 })
      if (id === 'talk') { await message.hover(); await message.getByRole('button', { name: 'More', exact: true }).click() }
      await page.getByText('Make a task', { exact: true }).first().click()
      const review = page.locator('.ws-task-sheet')
      await review.waitFor()
      expect(await review.locator('blockquote').textContent()).toBe(words)
      expect(await message.locator('.ws-message-work a').count()).toBe(0)
      await review.locator('fieldset textarea').first().fill('Order blue cups')
      await review.getByRole('button', { name: 'Add 2 tasks' }).click()
      const links = message.locator('.ws-message-work a')
      await links.first().waitFor()
      expect(await links.count()).toBe(2)
      await links.first().click()
      const source = page.locator('.ws-record .ws-task-source')
      await source.waitFor()
      expect(await source.locator('blockquote').textContent()).toBe(words)
      expect(await source.getByText('Cups.pdf').count()).toBe(1)
      await source.locator('a').first().click()
      await message.waitFor()
      expect(page.url()).toContain('/proof/at/sample')
      expect(await links.count()).toBe(2)
    } finally { await page.close() }
  }, 90_000)
  it('unmarks Sunday under the pointer and retains the insertion point', async () => {
    const page = await open('day')
    try {
      const field = page.locator('.ws-jot[data-big] input')
      await field.fill('Sunday')
      await field.evaluate((node: HTMLInputElement) => node.setSelectionRange(2, 2))
      const mark = await page.locator('.ws-jot[data-big] mark').boundingBox()
      await page.touchscreen.tap(mark!.x + mark!.width - 4, mark!.y + 6)
      expect(await page.locator('.ws-jot[data-big] mark').count()).toBe(0)
      expect(await field.evaluate((node: HTMLInputElement) => [node.value, node.selectionStart])).toEqual(['Sunday', 2])
      await field.press('Home')
      await field.pressSequentially('Print ')
      expect(await page.locator('.ws-jot[data-big] mark').count()).toBe(0)
      await field.press('Enter')
      expect(await field.inputValue()).toBe('')
    } finally { await page.close() }
  }, 90_000)
})
