// An app that runs already, in a real browser: one address bar for two apps, and all that somebody does without thinking of it. Which address is
// whose is said here too, without one. The page round it is `running/page.ts`, the app `running/app.mjs`.
import type { Browser, BrowserContext, Frame, Page } from 'playwright-core'
import { rolldown } from 'rolldown'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { among, block, made } from '../workspace/src/own/block.ts'
import { running as place } from '../workspace/src/own/running.ts'
import { hereOf, placeOf, thereOf, type Claims } from '../workspace/src/own/where.ts'
import { running } from '../workspace/src/server/running.ts'
import { boats } from './running/app.mjs'
import { KEY, doorOf, house, type House } from './running/house.ts'

describe('which address is whose', () => {
  const app: Claims = { id: 'shop', behind: '/*', runs: true }, debt: Claims = { id: 'debt', behind: '/m/debt/*' }, one: Claims = { id: 'first', behind: '/', runs: true }
  it('a screen that has moved over takes its address with it, and gives it back', () => {
    expect(hereOf('/m/debt/7?late=1#x', [app, debt])).toBe('#/debt/7?late=1#x'); expect(hereOf('/m/debt/7?late=1#x', [app])).toBe('#/shop/m/debt/7?late=1#x'); expect(hereOf('/m/debtors', [app, debt])).toBe('#/shop/m/debtors')
    expect(hereOf('/', [app, debt])).toBe('#/shop/'); expect(hereOf('/', [app, one])).toBe('#/first'); expect(hereOf('/m/debt#x', [app])).toBe('#/shop/m/debt?#x'); expect(hereOf('/m/debt', [debt])).toBe('#/debt'); expect(hereOf('/else', [debt])).toBeNull()
  })
  it('the longest wins, one page before all under it, and one built here before one that is not', () => {
    const cash: Claims = { id: 'cash', behind: ['/m/cash', '/cash'], runs: true }, deep: Claims = { id: 'deep', behind: '/m/cash/*', runs: true }, ours: Claims = { id: 'ours', behind: '/m/cash' }
    expect(placeOf('/m/cash', [app, deep, cash])?.one.id).toBe('cash'); expect(placeOf('/m/cash/2', [app, deep, cash])?.one.id).toBe('deep'); expect(placeOf('/cash/', [app, cash])?.one.id).toBe('cash'); expect(placeOf('/m/cash', [cash, ours])?.one.id).toBe('ours')
  })
  it('and the way back is the same one', () => {
    for (const at of ['/', '/shops', '/shops/', '/shops/?a=1', '/m/debt/7?late=1#x', '/m/debt#x', '/a%20b/%C4%91?q=%C4%91']) expect(thereOf(hereOf(at, [app])!, [app])).toBe(at)
    expect(thereOf('#/debt/7', [app, debt])).toBeNull(); expect(thereOf('#/home', [app])).toBeNull(); expect(thereOf('#/shop', [app])).toBe('/'); expect(thereOf('#/cash/2?a', [{ id: 'cash', behind: '/m/cash/*', runs: true }])).toBe('/m/cash/2?a')
    expect(hereOf('/m/debt/', [app, debt])).toBe('#/debt'); expect(thereOf('#/cash/', [{ id: 'cash', behind: '/m/cash', runs: true }])).toBe('/m/cash/')
  })
  it('is a place like any other, whole on a phone, and says so when the app itself is missing', () => {
    const files = (...all: [string, ReturnType<typeof block>][]) => Object.fromEntries(all.map(([id, make]) => [`../../own/${id}/block.tsx`, { default: make }])), shop = place(() => ({ id: 'shop', label: 'Shop', icon: null })), cash = place(() => ({ id: 'cash', label: 'Cash', icon: null, behind: '/m/cash', away: ['nav', '#top'] }))
    const [there, whole] = made(files(['shop', shop], ['cash', cash]), 'en'); expect(whole).toMatchObject({ id: 'shop', behind: '/*', runs: true, alone: true, bleed: true }); expect(whole!.whole!([])).toBe(true); expect(there).toMatchObject({ alone: false, away: ':is(nav,#top) { display: none !important; }' })
    expect(() => among([], made(files(['cash', cash]), 'en'))).toThrow("behind: '/*'"); expect(among([], made(files(['cash', cash], ['shop', shop]), 'en'))).toHaveLength(2)
  })
})

