// A row that scrolls sideways shows that it goes on (bos/src/desk/screen/scroll-rows.css): the kit's tab list, the
// glance band's phone row and the segmented control's track fade at the edge with more to scroll to, driven by their
// own scroll, and a row that fits never fades.
import { existsSync, readFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Browser, Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { serve } from '../bin/see-app.mjs'
import { resting } from '../../ui/src/tabs/watch-strip.ts'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const css = readFileSync(path.join(REPO, 'bos/src/desk/screen/scroll-rows.css'), 'utf8')
const supports = css.slice(css.indexOf('@supports (animation-timeline: scroll())'))

describe('rows that scroll sideways', () => {
  it('cover the tab list, the phone row of numbers and the segmented track, each following its own scroll', () => {
    for (const row of ['.kit-tabs-list', '.kit-statband[data-phone="row"]', '.kit-segmented > [class*="track"]']) expect(supports, row).toContain(row)
    expect(supports.match(/animation-timeline: scroll\(self inline\);/g)).toHaveLength(2)
    expect(supports).toMatch(/mask-image: linear-gradient\(to right, transparent, #000 var\(--kit-row-fade-start\), #000 calc\(100% - var\(--kit-row-fade-end\)\), transparent\)/)
  })

  it('never fade a row that fits: every value starts at 0 and only a scroll moves it', () => {
    for (const name of ['--kit-row-fade-start', '--kit-row-fade-end', '--fade-start', '--fade-end']) {
      expect(css).toContain(`@property ${name} { syntax: '<length>'; inherits: false; initial-value: 0px; }`)
    }
  })

  it('fade only the end at rest and only the start at the far end', () => {
    expect(css).toMatch(/0% \{ --kit-row-fade-start: 0px; --kit-row-fade-end: 24px; \}/)
    expect(css).toMatch(/100% \{ --kit-row-fade-start: 24px; --kit-row-fade-end: 0px; \}/)
    expect(css).toMatch(/0% \{ --fade-start: 0px; --fade-end: 20px; \}/)
    expect(css).toMatch(/100% \{ --fade-start: 20px; --fade-end: 0px; \}/)
  })
})

/** The long strip's own numbers at a width, read from the sheet: how many choices it holds, and how much of a neighbour shows. */
function strip(width: number) {
  const long = css.slice(css.indexOf('@media (max-width: 520px)')), [wide, narrow] = long.split('@media (max-width: 379px)') as [string, string]
  const one = (from: string, name: string) => Number(new RegExp(`${name}: ([\\d.]+);`).exec(from)?.[1])
  return { holds: one(width <= 379 ? narrow : wide, '--choices'), piece: one(wide, '--strip-piece') }
}
/** Where a strip of n choices can come to rest, counted in choices: each one's start stands a piece in from the edge, as far as the strip goes. */
const rests = (n: number, holds: number, piece: number) => [...new Set(Array.from({ length: n }, (_, k) => Number(Math.min(n - holds, Math.max(0, k - piece)).toFixed(4))))]
const part = (at: number) => Number((at - Math.floor(at)).toFixed(4))

describe('a long strip on a phone', () => {
  it.each([360, 390])('at %i never rests on a whole choice while there is more on that side', (width) => {
    const { holds, piece } = strip(width)
    expect(holds).toBe(width === 360 ? 2.5 : 3.5)
    for (let n = 5; n <= 20; n++) for (const at of rests(n, holds, piece)) {
      const before = 1 - part(at), after = part(at + holds), says = `${n} choices, resting at ${at}`
      if (at > 0) { expect(before, says).toBeGreaterThanOrEqual(.5); expect(before, says).toBeLessThanOrEqual(.75) }
      if (at < n - holds) { expect(after, says).toBeGreaterThanOrEqual(.5); expect(after, says).toBeLessThanOrEqual(.75) }
      else expect(after, `${says}: the last one is whole`).toBe(0)
    }
  })
  it('snaps by the piece, and counts choices only: the underline of a row of four is no fifth', () => {
    expect(css).toContain('scroll-padding-inline: calc(100% / var(--choices) * var(--strip-piece));')
    expect(css).not.toMatch(/:has\(> :nth-child\(5\)\)/)
  })
})

/* On a phone a row either holds all its tabs or its edge cuts through one, never between two: a row that ends exactly after its third tab looks whole, and nobody finds the fourth. And it is
   never taller than two lines. Real pages in a real browser, because where a row ends hangs on its words. Rows of four in both languages, and one of five. */
const HAS = !!process.env.CI || existsSync(chromePath() ?? ''), PAGES = ['buying', 'debts', 'stock', 'after', 'studio'] as const, WIDTHS = [360, 390, 430] as const, LEAST = 24
const ROW = '.ws :is(.kit-tabs-list, nav[data-strip])'

describe('a row that has to scroll', () => {
  it('finds a place to rest for each tab where the edge cuts through the next name', () => {
    for (const [names, room] of [[[138, 152, 40, 114], 342], [[127, 126, 89, 76], 312], [[127, 126, 89, 76], 342], [[75, 68, 60, 134], 312], [[143, 130, 109, 133], 382]] as const) {
      const { side, before, says } = resting(names.map((letters, n) => ({ letters, tail: n % 2 ? 26 : 0 })), 4, room)
      expect(says, String(names)).toBeGreaterThanOrEqual(LEAST); expect(side).toBeGreaterThanOrEqual(6); for (const piece of before) expect(piece).toBeGreaterThanOrEqual(28)
    }
    // Purchases, To order 61, Invoices 6, Waiting for goods 21, at 360 wide: 6 px beside each name leaves 23 of the last one. Half a pixel less is enough.
    const buying = resting([{ letters: 75, tail: 0 }, { letters: 61, tail: 31 }, { letters: 60, tail: 26 }, { letters: 130, tail: 31 }], 0, 312)
    expect(buying.says).toBeGreaterThanOrEqual(LEAST); expect(buying.side).toBe(5.5)
  })
})

describe.runIf(HAS)('a row of tabs on a phone', () => {
  let browser: Browser, server: Awaited<ReturnType<typeof serve>>, at = ''
  beforeAll(async () => { [server, browser] = await Promise.all([serve(), launch()]); at = `http://127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}/see.html` }, 120_000)
  afterAll(async () => { await browser?.close(); await server?.close() })

  const open = async (id: string, lang: string) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' }), page = await context.newPage()
    await page.goto(`${at}#/${id}`); await page.waitForFunction(() => 'startSee' in window, undefined, { timeout: 60_000 })
    await page.evaluate((how) => (window as unknown as { startSee: (how: object) => Promise<void> }).startSee(how), { id, lang, mode: 'light', rows: {}, pictures: '' })
    await page.waitForSelector(ROW); await page.evaluate(() => document.fonts.ready)
    return page
  }
  /** What is wrong with the row as it stands. `short`: a place it can rest at with more behind its edge and too little of the next tab in sight, or a name too wide for its tab.
      `tall`: a tab of more than two lines, a number under its name counted. `broken`: a name on two lines although one fewer would do, or a longer one than it stands whole. `moved`: a tab of a row that fits by itself which is not
      as wide as its own words make it. `names`: the names that stand on two lines. */
  const wrong = (page: Page) => page.evaluate(async ([ROW, least]) => {
    const drawn = () => new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)))
    await drawn()
    const row = document.querySelector<HTMLElement>(ROW)!, tabs = [...row.querySelectorAll<HTMLElement>(':scope > :is(.kit-tabs-tab, a)')], few = tabs.length < 5
    const short: string[] = [], tall: string[] = [], broken: string[] = [], moved: string[] = [], names: string[] = []
    const lines = (of: Node) => { const range = document.createRange(); range.selectNodeContents(of); const mid: number[] = []; for (const box of range.getClientRects()) { const y = box.top + box.height / 2; if (box.width && !mid.some((one) => Math.abs(one - y) < 8)) mid.push(y) } return mid.length }
    for (const tab of tabs) {
      if (few && lines(tab) > 2) tall.push(`"${tab.textContent}" stands on ${lines(tab)} lines`)
      if (few && lines(tab.firstChild!) > 1) names.push(tab.firstChild!.textContent!)
      if (tab.scrollWidth > tab.clientWidth + 1) short.push(`"${tab.textContent}" is ${tab.scrollWidth} wide in a tab of ${tab.clientWidth}`)
    }
    for (const first of tabs) {
      row.scrollLeft = first.offsetLeft - (parseFloat(getComputedStyle(first).scrollMarginLeft) || 0); await drawn()
      const end = row.getBoundingClientRect().left + row.clientLeft + row.clientWidth
      if (row.scrollWidth - row.clientWidth - row.scrollLeft <= 1) break
      const next = tabs.find((tab) => tab.getBoundingClientRect().right > end + 1), shows = next ? end - next.getBoundingClientRect().left : 0
      if (few && next) { const range = document.createRange(); range.selectNodeContents(next.firstChild!); if (range.getBoundingClientRect().right < end + 6) short.push(`all letters of "${next.textContent}" stand before the edge with "${first.textContent}" first`) }
      if (shows < least) short.push(`${Math.round(shows)} px of "${next?.textContent ?? ''}" with "${first.textContent}" first`)
    }
    row.scrollLeft = 0
    const now = tabs.map((tab) => tab.getBoundingClientRect().width), way = row.dataset.fit
    const two = tabs.filter((tab) => tab.dataset.breaks !== undefined), tall_ = row.offsetHeight, letters = (tab: Element) => { const range = document.createRange(); range.selectNodeContents(tab.firstChild!); return range.getBoundingClientRect().width }
    if (few) for (const tab of two) { delete tab.dataset.breaks; if (row.scrollWidth <= row.clientWidth && row.offsetHeight <= tall_ + 1) broken.push(`"${tab.textContent}" breaks and need not`); tab.dataset.breaks = '' }
    if (few && two.length) {
      for (const tab of two) delete tab.dataset.breaks
      const least = Math.min(...two.map(letters)); for (const tab of tabs) if (!two.includes(tab) && !tab.querySelector('.kit-tabs-count') && letters(tab) > least + 1) broken.push(`"${tab.textContent}" is longer and stands whole`)
      for (const tab of two) tab.dataset.breaks = ''
    }
    if (few) {
      delete row.dataset.fit
      const own = document.head.appendChild(document.createElement('style'))
      own.textContent = `${ROW} > :is(.kit-tabs-tab, a) { flex: none !important; white-space: nowrap !important; }`
      if (row.scrollWidth <= row.clientWidth) tabs.forEach((tab, n) => { const is = tab.getBoundingClientRect().width; if (Math.abs(is - now[n]!) > 0.1) moved.push(`"${tab.textContent}" is ${now[n]} wide, its words ask ${is}`) })
      own.remove(); if (way) row.dataset.fit = way
    }
    return { short, tall, broken, moved, names, way }
  }, [ROW, LEAST] as const)
  const said = (id: string, width: number, one: Awaited<ReturnType<typeof wrong>>) => [...one.short, ...one.tall, ...one.broken, ...one.moved].map((word) => `${id} ${width}: ${word}`)

  it.each(['vi', 'en'])('shows a good part of the next tab wherever it goes on, stands on two lines at most and breaks a name last, and leaves a row that fits alone (%s)', async (lang) => {
    const ways: Record<string, string> = {}, names: Record<string, string[]> = {}
    const all = await Promise.all(PAGES.map(async (id) => {
      const page = await open(id, lang), found: string[] = []
      try {
        for (const width of WIDTHS) { await page.setViewportSize({ width, height: 844 }); const one = await wrong(page); found.push(...said(id, width, one)); ways[`${id} ${width}`] = one.way ?? '1'; names[`${id} ${width}`] = one.names }
        return found
      } finally { await page.context().close() }
    }))
    expect(all.flat()).toEqual([])
    if (lang === 'vi') { expect(ways).toMatchObject({ 'stock 390': '2', 'stock 430': '1' }); expect(names['stock 360']).toEqual(['Chuyển kho']); expect(names['debts 360']).toEqual(['Nhắc tự động']); expect(names['buying 390']!.length).toBeLessThan(2) }
  }, 120_000)

  it('stands right in the first picture, takes a number that arrives late, and comes to rest', async () => {
    const page = await open('stock', 'vi')
    try {
      // Away and back: the letters are there already, so what the first picture shows is the script's own doing.
      const way = await page.evaluate((ROW) => document.querySelector<HTMLElement>(ROW)!.dataset.fit, ROW); expect(way).toBe('2')
      await page.evaluate(() => { location.hash = '#/orders' }); await page.waitForFunction((ROW) => !document.querySelector(ROW)?.textContent?.includes('Tồn kho'), ROW)
      const first = await page.evaluate((ROW) => new Promise<string | undefined>((go) => {
        const seen = new MutationObserver(() => { const row = document.querySelector<HTMLElement>(ROW); if (row?.textContent?.includes('Tồn kho')) { seen.disconnect(); requestAnimationFrame(() => go(row.dataset.fit)) } })
        seen.observe(document.body, { childList: true, subtree: true }); location.hash = '#/stock'
      }), ROW)
      expect(first).toBe('2')
      const late = async (count: string) => page.evaluate(([ROW, count]) => { const tab = document.querySelectorAll(`${ROW} > .kit-tabs-tab`)[1]!, own = tab.querySelector('.kit-tabs-count') ?? tab.appendChild(Object.assign(document.createElement('span'), { className: 'kit-tabs-count' })); own.textContent = count }, [ROW, count] as const)
      for (const count of ['7', '1.284']) { await late(count); const one = await wrong(page); expect(said('stock', 390, one)).toEqual([]); expect(one.way, count).toBe('3') }
      // Through every way there is: at one width the row changes once at most, and not back.
      for (let width = 330; width <= 430; width += 7) {
        await page.setViewportSize({ width, height: 844 })
        const seen = await page.evaluate(async (ROW) => {
          const row = document.querySelector<HTMLElement>(ROW)!, all: string[] = []
          for (let n = 0; n < 12; n++) { await new Promise((go) => requestAnimationFrame(go)); const is = `${row.clientWidth}: ${row.dataset.fit}`; if (is !== all.at(-1)) all.push(is) }
          return all.filter((one) => one.startsWith(`${row.clientWidth}:`))
        }, ROW)
        expect(seen.length, `at ${width}: ${seen.join(', ')}`).toBeLessThan(3); expect(new Set(seen).size, `there and back at ${width}: ${seen.join(', ')}`).toBe(seen.length)
      }
      // Bigger letters: a tab changes size and nothing else does.
      const fit = () => page.evaluate((ROW) => document.querySelector<HTMLElement>(ROW)!.dataset.fit, ROW); expect(await fit()).toBe('2')
      await page.evaluate((ROW) => { for (const tab of document.querySelectorAll<HTMLElement>(`${ROW} > .kit-tabs-tab`)) tab.style.fontSize = '16.5px' }, ROW)
      await page.waitForFunction((ROW) => document.querySelector<HTMLElement>(ROW)!.dataset.fit === '3', ROW, { timeout: 5000 })
    } finally { await page.context().close() }
  }, 120_000)
})
