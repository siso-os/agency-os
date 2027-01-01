// origin: siso build. The counter of the shop: what it says to real questions in both languages, who stands behind it, and the card over the page in a real browser.
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import { shop as sample } from '../workspace/src/sample/shop/open.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { answer, tries } from '../workspace/src/shop/ask/answer.ts'
import { doorsNow, keeperIn, poseOf, shelved } from '../workspace/src/shop/ask/counter.ts'
import { daysIn, read, wanted } from '../workspace/src/shop/ask/read.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { inShop } from '../workspace/src/shop/lib/now.ts'
import { paper, sheetFor } from '../workspace/src/shop/page.tsx'
import type { Shopfront } from '../workspace/src/shop/settings.ts'

const ZONE = 'Asia/Ho_Chi_Minh', AT = 'https://pictures.example/shop', NOW = Date.UTC(2026, 9, 14, 3) // A Wednesday, ten in the morning.
let held: Held, box: Box
beforeAll(async () => { held = await sample({ now: NOW, pictures: AT, house: { lang: 'en' } }) as Held; box = new Box(memorySource(), held) }, 60_000)
function here<T>(run: () => T, { lang = 'en', shop = {}, now = NOW }: { lang?: Lang; shop?: Partial<Shopfront>; now?: number } = {}): T {
  const site = box.one('site', 'shop')!, set = { ...site.shop!, ...shop } as Shopfront
  return inShop({ base: '/s', lang, langs: set.langs, area: 0, path: '', house: box.one('house', 'house')!, site, set, goods: goodsIn(box, set), seen: [], cart: [], later: [], now, zone: ZONE, once: 'test', pic: (ref: string) => ref || undefined } as never, run)
}
const asked = (q: string, lang: Lang = 'en', shop?: Partial<Shopfront>) => here(() => answer(lang, q), { lang, ...(shop ? { shop } : {}) })
const lines = (q: string, lang: Lang = 'en') => asked(q, lang).told.flatMap((one) => one.lines.map((each) => each.text)), things = (q: string, lang: Lang = 'en') => asked(q, lang).told.flatMap((one) => one.things?.map((each) => each.name) ?? [])
const page = (path: string[], q = '', lang: Lang = 'en', shop?: Partial<Shopfront>) => here(() => paper(lang, sheetFor(lang, path, new URLSearchParams(q), 'https://shop.example') as never, { at: 'https://shop.example', css: [], js: '' }), { lang, ...(shop ? { shop } : {}) })