const SHELL = '<!doctype html><title>Team</title><style>body{margin:0}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}main{position:fixed;inset:0}</style><main></main><iframe referrerpolicy="same-origin"></iframe><script type="module" src="/assets/ours.js"></script>'
describe.skipIf(!chromePath())('in a real browser', () => {
  let app: ReturnType<typeof boats>, home: House, browser: Browser, context: BrowserContext, page: Page
  const inner = () => page.frames().find((one) => one.parentFrame()) as Frame, bar = () => page.evaluate(() => location.hash), name = () => inner().evaluate(() => document.title), press = (words: string) => inner().locator('nav a', { hasText: words }).click()
  const at = async (hash: string, title = '') => { await expect.poll(bar).toBe(hash); if (title) await expect.poll(name).toBe(title) }, go = (hash: string) => page.evaluate((to) => { location.hash = to }, hash)
  beforeAll(async () => {
    const bundle = await rolldown({ input: fileURLToPath(new URL('./running/page.ts', import.meta.url)), logLevel: 'silent' }), { output: [{ code }] } = await bundle.generate({ format: 'es' }); await bundle.close()
    app = boats({ key: KEY }); home = await house({ shop: doorOf(running({ at: await app.open(), key: KEY, open: ['/invoice'] })) }, { '/': SHELL, '/assets/ours.js': code })
    browser = await launch(); context = await browser.newContext({ viewport: { width: 1000, height: 700 } }); const [called, value] = home.cookie.split('=') as [string, string]; await context.addCookies([{ name: called, value, url: home.at }])
    page = await context.newPage(); page.setDefaultTimeout(8_000); await page.goto(`${home.at}/#/shop/boats/2?from=link`); await page.waitForFunction(() => document.body.dataset.came === 'stands')
  }, 60_000)
  afterAll(async () => { await browser?.close(); await home?.shut(); await app?.close() })

  it('a link to one of its screens opens that screen, and our tab is called what it is', async () => { await at('#/shop/boats/2?from=link', 'Boat 2'); expect(await inner().evaluate(() => location.pathname + location.search)).toBe('/boats/2?from=link'); await expect.poll(() => page.title()).toBe('Boat 2') })
  it('its steps are the steps of the address bar, there and back, with what it wrote down of each', async () => {
    await press('Boats'); await at('#/shop/boats', 'Boats'); await press('Hires'); await inner().locator('#next').click(); expect(await inner().evaluate(() => history.state.step)).toBe(2); await at('#/shop/hires')
    await page.goBack(); await expect.poll(() => inner().evaluate(() => history.state?.step ?? 0)).toBe(0); await at('#/shop/hires', 'Hires'); await page.goBack(); await at('#/shop/boats', 'Boats'); await page.goForward(); await at('#/shop/hires', 'Hires')
  })
  it('stays as it was while somebody is elsewhere, half a sentence and all', async () => {
    await inner().locator('#note').fill('half a sentence'); await go('#/home'); await expect.poll(() => page.locator('main').innerText()).toBe('#/home'); await go('#/shop'); await at('#/shop/hires', 'Hires'); expect(await inner().locator('#note').inputValue()).toBe('half a sentence')
    await go('#/home'); await page.goBack(); await at('#/shop/hires'); expect(await inner().locator('#note').inputValue()).toBe('half a sentence')
  })
  it('its pages without a router go the same way', async () => { await press('Log book'); await at('#/shop/old/log', 'Log book'); await inner().locator('main a', { hasText: 'More' }).click(); await at('#/shop/old/more'); await page.goBack(); await at('#/shop/old/log'); await page.goBack(); await at('#/shop/hires', 'Hires') })
  it('a link in it to a screen that has moved over leads to ours, and one that is only a place of ours stays the same page', async () => {
    const ran = await inner().evaluate(() => (window as { ran?: number }).ran); await press('Late'); await at('#/late'); expect(await page.locator('main').innerText()).toBe('#/late'); await page.goBack(); await at('#/shop/hires'); await go('#/shop/m/late/3?a=1'); await at('#/late/3?a=1')
    await go('#/takings'); await at('#/takings', 'Money'); expect(await inner().locator('nav').isVisible()).toBe(false); await go('#/shop/boats'); await at('#/shop/boats', 'Boats'); expect(await inner().locator('nav').isVisible()).toBe(true); expect(await inner().evaluate(() => (window as { ran?: number }).ran)).toBe(ran)
  })
  it('files, windows to print in, and news that comes by itself', async () => {
    await go('#/shop/boats/1'); await at('#/shop/boats/1', 'Boat 1'); await inner().locator('#pic').setInputFiles({ name: 'a.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(400_000, 7) }); await inner().locator('#up button').click(); await expect.poll(() => inner().locator('#said').innerText()).toBe('400000')
    const [file] = await Promise.all([page.waitForEvent('download'), inner().locator('#file').click()]); expect(file.suggestedFilename()).toBe('boats.csv')
    const [sheet] = await Promise.all([context.waitForEvent('page'), inner().locator('#print').click()]); await expect.poll(() => sheet.locator('h1').innerText()).toBe('Boat 1'); await sheet.close()
    expect(await inner().evaluate(() => ({ ...document.body.dataset }))).toMatchObject({ line: 'Ann: ahoy', worker: 'no', news: expect.any(String) })
  })
  it('opened by itself it stands in the frame, but for what anybody may open', async () => {
    const other = await context.newPage(); await other.goto(`${home.at}/boats/3?a=1#z`); await expect.poll(() => other.url()).toBe(`${home.at}/#/shop/boats/3?a=1#z`); await other.goto(`${home.at}/invoice/7`); expect([other.url(), await other.locator('h1').innerText()]).toEqual([`${home.at}/invoice/7`, 'Invoice 7']); await other.close()
  })
  it('the keys that are ours are ours in there, and the rest are its own', async () => {
    const keys = () => page.evaluate(() => document.body.dataset.keys); await inner().locator('nav a').first().focus(); await page.keyboard.press('Control+Shift+K'); await expect.poll(keys).toBe('shift K;'); await page.keyboard.press('Control+k'); await expect.poll(keys).toBe('shift K;shift k;')
    await inner().evaluate(() => addEventListener('keydown', (event) => { if (event.key === 'k') event.preventDefault() })); await page.keyboard.press('Control+k'); await page.keyboard.press('a'); expect(await keys()).toBe('shift K;shift k;')
  })
  it('lies behind our own page without moving it, and behind the helper beside it on a phone', async () => {
    const css = ['workspace.css', 'own/stay.css'].map((one) => readFileSync(new URL(`../workspace/src/${one}`, import.meta.url), 'utf8').replace(/^@import.*$/gm, '')).join('\n'), other = await context.newPage()
    await other.setContent(`<style>html, body { margin: 0; height: 100% } ${css}</style><div class="ws-page"><div class="ws-main"><p>Ours</p></div><div class="ws-stay"><iframe></iframe></div><aside class="ws-beside">Helper</aside></div>`)
    const at = (one: string) => other.locator(one).evaluate((it) => { const { top, left, height } = it.getBoundingClientRect(); return [top, left, height] }); await other.evaluate(() => document.querySelector('.ws-page')!.setAttribute('data-beside', 'helper'))
    expect(await at('.ws-main')).toEqual([0, 0, 700]); expect(await at('.ws-stay')).toEqual([0, 0, 700]); const [top, left] = await at('.ws-beside'); expect(top).toBe(0); expect(left).toBeGreaterThan(500)
    await other.setViewportSize({ width: 390, height: 700 }); expect(await at('.ws-beside')).toEqual([0, 0, 700]); await other.close()
  })
  it('its menu is learned for the search', async () => { await expect.poll(() => page.evaluate(() => (window as unknown as { learned: () => unknown[] }).learned()), { timeout: 5_000 }).toContainEqual(['/boats', 'Boats']) })
  it('signed out in the meantime, the whole window asks them in again', async () => {
    await inner().evaluate(() => { location.href = '/old/log' }); await at('#/shop/old/log', 'Log book'); await page.waitForFunction(() => performance.now() > 5_200); await context.clearCookies(); await inner().evaluate(() => { location.reload() })
    await expect.poll(() => page.evaluate(() => performance.getEntriesByType('navigation')[0]?.toJSON().type).catch(() => '')).toBe('reload'); await expect.poll(() => page.evaluate(() => document.body.dataset.came).catch(() => '')).toBe('door')
  })
})
