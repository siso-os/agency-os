// origin: siso build. The web shop as a visitor of a made business gets it: built twice, once for the browser and once for the server, and opened from the server.
// npx vitest run --project blocks --maxWorkers=1 bos/test/workspace-shop-served.test.ts
import { execFile, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { newOs } from '../bin/new-os.mjs'
import { placePieces, type PictureData } from '../workspace/src/shop/picture.ts'

const KIT = fileURLToPath(new URL('../..', import.meta.url)), DIR = mkdtempSync(join(tmpdir(), 'shop-served-')), root = join(DIR, 'shop'), run = promisify(execFile)
let business: ReturnType<typeof spawn> | undefined, at = ''

beforeAll(async () => {
  newOs(root, { name: 'Pear and Pine', shop: true, frame: 'side', lang: 'en', currency: 'USD', pictures: 'https://pictures.example/shop', noLibrary: true })
  symlinkSync(join(KIT, 'node_modules'), join(root, 'node_modules'), 'dir')
  // This house has only photos of what stands in its living room, as most shops do: those are cut out in the browser.
  const front = join(root, 'src/sample/shop/front.ts'), kept = readFileSync(front, 'utf8'), photos = kept.replace('livingAt(pictures)', 'LIVING').replace(', livingAt }', ' }'); expect(photos).not.toBe(kept); writeFileSync(front, photos)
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
  it.skipIf(!chromePath())('opens with its first room from edge to edge on a large window, its list in line with the page, and as it was on a smaller one', async () => {
    const browser = await launch()
    try {
      for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1000], [2560, 1300]] as const) {
        const page = await (await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' })).newPage(); page.setDefaultTimeout(8000)
        await page.route('https://pictures.example/**', (route) => route.abort()); await page.goto(`${at}/s/`, { waitUntil: 'domcontentloaded' })
        const stands = () => page.evaluate(() => {
          const box = (at: string) => document.querySelector(at)!.getBoundingClientRect(), room = box('.rm-lit'), wrap = document.querySelector('[data-section="tiles"]')!, end = wrap.getBoundingClientRect().right - parseFloat(getComputedStyle(wrap).paddingRight), list = box('.rm-lit .rm-head')
          const things = [...document.querySelectorAll('.rm-lit')].slice(0, 1).flatMap((one) => [...one.querySelectorAll('.rm-spot .rm-thing')]).map((one) => one.getBoundingClientRect())
          return { edges: [room.left, innerWidth - room.right], sideways: document.documentElement.scrollWidth - innerWidth, line: Math.abs(list.right - end) < 1.5, next: room.bottom < innerHeight, out: things.filter((one) => one.left < 0 || one.right > list.left || one.bottom > room.bottom).length, menu: document.querySelector('[data-home-menu]')!.getBoundingClientRect().width }
        })
        const wanted = { edges: [0, 0], sideways: 0, line: true, next: true, out: 0, menu: 0 }; expect(await stands(), `${width} × ${height}`).toEqual(wanted)
        if (width !== 1440) { await page.close(); continue }
        // Another thing put there, and the whole window and back: it stays from edge to edge.
        const first = page.locator('.rm-lit').first(), set = first.locator('[data-rail] a:not([aria-current])').first(), name = await set.textContent(); await set.click(); await first.locator('[data-rail] a[aria-current="true"]', { hasText: name! }).waitFor(); expect(await stands()).toEqual(wanted)
        await first.locator('[data-room-grow]').click(); await page.locator('.rm-lit[data-whole]').waitFor(); await page.keyboard.press('Escape'); await page.locator('.rm-lit[data-whole]').waitFor({ state: 'detached' }); expect(await stands()).toEqual(wanted)
        // The second room stands in the page, and so does the first one where there is no space for the list on top of it.
        expect(await page.locator('.rm-lit').nth(1).evaluate((one) => one.hasAttribute('data-wide') || one.getBoundingClientRect().left < 24)).toBe(false)
        await page.setViewportSize({ width: 1200, height: 800 }); expect((await stands()).menu).toBeGreaterThan(200); expect((await stands()).edges[0]).toBeGreaterThan(200); await page.close()
      }
    } finally { await browser.close() }
  }, 60_000)
  it.skipIf(!chromePath())('asks again for a picture that got lost on the way, and never shows a torn one', async () => {
    const browser = await launch()
    try {
      const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })).newPage(), times = new Map<string, number>(); page.setDefaultTimeout(8000)
      // The first time nothing arrives. After that all do but the espresso machine.
      await page.route('https://pictures.example/**', (route) => { const url = route.request().url(), n = (times.get(url) ?? 0) + 1; times.set(url, n); return n < 2 || url.includes('lever-espresso') ? route.abort() : route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"/>' }) })
      await page.goto(`${at}/s/`, { waitUntil: 'domcontentloaded' })
      const first = page.locator('.rm-lit').first(), one = (name: string) => first.locator(`.rm-spot img[src*="${name}"]`).first(), stands = (name: string) => one(name).evaluate((img) => ({ there: (img as HTMLImageElement).naturalWidth > 0, seen: getComputedStyle(img).visibility }))
      await expect.poll(() => stands('tall-kettle'), { timeout: 8000 }).toEqual({ there: true, seen: 'visible' })
      await expect.poll(() => one('lever-espresso').getAttribute('data-lost'), { timeout: 9000 }).toBe('3'); expect(await stands('lever-espresso')).toEqual({ there: false, seen: 'hidden' })
      // The room goes from edge to edge here too, and nothing slides sideways.
      expect(await page.evaluate(() => { const { left, right } = document.querySelector('.rm-lit')!.getBoundingClientRect(); return [left, innerWidth - right, document.documentElement.scrollWidth - innerWidth] })).toEqual([0, 0, 0])
      expect(Math.max(...times.values())).toBeLessThan(9)
    } finally { await browser.close() }
  }, 60_000)
  it.skipIf(!chromePath())('opens the page of a thing in the room it belongs in, and the thing grows there from where it was pressed', async () => {
    const browser = await launch()
    try {
      for (const [width, height] of [[390, 844], [1440, 900]] as const) {
        const page = await (await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' })).newPage(), wrong: string[] = []; page.setDefaultTimeout(8000); page.on('pageerror', (one) => wrong.push(one.message))
        await page.route('https://pictures.example/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"/>' })); await page.goto(`${at}/s/`, { waitUntil: 'load' })
        const first = page.locator('.rm-lit').first(); await first.locator('.rm-spot[data-on] .rm-thing').first().click(); const to = first.locator('.rm-line a[href*="/products/"]'); await to.waitFor()
        // Only what is pressed has the name both pages know.
        await to.evaluate((link) => link.addEventListener('click', (event) => event.preventDefault(), { once: true })); await to.click()
        expect(await page.evaluate(() => [...document.querySelectorAll('*')].filter((one) => getComputedStyle(one).getPropertyValue('view-transition-name') === 'thing').map((one) => one.closest('.rm-spot')?.hasAttribute('data-at')))).toEqual([true])
        await to.click(); await page.waitForURL('**/products/**'); const gallery = page.locator('[data-staged] ul[data-gallery]'); await gallery.waitFor()
        const stands = () => page.evaluate(() => { const box = (at: string) => document.querySelector(at)!.getBoundingClientRect(), thing = box('[data-gallery] > li:first-child .st-thing'), ground = box('.st-ground'), strip = box('ul[data-gallery]')
          return { ground: [ground.left, innerWidth - ground.right], inside: thing.left >= strip.left - 1 && thing.right <= strip.right + 1 && thing.top >= ground.top && thing.bottom <= ground.bottom, sideways: document.documentElement.scrollWidth - innerWidth, named: [...document.querySelectorAll('*')].filter((one) => getComputedStyle(one).getPropertyValue('view-transition-name') === 'thing').length } })
        expect(await stands()).toEqual({ ground: [0, 0], inside: true, sideways: 0, named: 1 }); expect(wrong).toEqual([]); await page.close()
      }
    } finally { await browser.close() }
  }, 60_000)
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
  // Every photo of the goods here is one dark post on white: what is cut out of it must fill the place of the thing, not stand in it as a thin line.
  it.skipIf(!chromePath())('turns the lights on: a lamp shines at its head alone, things are shaded once, and the saved picture shows the same', async () => {
    const browser = await launch()
    try {
      const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true })).newPage(); page.setDefaultTimeout(8000)
      await page.route('https://pictures.example/**', (route) => route.fulfill({ contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320"><path fill="white" d="M0 0h320v320H0z"/><path fill="hsl(220 40% 30%)" d="M130 12h60v295h-60z"/></svg>' }))
      await page.goto(`${at}/s/?room=living`, { waitUntil: 'domcontentloaded' })
      const living = page.locator('.rm-lit:has([data-glows][data-on])').first(), lamp = living.locator('.rm-spot[data-glows][data-on]:not([data-hangs])'); await lamp.scrollIntoViewIfNeeded()
      await lamp.locator('img[data-cut="yes"]').waitFor()
      const data = JSON.parse((await living.locator('[data-save]').getAttribute('data-save'))!) as PictureData, spot = await lamp.getAttribute('data-spot'), box = placePieces(data.items, data.across).find((one) => one.id === spot)!
      const saved = async () => {
        const [file] = await Promise.all([page.waitForEvent('download'), living.locator('[data-save]').click()]), parts: Buffer[] = []; for await (const part of await file.createReadStream()) parts.push(part as Buffer)
        return page.evaluate(async ({ png, spots }) => {
          const sheet = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (one) => one.charCodeAt(0))])), pen = new OffscreenCanvas(sheet.width, sheet.height).getContext('2d')!; pen.drawImage(sheet, 0, 0)
          return spots.map(([x, y]) => { const [r, g, b] = pen.getImageData(Math.round(x!), Math.round(y!) + 104, 1, 1).data; return Math.round((r! + g! + b!) / 3) })
        }, { png: Buffer.concat(parts).toString('base64'), spots: [[box.footX, box.y + box.w / 2], [box.footX - box.w * 0.35, box.y + box.h * 0.8], [box.footX + box.w * 0.35, box.y + box.h * 0.8]] })
      }
      const [head, left, right] = await saved(); expect([head, left, right].map((one) => Math.abs(one! - 77) < 8)).toEqual([true, true, true])
      await living.locator('.rm-lamp').click()
      const light = await lamp.locator('.rm-thing').evaluate((thing) => { const own = getComputedStyle(thing, '::after'), { width, height } = thing.getBoundingClientRect(); return { on: own.opacity, blurred: /drop-shadow/.test(getComputedStyle(thing.querySelector('img')!).filter), middle: Math.round((parseFloat(own.top) + parseFloat(own.marginTop)) / width * 100), reach: parseFloat(own.width) / 2 / height } })
      expect(light).toMatchObject({ on: '1', blurred: false, middle: 50 }); expect(light.reach).toBeLessThan(0.5)
      const [lit, one, two] = await saved(); expect(lit).toBeGreaterThan(200); expect(one).toBeLessThan(left! - 8); expect(two).toBeLessThan(right! - 8)
      // What was pictured alone on the worktop has its shade in its own shape, and no second one over it.
      const kitchen = page.locator('.rm-lit:has([data-worktop])').first(); await kitchen.locator('.rm-lamp').click()
      expect(await kitchen.locator('.rm-spot[data-on] .rm-alone').first().evaluate((shape) => { const own = getComputedStyle(shape, '::after'); return [getComputedStyle(shape.querySelector('img')!).filter, own.mixBlendMode, Number(own.opacity) > 0.8] })).toEqual(['none', 'multiply', true])
    } finally { await browser.close() }
  }, 60_000)
})
