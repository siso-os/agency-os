// Speech results are scripted. The controls, pointer capture, review, save and Undo run in the real workspace.
import { existsSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import type { Browser, Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { serve } from '../bin/see-app.mjs'

const has = !!process.env.CI || existsSync(chromePath() ?? '')
const sheet = '.ws-task-sheet', mic = '.ws-task-mic', input = '.ws-jot[data-big] input'
let browser: Browser, server: { httpServer: { address: () => unknown } | null; close: () => Promise<void> }, at = ''
beforeAll(async () => {
  if (!has) return
  server = await serve(); browser = await launch()
  at = 'http://127.0.0.1:' + (server.httpServer!.address() as AddressInfo).port + '/see.html#/day'
}, 120_000)
afterAll(async () => { await browser?.close(); await server?.close() })

async function day(mode: 'local' | 'denied' | 'unsupported', desktop = false) {
  const page = await browser.newPage({ viewport: { width: desktop ? 1366 : 390, height: 844 }, isMobile: !desktop, hasTouch: !desktop, reducedMotion: 'reduce' })
  page.setDefaultTimeout(10_000)
  await page.addInitScript(kind => {
    class Voice {
      static available = async () => 'available'
      onstart?: () => void
      onresult?: (event: object) => void
      onend?: () => void
      onerror?: (event: object) => void
      start() {
        this.onstart?.()
        if (kind === 'denied') { this.onerror?.({ error: 'not-allowed' }); this.onend?.(); return }
        Object.assign(window, { say: (transcript: string) => this.onresult?.({ results: [[{ transcript }]] }) })
      }
      stop() { this.onend?.() }
      abort() {}
    }
    // A build machine has no microphone. A silent track of the page's own goes the same way as a real one.
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream
    Object.assign(window, { SpeechRecognition: kind === 'unsupported' ? undefined : Voice, webkitSpeechRecognition: undefined })
  }, mode)
  await page.goto(at, { timeout: 60_000 })
  await page.waitForFunction(() => 'startSee' in window, undefined, { timeout: 60_000 })
  await page.evaluate(dark => (window as unknown as { startSee: (how: object) => Promise<void> }).startSee({ id: 'day', lang: 'en', mode: dark ? 'dark' : 'light', rows: {}, pictures: '' }), desktop)
  await page.waitForSelector(mic, { timeout: 30_000 })
  return page
}
const say = (page: Page, text: string) => page.evaluate(words => (window as unknown as { say: (s: string) => void }).say(words), text)
async function paste(page: Page, selector: string, text: string) {
  await page.locator(selector).evaluate((field, words) => {
    const data = new DataTransfer(); data.setData('text/plain', words)
    field.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }))
  }, text)
}
describe.skipIf(!has)('the task microphone', () => {
  it('builds drafts while held, reviews edits, adds only on confirmation and undoes once', async () => {
    const page = await day('local')
    try {
      await page.locator(mic).hover(); await page.mouse.down()
      await page.waitForFunction(() => 'say' in window)
      await say(page, 'Call Northline tomorrow at ten')
      await page.waitForSelector(sheet + ' li')
      await say(page, 'Call Northline tomorrow at ten, ask Hana for the photos by Friday, and we need new cups, no rush')
      const add = page.getByRole('button', { name: 'Add 3 tasks' })
      await add.waitFor()
      expect(await add.isDisabled()).toBe(true)
      await page.waitForTimeout(380); await page.mouse.up()
      await page.locator(sheet + ' fieldset:not([disabled])').first().waitFor()
      expect(await page.locator(sheet + ' li').count()).toBe(3)
      await page.locator(sheet + ' fieldset textarea').first().fill('Call Northline office')
      await page.locator(sheet + ' button[aria-label="Clear Time"]').click()
      // Nothing stands on the page behind yet; the words are only in the field.
      expect(await page.getByText('Call Northline office', { exact: true }).and(page.locator(':not(textarea)')).count()).toBe(0)
      await add.click()
      const receipt = page.locator('.ws-task-added')
      const undo = receipt.getByRole('button', { name: 'Undo', exact: true })
      await undo.waitFor()
      expect(await receipt.locator('a').count()).toBe(3)
      expect(await receipt.locator('a small').last().textContent()).toBe('No date')
      expect(await receipt.locator('a span').nth(1).textContent()).toBe('Ask Hana for the photos')
      await undo.click()
      await page.getByText('Undone', { exact: true }).first().waitFor()
      expect(await page.getByText('Call Northline office', { exact: true }).count()).toBe(0)
    } finally { await page.close() }
  }, 120_000)
  it('uses a hold in search for the same draft without sending the words as a query', async () => {
    const page = await day('local')
    try {
      await page.keyboard.press('Control+k')
      await page.locator('.ws-find-mic').hover(); await page.mouse.down()
      await page.waitForFunction(() => 'say' in window)
      await say(page, 'Call Mai mai 10 giờ and send photos thứ Năm tuần sau')
      await page.mouse.up()
      const add = page.getByRole('button', { name: 'Add 2 tasks' })
      await add.waitFor()
      expect(await add.isEnabled()).toBe(true)
      expect(await page.locator('.ws-finder [role=combobox]').inputValue()).toBe('')
      await page.locator(sheet + ' button[aria-label="Remove Task 1"]').click()
      await page.getByRole('button', { name: 'Add 1 task' }).waitFor()
    } finally { await page.close() }
  }, 90_000)
  it('keeps typing and pasting after a refusal and closes without saving', async () => {
    const page = await day('denied')
    try {
      await page.locator(mic).tap()
      await page.locator(sheet + ' p[role=status]').waitFor()
      expect(await page.locator(sheet + ' footer button').innerText()).toBe('Add tasks')
      await page.locator(sheet + ' textarea').fill('Gọi Minh mai 10 giờ\nBuy cups Friday')
      expect(await page.locator(sheet + ' li').count()).toBe(2)
      await page.keyboard.press('Escape')
      await page.locator(sheet).waitFor({ state: 'detached' })
      await paste(page, input, 'Gọi Mai mai 10 giờ\nGửi ảnh thứ Năm tuần sau')
      await page.getByRole('button', { name: 'Add 2 tasks' }).waitFor()
      expect(await page.locator(sheet + ' .kit-date[data-time] > input').first().inputValue()).toBe('10:00')
    } finally { await page.close() }
  }, 90_000)
  it('opens in dark mode from the desktop and keeps ordinary spaces in titles', async () => {
    const page = await day('unsupported', true)
    try {
      await page.locator(input).fill('Buy')
      await page.keyboard.press('Space'); await page.keyboard.type('milk')
      expect(await page.locator(input).inputValue()).toBe('Buy milk')
      await page.locator(input).fill('')
      await page.locator(input).blur()
      await page.keyboard.down('Space'); await page.waitForSelector(sheet); await page.keyboard.up('Space')
      expect(await page.locator('.ask').count()).toBe(0)
      await page.locator(sheet + ' textarea').fill('Call tomorrow at ten\nAsk Hana by Friday\nBuy cups')
      expect(await page.locator(sheet).evaluate(node => node.scrollWidth <= node.clientWidth && node.getBoundingClientRect().bottom <= innerHeight)).toBe(true)
      await page.locator(sheet + ' .kit-date:not([data-time]) > input').first().fill('2027-01-08')
      await page.locator(sheet + ' .kit-date[data-time] > input').first().fill('16:05')
      expect(await page.locator(sheet + ' .kit-date:not([data-time]) > input').first().inputValue()).toMatch(/8 Jan/)
      expect(await page.locator(sheet + ' .kit-date[data-time] > input').first().inputValue()).toBe('16:05')
    } finally { await page.close() }
  }, 90_000)
  it('holds Space in the empty task field and pastes from search without speech support', async () => {
    const page = await day('unsupported')
    try {
      await page.locator(input).focus(); await page.keyboard.down('Space')
      await page.waitForSelector(sheet); await page.keyboard.up('Space')
      await page.keyboard.press('Escape'); await page.locator(sheet).waitFor({ state: 'detached' })
      await page.keyboard.press('Control+k')
      await paste(page, '.ws-finder [role=combobox]', 'Call Mai\nBuy rice')
      await page.getByRole('button', { name: 'Add 2 tasks' }).waitFor()
    } finally { await page.close() }
  }, 90_000)
})