describe('what it understands', () => {
  it('finds things by what they are, their colour and what they may cost', () => {
    expect(things('kettles')).toEqual(['Tall kettle']); expect(things('ấm đun nước', 'vi')).toEqual(['Tall kettle']); expect(things('do you have a red mixer')).toEqual(['Stand mixer with a steel bowl'])
    const gifts = here(() => answer('en', 'a present under 50')).told[0]!.things!; expect(gifts.length).toBeGreaterThan(3); expect(gifts.every((one) => one.price !== null && one.price <= 5000)).toBe(true); expect(new Set(gifts.map((one) => one.group)).size).toBe(gifts.length)
    expect(things('do you have the cream sofa in stock').slice(0, 4).every((one) => one.includes('sofa'))).toBe(true)
  })
  it('says when the doors of each shop are open on the day somebody asks about', () => {
    expect(lines('are you open on sunday')).toEqual(['Sunday: closed', 'Sunday: 9:00–18:00']); expect(lines('chủ nhật có mở cửa không', 'vi')).toEqual(['Chủ Nhật: nghỉ', 'Chủ Nhật: 9:00–18:00'])
    expect(lines('what time do you close today')[0]).toBe('Wednesday: 9:00–18:00'); expect(lines('when are you open')[0]).toMatch(/^Mon/); expect(daysIn('at the weekend')).toEqual([6, 0]); expect(daysIn('ngày mai')).toEqual(['tomorrow'])
  })
  it('takes a word that asks for something not for the name of a thing', () => {
    const shelf = [{ id: 'shelf', name: 'Open wall shelf', codes: [] }]; expect(read('are you open on sunday', shelf, 'en')).toMatchObject({ topics: ['open'], things: [] }); expect(read('the open wall shelf', shelf, 'en').things).toEqual(['shelf'])
  })
  it('reads a short word by its accents where the question has them', () => {
    expect(read('đổi trả thế nào', [], 'vi').topics).toEqual(['back']); expect(read('quẹt thẻ được không', [], 'vi').topics).toEqual(['pay']); expect(read('bảo hành bao lâu', [], 'vi').topics).toEqual(['promise'])
  })
  it('greets back, and keeps of a question what they look for', () => { expect(asked('hello').hello).toBe(true); expect(asked('xin chào', 'vi').hello).toBe(true); expect(asked('hello, do you have kettles').hello).toBeUndefined(); expect(wanted('do you have the cream sofa in stock', 'en')).toBe('cream sofa') })
  it('says what stands around a thing in its room, with the way there', () => { const told = asked('what goes with the lever espresso machine').told[0]!; expect(told.topic).toBe('goes'); expect(told.things!.length).toBeGreaterThan(1); expect(told.more!.href).toMatch(/lever-espresso-steel#h-in-room$/) })
  it('claims nothing it does not know', () => { expect(asked('do you teach the violin')).toMatchObject({ told: [], knows: false }); expect(asked('gift wrapping').knows).toBe(false) })
  it('offers each question with the beginning of its answer', () => { const all = here(() => tries('en')); expect(all.map((one) => one.topic)).toEqual(['bring', 'back', 'open', 'where', 'pay']); expect(all.every((one) => one.peek)).toBe(true); expect(all[2]!.peek).toBe('Open now, until 18:00') })
})

describe('who stands there', () => {
  it('has a picture for each moment, and one for all where there is only one', () => {
    const pose = (q: string, sent: 'yes' | 'reach' | null = null) => poseOf(asked(q), sent); expect([pose(''), pose('hello'), pose('kettles'), pose('do you teach the violin'), pose('how heavy is the coffee table'), pose('kettles', 'yes')]).toEqual(['hello', 'hello', 'here', 'think', 'think', 'note'])
    expect(here(() => keeperIn('think'))).toContain('keeper-think'); expect(here(() => keeperIn('think'), { shop: { keeper: { hello: 'one.webp' } } })).toBe('one.webp'); expect(here(() => keeperIn('hello'), { shop: { keeper: undefined } })).toBeUndefined()
  })
  it('puts only small things of the shop on the shelf, each once, the highest outermost', () => {
    const { left, right } = here(shelved), all = [...left, ...right], high = all.map((one) => one.wide / one.shape); expect(all.length).toBeGreaterThan(3); expect(new Set(all.map((one) => one.id)).size).toBe(all.length); expect(Math.max(...high)).toBeLessThanOrEqual(46); expect(high[0]).toBe(Math.max(...high))
    expect(here(shelved, { shop: { scenes: [] } })).toEqual({ left: [], right: [] })
  })
  it('hangs out the sign of a shop that is open', () => { expect(here(() => doorsNow('en'))).toEqual({ open: true, said: 'Open now, until 18:00' }); expect(here(() => doorsNow('en'), { now: NOW + 12 * 3_600_000 })!.open).toBe(false) })
})

describe('on the pages of the shop', () => {
  it('is on every page once questions are on, and nowhere without', () => {
    const home = page([]); expect(home.match(/data-counter-sheet/g)).toHaveLength(1); expect(home).toMatch(/href="\/s\/ask"[^>]*data-counter-open/); expect(page(['products', 'tall-kettle', 'tall-kettle-evergreen'])).toMatch(/href="\/s\/ask\?of=[^"]+"[^>]*data-counter-open/)
    const without = page([], '', 'en', { ask: undefined }); expect(without).not.toContain('data-counter'); expect(without).not.toContain('/s/ask'); expect(page(['ask'])).not.toContain('data-counter-sheet')
  }, 60_000)
  it('answers with the thing, its price and the way to it', () => { const html = page(['ask'], 'q=kettles'), said = html.slice(html.indexOf('role="status"')); expect(said).toContain('Tall kettle'); expect(said).toMatch(/href="\/s\/products\/tall-kettle\//); expect(said).toContain('$89'); expect(html).toContain('keeper-here-800') }, 60_000)
  it('stands there without a picture of anybody, in both languages', () => { const html = page(['ask'], '', 'vi', { keeper: undefined }); expect(html).toContain('data-nobody'); expect(html).toContain('Xin chào! Bạn đang tìm gì?'); expect(html).not.toContain('ct-keeper"') }, 60_000)
})

describe.skipIf(!chromePath())('the card over the page', () => {
  it('opens at once, answers there, keeps what was typed after a wrong number, and hands over to a person', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'os-counter-')), os = await serve({ keep: sqliteKeep(folder), first: () => held }), server = createServer((request, response) => {
      const parts: Buffer[] = []; request.on('data', (one: Buffer) => parts.push(one)); request.on('end', () => { void os.fetch(new Request(`http://${request.headers.host}${request.url}`, { method: request.method!, headers: Object.entries(request.headers).flatMap(([name, value]) => (typeof value === 'string' ? [[name, value] as [string, string]] : [])), ...(request.method === 'POST' ? { body: Buffer.concat(parts) } : {}) }), '10.0.0.1').then(async (got) => { response.writeHead(got.status, Object.fromEntries(got.headers)); response.end(Buffer.from(await got.arrayBuffer())) }) })
    })
    await new Promise<void>((done) => { server.listen(0, '127.0.0.1', done) }); const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, browser = await launch()
    try {
      // Calm: a slow machine makes Chrome give up its own slide from page to page, and it tells of that as a fault.
      const view = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }), faults: string[] = []; view.on('pageerror', (one) => faults.push(one.message)); view.setDefaultTimeout(15_000)
      await view.route('https://pictures.example/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>' }))
      await view.goto(`${at}/s/`, { waitUntil: 'load' }); await view.click('[data-float] a[data-counter-open]'); const sheet = view.locator('dialog[data-counter-sheet][open]'); await sheet.waitFor(); expect(await sheet.innerText()).toContain('Hello! What can I find for you?')
      expect(await view.evaluate(() => document.activeElement?.tagName)).toBe('DIALOG') // A phone keeps its keys away until somebody wants to write.
      const say = async (q: string) => { await view.fill('[data-counter-ask] input[name="q"]', q); await view.press('[data-counter-ask] input[name="q"]', 'Enter'); await sheet.locator('.ct-asked', { hasText: q }).waitFor() }
      await say('kettles'); expect(await sheet.innerText()).toContain('Tall kettle'); expect(view.url()).toBe(`${at}/s/`)
      // Somebody who writes while an answer is on its way keeps the field and what stands in it.
      await view.route(/\/s\/ask/, async (route) => { await new Promise((done) => setTimeout(done, 400)); await route.continue() })
      await sheet.locator('a[data-ask]').first().click(); await view.fill('[data-counter-ask] input[name="q"]', 'a lamp for'); await sheet.locator('.ct-asked', { hasText: 'kettles' }).waitFor({ state: 'detached' })
      expect(await view.evaluate(() => [(document.activeElement as HTMLInputElement).name, (document.activeElement as HTMLInputElement).value])).toEqual(['q', 'a lamp for']); await view.unroute(/\/s\/ask/)
      await say('do you teach the violin'); await sheet.locator('input[name="name"]').fill('Ana'); await sheet.locator('input[name="reach"]').fill('nowhere'); await sheet.locator('form[method="post"] button').click(); await sheet.locator('[role="alert"]').waitFor()
      expect(await sheet.locator('input[name="name"]').inputValue()).toBe('Ana'); expect(await sheet.locator('input[name="reach"]').inputValue()).toBe('nowhere')
      const before = os.box.all('turn').length; await sheet.locator('input[name="reach"]').fill('ana@example.com'); await sheet.locator('form[method="post"] button').click(); await sheet.locator('[role="status"]', { hasText: 'Thank you.' }).waitFor(); expect(os.box.all('turn').length).toBe(before + 1); expect(os.box.all('turn').at(-1)!.words).toContain('do you teach the violin')
      await say('kettles'); await sheet.locator('a', { hasText: 'Tall kettle' }).click(); await view.waitForURL(/\/products\/tall-kettle/); expect(faults).toEqual([])
      // Without the script the same button leads to the page of its own.
      const plain = await (await browser.newContext({ javaScriptEnabled: false })).newPage(); await plain.route('https://pictures.example/**', (route) => route.abort()); await plain.goto(`${at}/s/`); await plain.click('[data-float] a[data-counter-open]'); expect(plain.url()).toBe(`${at}/s/ask`); await plain.fill('#ask-q', 'kettles'); await plain.press('#ask-q', 'Enter'); await plain.waitForURL(/q=kettles/); expect(await plain.content()).toContain('Tall kettle')
    } finally { await browser.close(); server.close(); await os.close(); rmSync(folder, { recursive: true, force: true }) }
  }, 90_000)
})
