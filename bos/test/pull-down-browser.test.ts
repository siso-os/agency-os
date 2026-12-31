// A sheet pulled down on a phone goes on from where the finger let go. It once jumped back up to its place and faded there, which no test in a made-up page
// can see: only a real browser moves anything. So a finger pulls each kind of sheet here, and its place is read in every frame until it is gone.
import type { Browser, BrowserContext, CDPSession, Page } from 'playwright-core'
import { build, type Rolldown } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { curveFrom } from '../../ui/src/pick/pull-down.ts'

const file = (path: string) => new URL(path, import.meta.url).pathname
const page = `
import { createElement as h, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PickPop } from ${JSON.stringify(file('../../ui/src/pick/pick-pop.tsx'))}
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from ${JSON.stringify(file('../../ui/src/menu/menu.tsx'))}
import { pulledDown, useDialog } from ${JSON.stringify(file('../src/loved/use-sheet.ts'))}
const rows = (tag) => Array.from({ length: 7 }, (_, n) => h(tag, { key: n, style: { minHeight: 48 } }, 'Row ' + n))
function Chooser() { const at = useRef(null), [open, set] = useState(false); return [h('button', { key: 1, id: 'chooser', ref: at, onClick: () => set(true) }, 'Chooser'), h(PickPop, { key: 2, anchor: at, open, onClose: () => { if (!window.refuses) set(false) }, label: 'Choose' }, rows('p'))] }
function Dialog() {
  const box = useRef(null), [open, set] = useState(false), pull = useMemo(() => pulledDown(() => { if (!window.refuses) set(false) }), []), ref = useMemo(() => (el) => { box.current = el; return pull(el) }, [pull])
  useDialog(box, open)
  return [h('button', { key: 1, id: 'dialog', onClick: () => set(true) }, 'Dialog'), h('dialog', { key: 2, ref, className: 'held' }, rows('p'))]
}
createRoot(document.body.appendChild(document.createElement('main'))).render([h(Chooser, { key: 1 }), h(DropdownMenu, { key: 2 }, h(DropdownMenuTrigger, { id: 'menu' }, 'Menu'), h(DropdownMenuContent, null, rows(DropdownMenuItem))), h(Dialog, { key: 3 })])
// The place of the sheet in every frame, and when the finger went up.
window.seen = []; addEventListener('touchend', () => seen.push('up'), true)
const step = () => { const box = document.querySelector('.kit-pick, dialog[open]'), how = box && getComputedStyle(box); seen.push(how && how.opacity > .02 ? box.getBoundingClientRect().top : null); requestAnimationFrame(step) }; step()
`
// The workspace holds its dialogs with a rule like this one: only the length in it moves them.
const HELD = 'main { padding: 20px } button { min-height: 44px } dialog.held { position: fixed !important; inset: auto 8px 8px !important; width: auto; margin: 0; translate: 0 var(--ws-drag, 0px) !important }'
const KINDS = ['chooser', 'menu', 'dialog'], SHEET = '.kit-pick, dialog[open]'

