// origin: siso build. The web shop as a visitor of a made business gets it: built twice, once for the browser and once for the server, and opened from the server.
// npx vitest run --project blocks --maxWorkers=1 bos/test/workspace-shop-served.test.ts
import { execFile, spawn } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { newOs } from '../bin/new-os.mjs'

const KIT = fileURLToPath(new URL('../..', import.meta.url)), DIR = mkdtempSync(join(tmpdir(), 'shop-served-')), root = join(DIR, 'shop'), run = promisify(execFile)
let business: ReturnType<typeof spawn> | undefined, at = ''

beforeAll(async () => {
  newOs(root, { name: 'Pear and Pine', shop: true, frame: 'side', lang: 'en', currency: 'USD', pictures: 'https://pictures.example/shop', noLibrary: true })
  symlinkSync(join(KIT, 'node_modules'), join(root, 'node_modules'), 'dir')
  const build = (...more: string[]) => run(process.execPath, [join(KIT, 'node_modules/vite/bin/vite.js'), 'build', ...more, '--minify', 'false', '--logLevel', 'error'], { cwd: root, env: { ...process.env, NODE_ENV: 'production', RAYON_NUM_THREADS: '1' } })
  await build(); await build('--ssr')
  business = spawn(process.execPath, ['dist-server/start.js'], { cwd: root, env: { PATH: process.env.PATH, PORT: '0', HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'inherit'] })
  // Listened to, not read until found: leaving the loop shuts what it writes to, and the next line it says would end it.
  let said = ''; at = await new Promise<string>((found, gone) => { business!.on('exit', () => gone(new Error(`it stopped: ${said}`))); business!.stdout!.on('data', (part) => { said += String(part); const here = /http:\/\/[\d.:]+/.exec(said); if (here) found(here[0]) }) })
}, 180_000)
afterAll(() => { business?.kill('SIGTERM'); rmSync(DIR, { recursive: true, force: true }) })

/** Every address a page asks for by itself, but the photos of the goods, which lie somewhere else. */
const asked = (html: string) => [...new Set([...html.matchAll(/<(?:img|source|image)\b[^>]*>/g)].flatMap(([tag]) => [...tag.matchAll(/\b(?:src|href|srcset)="([^"]+)"/gi)].flatMap(([, one]) => one!.split(/,\s+/).map((part) => part.trim().split(/\s+/)[0]!))))]
  .filter((one) => !/^(?:data:|https:\/\/pictures\.example\/|#)/.test(one))

describe('the web shop a visitor opens', () => {
  it('has every picture of the house: rooms, stages, icons and what is promised', async () => {
    const page = await fetch(`${at}/s/`), html = await page.text(), pictures = asked(html)
    expect(page.status).toBe(200)
    for (const name of ['living-day-', 'stage-', 'why-', 'truck-', 'cart-', 'band-silk-', 'footer-silk-']) expect(pictures.some((one) => one.includes(name)), name).toBe(true)
    // An address on the server's own disk is one no visitor has.
    expect(pictures.filter((one) => !one.startsWith('/'))).toEqual([])
    const answers = await Promise.all(pictures.map(async (one) => { const got = await fetch(at + one.replaceAll('&amp;', '&')); await got.arrayBuffer(); return `${got.status} ${got.headers.get('content-type')} ${one}` }))
    expect(answers.filter((one) => !/^200 image\//.test(one))).toEqual([])
    expect(pictures.length).toBeGreaterThan(30)
  })
  it('wears its own stylesheet', async () => {
    const html = await (await fetch(`${at}/s/`)).text(), sheet = /<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/.exec(html)![1]!, css = await (await fetch(new URL(sheet, `${at}/s/`))).text()
    expect(css).toContain('.rm-scene'); expect(css.length).toBeGreaterThan(50_000)
  })
  it.skipIf(!chromePath())('has a room that fills the whole window, is changed there, and goes back where it stood', async () => {
    const browser = await launch()
    try {
      const open = async (width: number, height: number) => {
        const page = await (await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' })).newPage(); page.setDefaultTimeout(8000)
        await page.route('https://pictures.example/**', (route) => route.abort()); await page.goto(`${at}/s/`, { waitUntil: 'domcontentloaded' }); return page
      }
      const page = await open(1440, 900), wrong: string[] = []; page.on('pageerror', (one) => wrong.push(one.message))
      const grow = page.locator('[data-room-grow]').first(), room = page.locator('.rm-lit[data-whole]'), stands = () => page.evaluate(() => {
        const box = document.querySelector('.rm-lit[data-whole]')?.getBoundingClientRect(), under = (x: number, y: number) => !!document.elementFromPoint(x, y)?.closest('.rm-lit[data-whole]')
        return { box: box && [box.x, box.y, box.width, box.height], covers: under(720, 4) && under(4, 450) && under(1436, 896), header: !!document.querySelector('header')?.closest('[inert]'), at: document.activeElement?.matches('[data-room-grow], [data-room-shrink]'), wide: document.documentElement.scrollWidth - innerWidth }
      })
      await grow.click(); expect(await stands()).toEqual({ box: [0, 0, 1440, 900], covers: true, header: true, at: true, wide: 0 })
      // What is pressed there changes the room, and the room stays as large.
      const set = room.locator('[data-rail] a:not([aria-current])').first(), name = await set.textContent(); await set.click(); await room.locator('[data-rail] a[aria-current="true"]', { hasText: name! }).waitFor()
      expect((await stands()).box).toEqual([0, 0, 1440, 900])
      await page.keyboard.press('Escape'); await room.waitFor({ state: 'detached' }); expect(await stands()).toMatchObject({ box: undefined, header: false, at: true }); expect(await page.locator('[inert]').count()).toBe(0); expect(wrong).toEqual([])
      // Where something hangs from the ceiling, all that stands there is below the row of buttons and above the foot, in a high window and in a low one.
      for (const [width, height] of [[1440, 900], [1920, 950], [1366, 640]] as const) {
        await page.setViewportSize({ width, height }); await page.locator('.rm-lit:has([data-hangs][data-on]) [data-room-grow]').click(); await room.waitFor()
        const out = await page.evaluate(() => { const edge = (at: string) => document.querySelector(`.rm-lit[data-whole] ${at}`)!.getBoundingClientRect(), least = edge('.rm-head').bottom, most = edge('.rm-tray').top; return [...document.querySelectorAll('.rm-lit[data-whole] .rm-spot[data-on] .rm-shape')].map((one) => one.getBoundingClientRect()).filter((one) => one.top < least || one.bottom > most + 1).length })
        expect(out, `${width} × ${height}`).toBe(0); await page.keyboard.press('Escape'); await room.waitFor({ state: 'detached' })
      }
      // On a phone the room is as wide as the window already.
      const phone = await open(390, 844); await phone.locator('[data-share]:not([hidden])').first().waitFor({ state: 'attached' }); expect(await phone.locator('[data-room-grow]').first().isVisible()).toBe(false)
    } finally { await browser.close() }
  }, 60_000)
})
