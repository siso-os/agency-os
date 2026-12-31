// The picture check: every rule catches the mistake planted for it, and lets the right page through.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Browser, Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { RULES, allowedFrom, englishLeft, gather, isEnglish, ratchet, viewsOf } from '../bin/look/judge.mjs'
import { PAGE_RULES, chromePath, launch, look, open, urlOf } from '../bin/look/run.mjs'
import { sample } from '../workspace/src/sample.ts'

const right = readFileSync(new URL('./look/right.html', import.meta.url), 'utf8')
type Look = { __look: { run(names: string[]): Record<string, { place: string; size: string }[]>; names: string[] } }
const box = 'border:1px solid #888;width:300px;min-height:60px;padding:8px'

/** One planted mistake a rule, put on top of the right page; `at` is the screen it shows on. */
const WRONG: Record<string, { html: string; at?: 'phone' | 'desk' }> = {
  pictures: { html: '<img alt="" src="data:image/png;base64,AAAA" width="40" height="40">' },
  wide: { html: '<div style="width:2000px">Too wide</div>' },
  cut: { html: '<div style="width:60px;overflow:hidden;white-space:nowrap">A line with no dots to say it is cut</div>' },
  overlap: { html: '<div style="height:20px">One line of words</div><div style="margin-top:-18px">Another over it</div>' },
  small: { html: '<p style="font-size:10px">Tiny words</p>' },
  contrast: { html: '<p style="color:#aaa">Faint words</p>' },
  targets: { html: '<button type="button" style="min-height:0;height:20px;min-width:0;width:20px;padding:0">x</button>', at: 'phone' },
  names: { html: '<button type="button"><svg width="16" height="16" aria-hidden="true"></svg></button>' },
  filled: { html: '<button class="main" type="button">Also new</button>' },
  late: { html: '<style>main h1{margin-bottom:400px}</style>', at: 'desk' },
  boxes: { html: `<div style="${box}"><div style="${box}"><div style="${box}">Three deep</div></div></div>` },
  gradients: { html: '<div style="height:60px;background:linear-gradient(90deg,#f00,#00f)"></div>' },
  blur: { html: '<div style="filter:blur(3px);height:20px">Soft</div>' },
  emoji: { html: '<button type="button">🚀 Launch</button>' },
  stripes: { html: '<div style="border-left:4px solid #c00;padding:8px;width:300px;height:40px">Striped</div>' },
  pointer: { html: '<div style="cursor:pointer">Press me</div>' },
  motion: { html: '<style>@keyframes spin{to{rotate:1turn}}</style><div style="width:40px;height:40px;animation:spin 1s infinite">o</div>' },
  empty: { html: '<div style="padding:80px"><p>No orders yet</p></div>' },
  endless: { html: '<div style="height:7000px"></div>' },
  cards: { html: `<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">${`<div style="${box}">A card</div>`.repeat(6)}</div>` },
  missing: { html: '<h1>Page not found</h1>' },
  sizes: { html: '<p style="font-size:28px">One</p><p style="font-size:17px">Two</p><p style="font-size:24px">Three</p>' },
}
const withExtra = (html: string) => right.replace('<main>', `<main>${html}`)