describe.skipIf(!chromePath())('a sheet that a finger pulls down', () => {
  let browser: Browser, code = '', css = ''
  beforeAll(async () => {
    const made = await build({
      configFile: false, logLevel: 'silent', mode: 'production', oxc: { jsx: { runtime: 'automatic', development: false } }, define: { 'process.env.NODE_ENV': '"production"' },
      plugins: [{ name: 'page', resolveId: (id) => (id === 'the-page' ? '\0the-page.js' : undefined), load: (id) => (id === '\0the-page.js' ? page : undefined) }],
      build: { write: false, minify: false, rolldownOptions: { input: 'the-page', output: { format: 'iife', codeSplitting: false } } },
    }) as Rolldown.RolldownOutput
    for (const one of made.output) if (one.type === 'chunk') code = one.code; else if (one.fileName.endsWith('.css')) css += String(one.source)
    browser = await launch()
  }, 120_000)
  afterAll(() => browser?.close())

  let context: BrowserContext, tab: Page, cdp: CDPSession
  const open = async (kind: string, reducedMotion: 'reduce' | 'no-preference' = 'no-preference') => {
    context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion })
    tab = await context.newPage(); tab.setDefaultTimeout(5_000); cdp = await context.newCDPSession(tab)
    await tab.route('https://shop.test/**', (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta name="viewport" content="width=device-width"><style>${css}${HELD}</style><body></body>` }))
    await tab.goto('https://shop.test/'); await tab.addScriptTag({ content: code })
    await tab.locator(`#${kind}`).tap(); await tab.locator(SHEET).waitFor(); await tab.waitForTimeout(450)
    await tab.evaluate(() => { (window as unknown as { seen: unknown[] }).seen.length = 0 })
  }
  /** Down by so much, a step in each frame or so; then it is let go. What was seen up to then, and after. */
  const pull = async (far: number, steps: number) => {
    const box = (await tab.locator(SHEET).boundingBox())!, x = 195, y = box.y + 16, touch = (type: string, at?: number) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchMove', touchPoints: at === undefined ? [] : [{ x, y: at }] })
    await touch('touchStart', y); for (let n = 1; n <= steps; n++) { await touch('touchMove', y + (far * n) / steps); await tab.waitForTimeout(12) } await touch('touchEnd'); await tab.waitForTimeout(900)
    const seen = await tab.evaluate(() => (window as unknown as { seen: ('up' | number | null)[] }).seen), up = seen.indexOf('up'), had = seen.slice(0, up).filter((one) => typeof one === 'number'), then = seen.slice(up + 1), gone = then.indexOf(null)
    return { rest: box.y, let: had.at(-1)!, after: (gone < 0 ? then : then.slice(0, gone)) as number[], gone: gone >= 0, stays: gone < 0 || then.slice(gone).some((one) => one !== null) }
  }
  const never = (up: boolean, of: number[]) => of.every((one, n) => !n || (up ? one >= of[n - 1]! - .6 : one <= of[n - 1]! + .6))

  it.each(KINDS)('goes on down and out: %s', async (kind) => {
    await open(kind); const had = await pull(150, 9)
    expect(had.let).toBeGreaterThan(had.rest + 100); expect(had.gone).toBe(true); expect(had.stays).toBe(false)
    expect(never(true, [had.let, ...had.after]), `${had.let} | ${had.after.map(Math.round).join(' ')}`).toBe(true)
    expect(Math.max(...had.after)).toBeGreaterThan(had.let + 60)
    expect(await tab.locator(SHEET).count()).toBe(0)
    // The next time it stands in its place again.
    await tab.locator(`#${kind}`).tap(); await tab.waitForTimeout(500); expect((await tab.locator(SHEET).boundingBox())!.y).toBeCloseTo(had.rest, 0); await context.close()
  }, 30_000)
  it.each(KINDS)('springs back when it is let go too early: %s', async (kind) => {
    await open(kind); const had = await pull(60, 30)
    expect(had.gone).toBe(false); expect(never(false, [had.let + 4, ...had.after]), had.after.map(Math.round).join(' ')).toBe(true); expect(had.after.at(-1)).toBeCloseTo(had.rest, 0); await context.close()
  }, 30_000)
  it.each(KINDS)('is shut without moving when less motion is set: %s', async (kind) => {
    await open(kind, 'reduce'); const had = await pull(150, 9)
    expect(had.gone).toBe(true); expect(had.stays).toBe(false); expect(Math.max(...had.after, had.let) - Math.min(...had.after, had.let)).toBeLessThan(.6); await context.close()
  }, 30_000)
  it.each(['chooser', 'dialog'])('comes back up when it may not be shut: %s', async (kind) => {
    await open(kind); await tab.evaluate(() => { (window as unknown as { refuses: boolean }).refuses = true }); await pull(150, 9)
    expect((await tab.locator(SHEET).boundingBox())!.y).toBeLessThan(844 - 200); expect(await tab.locator(SHEET).evaluate((box) => getComputedStyle(box).opacity)).toBe('1'); await context.close()
  }, 30_000)
})

it('begins as fast as the finger was', () => {
  const slope = (curve: string) => { const [x, y] = curve.match(/[\d.]+/g)!.map(Number); return y! / x! }
  // 300 pixels in 200 ms are 1.5 a millisecond: a finger of that speed goes on evenly, one at rest starts from nothing, a faster one never runs over its end.
  expect(slope(curveFrom(1.5, 300, 200))).toBeCloseTo(1); expect(slope(curveFrom(.75, 300, 200))).toBeCloseTo(.5); expect(slope(curveFrom(0, 300, 200))).toBe(0); expect(Number(curveFrom(50, 300, 200).match(/[\d.]+/g)![1])).toBe(1); expect(slope(curveFrom(-1, 300, 200))).toBe(0)
})