describe('what needs no browser', () => {
  it('knows English from Vietnamese, a name and an address', () => {
    for (const english of ['Done', 'Add a bill', 'Who is on']) expect(isEnglish(english), english).toBe(true)
    for (const other of ['Xong', 'Thêm khoản', 'Mira Print', 'Spring open day', 'you@example.com', 'USD', '42']) expect(isEnglish(other), other).toBe(false)
    expect(englishLeft([{ place: 'a', text: 'Done' }, { place: 'b', text: 'Lantern Foods' }], [{ place: 'a', text: 'Done' }, { place: 'b', text: 'Lantern Foods' }]).map((one) => one.place)).toEqual(['a'])
  })
  it('lets through what was there and stops what is new', () => {
    const hit = (place: string, view = 'desk-light-en') => ({ page: 'home', rule: 'small', place, size: '10 px', view })
    const before = gather([hit('a'), hit('a', 'phone-light-en'), hit('b')])
    expect(before.map((row) => [row.place, row.count, row.views.length])).toEqual([['a', 1, 2], ['b', 1, 1]])
    const allowed = allowedFrom(before)
    expect(ratchet(allowed, before).fresh).toEqual([])
    const after = ratchet(allowed, gather([hit('a'), hit('a'), hit('c')]))
    expect(after.fresh.map((row) => row.place)).toEqual(['a', 'c'])
    expect(after.gone).toEqual(['home|small|b'])
  })
  it('opens twelve views, and puts a page name in the address', () => {
    expect(viewsOf()).toHaveLength(12)
    expect(urlOf('http://x/app.html?fresh', 'orders/4', { mode: 'dark', lang: 'vi' })).toBe('http://x/app.html?fresh=&mode=dark&lang=vi#/orders/4')
    expect(urlOf('http://x/', 'about.html', { mode: 'light', lang: 'en' })).toBe('http://x/about.html?mode=light&lang=en')
  })
  it('holds look-ratchet.json at or below its verified floor with zero burned-down classes', () => {
    const allowed = JSON.parse(readFileSync(new URL('../bin/look/look-ratchet.json', import.meta.url), 'utf8')) as Record<string, number>
    const keys = Object.keys(allowed)
    expect(keys).toEqual([...keys].sort((a, b) => a.localeCompare(b)))
    const byRule: Record<string, number> = {}
    let total = 0
    for (const [key, count] of Object.entries(allowed)) {
      const parts = key.split('|')
      expect(parts.length, key).toBeGreaterThanOrEqual(3)
      expect(count, key).toBeGreaterThan(0)
      byRule[parts[1]!] = (byRule[parts[1]!] ?? 0) + count
      total += count
    }
    for (const burnedDown of ['english', 'targets', 'names', 'sizes', 'small', 'contrast', 'overlap', 'empty', 'filled']) {
      expect(byRule[burnedDown] ?? 0, burnedDown).toBe(0)
    }
    expect(byRule.shift ?? 0).toBeLessThanOrEqual(3)
    expect(total).toBeLessThanOrEqual(36)
  })
  it('keeps Vietnamese workspace sample labels free of English leaks', () => {
    const held = sample({ lang: 'vi' })
    const coreTables = new Set(['projects', 'tasks', 'companies', 'spending', 'things', 'storeroom', 'sellers'])
    const labels: string[] = []
    for (const table of held.table ?? []) {
      if (!coreTables.has(table.id)) continue
      labels.push(table.name, table.one)
      for (const field of table.fields) {
        labels.push(field.name)
        for (const opt of field.options ?? []) labels.push(opt.label)
      }
      for (const view of table.views) labels.push(view.name)
    }
    for (const panel of held.panel ?? []) labels.push(panel.name)
    for (const card of held.card ?? []) if (card.name) labels.push(card.name)
    for (const goal of held.goal ?? []) labels.push(goal.name)
    for (const screen of held.screen ?? []) labels.push(screen.name)
    for (const part of held.part ?? []) if (part.what.is === 'press') labels.push(part.what.words)
    const leaks = labels.filter((word) => isEnglish(word))
    expect(leaks).toEqual([])
  })
})

describe.skipIf(!chromePath())('in a real browser', () => {
  let browser: Browser, desk: Page, phone: Page
  beforeAll(async () => {
    browser = await launch()
    desk = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage()
  }, 60_000)
  afterAll(() => browser?.close())

  const run = async (tab: Page, html: string, names?: string[]) => {
    await tab.setContent(html, { waitUntil: 'load' }); await tab.addScriptTag({ content: PAGE_RULES })
    return tab.evaluate((asked) => { const rules = (window as unknown as Look).__look; return rules.run(asked ?? rules.names) }, names ?? null) as Promise<ReturnType<Look['__look']['run']>>
  }

  it('lets the right page through on every screen', async () => {
    for (const tab of [desk, phone]) {
      const found = await run(tab, right)
      expect(Object.entries(found).filter(([, list]) => list.length)).toEqual([])
    }
  }, 60_000)

  it.each(Object.keys(WRONG))('%s catches its planted mistake', async (rule) => {
    const { html, at = 'desk' } = WRONG[rule]!
    const found = await run(at === 'phone' ? phone : desk, withExtra(html), [rule])
    expect(found[rule]!.length, `${rule}: ${JSON.stringify(found[rule])}`).toBeGreaterThan(0)
  }, 30_000)

  it('has a planted mistake for every rule', async () => {
    const inPage = await desk.evaluate(() => (window as unknown as Look).__look.names)
    expect(inPage.sort()).toEqual(Object.keys(WRONG).sort())
    expect(Object.keys(RULES).sort()).toEqual([...inPage, 'errors', 'requests', 'english', 'shift', 'press'].sort())
  })

  it('catches what only shows while a page opens and is used', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'look-'))
    writeFileSync(join(folder, 'index.html'), right)
    writeFileSync(join(folder, 'wrong.html'), withExtra(`<div id="late"></div><button type="button">Nothing</button><img alt="" src="/gone.png">
      <p id="hello">Hello</p><script>if (location.search.includes('lang=vi')) document.getElementById('hello').textContent = 'Xin chào'; requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => { document.getElementById('late').style.height = '300px' }, 50))); undefined.boom()</script>`))
    writeFileSync(join(folder, 'still.html'), right)
    const site = await open(folder)
    try {
      const hits = await look({ browser, address: site.address, pages: ['wrong.html'], views: viewsOf({ sizes: ['desk'], modes: ['light'] }), rules: ['errors', 'requests', 'english', 'shift', 'press'], jobs: 2 })
      expect([...new Set(hits.map((hit) => hit.rule))].sort()).toEqual(['english', 'errors', 'press', 'requests', 'shift'])
      expect(hits.filter((hit) => hit.rule === 'press').map((hit) => hit.size)).toEqual(['"Nothing" gives no answer'])
      const fine = await look({ browser, address: site.address, pages: ['still.html'], views: viewsOf({ sizes: ['desk'], modes: ['light'], langs: ['en'] }), jobs: 1 })
      expect(fine).toEqual([])
    } finally {
      site.close(); rmSync(folder, { recursive: true, force: true })
    }
  }, 90_000)
})
