// Wave 7B Bucket A2 Node & E2E tests: pure per-colour photo/stock/uncertainty/assignment logic,
// storefront shop/goods model (including planted-fault guards for #2474 shared-stock uncertainty),
// live HTTP cart POST via serve(), and real Chromium 390px/1440px light/dark 0px-overflow checks.
// Uses generic product and colour names only.
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Kept, Row, Site, Supply, Table } from '../workspace/src/base/model.ts'
import { colourAvailabilityOf, colourPhotoOf, familyColourSummary, kindsOf } from '../workspace/src/goods/kinds.ts'
import { colourStates } from '../workspace/src/goods/left.ts'
import { thingsOf, type Thing } from '../workspace/src/goods/list.ts'
import { assignPhotoToColour, refOf } from '../workspace/src/goods-pics/pics.ts'
import { cellsOf } from '../workspace/src/sheets-in/bring.ts'
import { isColourFamily, swatchForColour } from '../workspace/src/shop/colours.ts'
import { canBuy, displayPhotosOf, goodsIn, stockDefaults } from '../workspace/src/shop/goods.ts'
import type { Shopfront } from '../workspace/src/shop/settings.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { addList } from '../workspace/src/supply/lists.ts'
import { take } from '../workspace/src/supply/pairs.ts'
import { readList, type List } from '../workspace/src/supply/read.ts'
import { supplierEntryOf, supplierStockIndex } from '../workspace/src/supply/theirs.ts'
import { chromePath, launch } from '../bin/look/run.mjs'
import { letIn } from './supply-fixture.ts'

const NOW = Date.UTC(2027, 0, 2, 8, 0, 0)
const base = { by: 'me', at: 0, views: [], icon: 'Package' }

const GOODS_TABLE: Table = {
  ...base,
  id: 'goods',
  name: 'Products',
  one: 'Product',
  order: 1,
  fields: [
    { id: 'name', name: 'Name', type: 'text' },
    { id: 'family', name: 'Family', type: 'text' },
    { id: 'colour', name: 'Colour', type: 'text' },
    { id: 'price', name: 'Price', type: 'money', currency: 'VND' },
    { id: 'code', name: 'Code', type: 'text' },
    { id: 'pic', name: 'Photo', type: 'picture' },
    { id: 'brand', name: 'Brand', type: 'text' },
    { id: 'words', name: 'About', type: 'long' },
    { id: 'web', name: 'Online', type: 'check' },
    { id: 'left', name: 'Stock', type: 'number' },
    { id: 'from', name: 'Supplier', type: 'link', to: 'sellers' },
  ],
  sell: {
    price: 'price',
    code: 'code',
    picture: 'pic',
    brand: 'brand',
    words: 'words',
    online: 'web',
    family: 'family',
    options: ['colour'],
  },
  stock: { field: 'left', from: 'from', moves: [] },
} as unknown as Table

const SELLERS_TABLE: Table = {
  ...base,
  id: 'sellers',
  name: 'Suppliers',
  one: 'Supplier',
  order: 2,
  fields: [{ id: 'name', name: 'Name', type: 'text' }],
} as unknown as Table

const makeRow = (id: string, values: Row['values'], extra: Partial<Row> = {}, table = 'goods', order = 1): Row => ({
  id,
  table,
  order,
  values: { web: true, ...values },
  by: 'me',
  at: 1,
  made: 1,
  ...extra,
})

const SHOP_FRONT: Shopfront = {
  tagline: { en: 'Everyday home objects', vi: 'Đồ dùng hằng ngày' },
  langs: ['en', 'vi'],
  areas: [{ id: 'north', name: { en: 'Central', vi: 'Trung tâm' }, phone: '000 0000 0001' }],
  places: [],
  hours: '09:00–18:00',
  chats: [{ id: 'chat', name: 'Chat', href: 'https://chat.example.test/shop' }],
  promises: [],
  ways: [{ id: 'home', name: { en: 'Standard delivery', vi: 'Giao tiêu chuẩn' }, price: 30000, days: [2, 3] }],
  pays: ['delivery'],
  card: 'framed',
}

const SHOP_SITE: Site = {
  id: 'shop',
  kind: 'shop',
  key: 'shop-colour-picker-key-000000000',
  on: true,
  by: 'me',
  at: 1,
  shop: SHOP_FRONT,
}

const HEAD = 'Code\tName\tColour\tTrade price\tStock'
const parseList = (lines: string[]) => readList([{ name: 'S', cells: cellsOf([HEAD, ...lines].join('\n')) }], { currency: 'VND' }) as List

function makeColourDeskLampBox(opts: { lang?: 'en' | 'vi'; withFiles?: boolean; unlinkRed?: boolean } = {}) {
  const lang = opts.lang ?? 'en'
  const house = bare({ name: 'Studio Goods', currency: 'VND', lang })
  const rows: Row[] = [
    makeRow('sup', { name: 'North Supply' }, {}, 'sellers', 1),
    makeRow('lamp-black', {
      name: lang === 'vi' ? 'Đèn bàn, Đen' : 'Desk Lamp, Black',
      family: lang === 'vi' ? 'Đèn bàn' : 'Desk Lamp',
      colour: lang === 'vi' ? 'Đen' : 'Black',
      code: 'DL-BK',
      price: 450000,
      left: 4,
      brand: 'Nordic Light',
      words: 'Adjustable metal desk lamp for quiet workspaces.',
      pic: ['https://pictures.example/lamp-black.jpg', 'https://pictures.example/lamp-black-side.jpg'],
    }, {}, 'goods', 1),
    makeRow('lamp-white', {
      name: lang === 'vi' ? 'Đèn bàn, Trắng' : 'Desk Lamp, White',
      family: lang === 'vi' ? 'Đèn bàn' : 'Desk Lamp',
      colour: lang === 'vi' ? 'Trắng' : 'White',
      code: 'DL-WH',
      price: 490000,
      left: 0,
      brand: 'Nordic Light',
      words: 'Adjustable metal desk lamp for quiet workspaces.',
      pic: ['https://pictures.example/lamp-white.jpg'],
    }, {}, 'goods', 2),
    makeRow('lamp-cream', {
      name: lang === 'vi' ? 'Đèn bàn, Kem' : 'Desk Lamp, Cream',
      family: lang === 'vi' ? 'Đèn bàn' : 'Desk Lamp',
      colour: lang === 'vi' ? 'Kem' : 'Cream',
      code: 'DL-CR',
      price: 470000,
      left: 3,
      brand: 'Nordic Light',
      words: 'Adjustable metal desk lamp for quiet workspaces.',
    }, {}, 'goods', 3),
    makeRow('lamp-navy', {
      name: lang === 'vi' ? 'Đèn bàn, Xanh đậm' : 'Desk Lamp, Navy',
      family: lang === 'vi' ? 'Đèn bàn' : 'Desk Lamp',
      colour: lang === 'vi' ? 'Xanh đậm' : 'Navy',
      code: 'DL-NV',
      price: 480000,
      left: 0,
      brand: 'Nordic Light',
      words: 'Adjustable metal desk lamp for quiet workspaces.',
      pic: ['https://pictures.example/lamp-navy.jpg'],
    }, {}, 'goods', 4),
    makeRow('lamp-red', {
      name: lang === 'vi' ? 'Đèn bàn, Đỏ' : 'Desk Lamp, Red',
      family: lang === 'vi' ? 'Đèn bàn' : 'Desk Lamp',
      colour: lang === 'vi' ? 'Đỏ' : 'Red',
      code: 'DL-RD',
      price: 460000,
      left: 0,
      brand: 'Nordic Light',
      words: 'Adjustable metal desk lamp for quiet workspaces.',
    }, opts.unlinkRed ? {} : { colourOf: 'lamp-navy' }, 'goods', 5),
  ]
  const files: Kept[] = opts.withFiles ? [
    {
      id: 'f-black',
      name: 'lamp-black.jpg',
      type: 'image/jpeg',
      size: 42000,
      wide: 1200,
      high: 1200,
      url: 'https://pictures.example/lamp-black.jpg',
      folder: null,
      by: 'me',
      at: NOW - 1000,
      shows: ['lamp-black'],
    },
    {
      id: 'f-white',
      name: 'lamp-white.jpg',
      type: 'image/jpeg',
      size: 38000,
      wide: 1200,
      high: 1200,
      url: 'https://pictures.example/lamp-white.jpg',
      folder: null,
      by: 'me',
      at: NOW - 500,
      shows: ['lamp-white'],
    },
  ] : []

  const held: Held = {
    ...house,
    house: [{ ...house.house![0]!, sellsTheirs: true }],
    table: [GOODS_TABLE, SELLERS_TABLE],
    row: rows,
    file: files,
    site: [SHOP_SITE],
  }
  const box = new Box(memorySource(), held)
  const supList: Supply = box.put('supply', letIn(addList(box, { name: 'North List', seller: 'sup', way: 'file' }, parseList([
    'SUP-WH\tDesk Lamp\tWhite\t250000\t6',
    'SUP-SHARED\tDesk Lamp\tNavy, Red\t250000\t9',
  ])), NOW - 60_000))
  expect(supList.lines).toHaveLength(2)
  take(box, [
    { seller: 'sup', code: 'SUP-WH', row: 'lamp-white', how: 'hand' },
    { seller: 'sup', code: 'SUP-SHARED', row: 'lamp-navy', how: 'hand' },
  ])
  return box
}

function enrichedThings(box: Box, now = NOW): Thing[] {
  const index = supplierStockIndex(box, now)
  return thingsOf(box).map((one) => {
    const theirs = supplierEntryOf(index.stocks.get(one.id), one.row, false, false)
    return theirs ? { ...one, theirs } : one
  })
}

describe('Bucket A2 pure logic: per-colour photos, stock/match counts, assignment & storefront model', () => {
  it('separates colour-owned photos from family lead fallbacks and counts family coverage accurately', () => {
    const box = makeColourDeskLampBox({ lang: 'en', withFiles: true })
    const all = enrichedThings(box)
    const family = kindsOf(all, all.find((one) => one.id === 'lamp-black')!)
    expect(family).toHaveLength(5)

    const black = family.find((one) => one.id === 'lamp-black')!
    const cream = family.find((one) => one.id === 'lamp-cream')!
    const red = family.find((one) => one.id === 'lamp-red')!

    expect(colourPhotoOf(black, family)).toEqual({
      primary: 'https://pictures.example/lamp-black.jpg',
      gallery: ['https://pictures.example/lamp-black.jpg', 'https://pictures.example/lamp-black-side.jpg'],
      owned: true,
      fallback: false,
    })

    // Cream & Red have no own photo -> cleanly fall back to family lead photo, explicitly marked fallback=true, owned=false.
    const creamPhoto = colourPhotoOf(cream, family)
    expect(creamPhoto).toEqual({
      primary: 'https://pictures.example/lamp-black.jpg',
      gallery: ['https://pictures.example/lamp-black.jpg'],
      owned: false,
      fallback: true,
    })
    // Planted-fault guard: a fallback photo must NEVER masquerade as a colour-owned photo.
    expect(creamPhoto.owned).toBe(false)
    expect(colourPhotoOf(red, family).owned).toBe(false)
    expect(colourPhotoOf(red, family).fallback).toBe(true)

    const bareFamily = family.map((one) => ({ ...one, pictures: [] }))
    expect(colourPhotoOf(bareFamily[0]!, bareFamily)).toEqual({ gallery: [], owned: false, fallback: false })
  })

  it('preserves #2474 shared-stock uncertainty (several) and computes exact per-colour & family match counts', () => {
    const box = makeColourDeskLampBox({ lang: 'en' })
    const all = enrichedThings(box)
    const byId = new Map(all.map((one) => [one.id, one]))

    expect(colourAvailabilityOf(byId.get('lamp-black')!)).toMatchObject({
      signal: 'own',
      available: true,
      ownLevel: 4,
      supplierMatched: false,
      supplierAsk: false,
    })

    expect(colourAvailabilityOf(byId.get('lamp-white')!)).toMatchObject({
      signal: 'supplier',
      available: true,
      ownLevel: 0,
      supplierQty: 6,
      supplierMatched: true,
      supplierAsk: false,
    })

    expect(colourAvailabilityOf(byId.get('lamp-cream')!)).toMatchObject({
      signal: 'own',
      available: true,
      ownLevel: 3,
      supplierMatched: false,
    })

    // Navy & Red share SUP-SHARED (9 total across colours, `#2474` `several`):
    // MUST propagate `ask` uncertainty and NEVER invent a per-colour count or mark as available!
    for (const id of ['lamp-navy', 'lamp-red']) {
      const avail = colourAvailabilityOf(byId.get(id)!)
      expect(avail.signal, id).toBe('ask')
      expect(avail.available, id).toBe(false)
      expect(avail.supplierAsk, id).toBe(true)
      expect(avail.supplierMatched, id).toBe(true)
      // Planted-fault guard: shared multi-colour stock (9) must NEVER leak as a per-colour supplierQty.
      expect(avail.supplierQty, id).toBeUndefined()
    }

    expect(familyColourSummary(all)).toEqual({
      total: 5,
      pictured: 3,
      fallback: 2,
      missingPhoto: 0,
      inStock: 3,
      ownStock: 2,
      supplierStock: 1,
      ask: 2,
      out: 0,
      uncounted: 0,
      matched: 3,
    })

    expect(colourStates(all, { here: 'in stock', out: 'out', ask: 'ask' }, 5)).toBe(
      'Black: in stock · White: in stock · Cream: in stock · Navy: ask · Red: ask',
    )
  })

  it('assigns a photo directly to a colour sibling atomically with file sync and single-step undo', () => {
    const box = makeColourDeskLampBox({ lang: 'en', withFiles: true })
    const file = box.one('file', 'f-black')!
    expect(box.one('row', 'lamp-cream')!.values.pic).toBeUndefined()
    expect(file.shows).toEqual(['lamp-black'])

    expect(assignPhotoToColour(box, 'lamp-cream', refOf(file), { makePrimary: true, file })).toBe(true)
    expect(box.one('row', 'lamp-cream')!.values.pic).toBe('https://pictures.example/lamp-black.jpg')
    expect(box.one('file', 'f-black')!.shows).toEqual(['lamp-black', 'lamp-cream'])

    // Assigning as gallery when already primary does not duplicate.
    expect(assignPhotoToColour(box, 'lamp-cream', refOf(file), { makePrimary: false, file })).toBe(false)

    // Single undo reverts both row picture field and Kept.shows.
    box.undo()
    expect(box.one('row', 'lamp-cream')!.values.pic).toBeUndefined()
    expect(box.one('file', 'f-black')!.shows).toEqual(['lamp-black'])
  })

  it('computes colour swatches, fallback markers, and preserves #2474 several uncertainty in shop/goods', () => {
    expect(swatchForColour('Black')?.hex).toBe('#1c1917')
    expect(swatchForColour('Đen')?.hex).toBe('#1c1917')
    expect(swatchForColour('Trắng')).toMatchObject({ hex: '#fafaf9', light: true })
    expect(swatchForColour('Kem')).toMatchObject({ hex: '#f3ead8', light: true })
    expect(swatchForColour('Xanh đậm')?.hex).toBe('#1e3a5f')
    expect(swatchForColour('Navy')?.hex).toBe('#1e3a5f')

    const box = makeColourDeskLampBox({ lang: 'en' })
    for (const opts of [{}, { availability: stockDefaults }] as const) {
      const goods = goodsIn(box, opts)
      const lamp = goods.products.find((p) => p.name === 'Desk Lamp')!
      expect(lamp).toBeTruthy()
      expect(isColourFamily(lamp)).toBe(true)
      expect(lamp.colours).toHaveLength(5)

      const black = lamp.variants.find((v) => v.id === 'lamp-black')!
      const white = lamp.variants.find((v) => v.id === 'lamp-white')!
      const cream = lamp.variants.find((v) => v.id === 'lamp-cream')!
      const navy = lamp.variants.find((v) => v.id === 'lamp-navy')!
      const red = lamp.variants.find((v) => v.id === 'lamp-red')!

      expect(canBuy(black)).toBe(true)
      expect(canBuy(white)).toBe(true)
      expect(canBuy(cream)).toBe(true)
      expect(cream.photoAt).toBe(-1)
      expect(cream.photoFallback).toBe(true)
      expect(displayPhotosOf(cream, lamp.photos.length)).toEqual([0])
      expect(displayPhotosOf(black, lamp.photos.length)).toEqual([0, 1])

      // Planted-fault guard: shared multi-colour supplier line (`several`) MUST stay unbuyable with askDays defined and NEVER invent a count!
      for (const uncertain of [navy, red]) {
        expect(canBuy(uncertain), uncertain.id).toBe(false)
        expect(uncertain.supply?.askDays, uncertain.id).toBeDefined()
        expect(uncertain.theirs, uncertain.id).toBeUndefined()
      }
    }
  })
})

describe('Bucket A2 end-to-end server cart & responsive layout (390px + 1440px)', () => {
  let os: Served | undefined
  let folder = ''

  afterEach(async () => {
    if (os) { await os.close(); os = undefined }
    if (folder) { rmSync(folder, { recursive: true, force: true }); folder = '' }
  })

  it('adds the selected colour variant to cart over HTTP and has 0px horizontal overflow at 390px and 1440px', async () => {
    folder = mkdtempSync(join(tmpdir(), 'os-colour-shop-'))
    const keep = sqliteKeep(folder)
    const box = makeColourDeskLampBox({ lang: 'en', unlinkRed: true })
    const initial: Held = {
      house: box.all('house'),
      table: box.all('table'),
      row: box.all('row'),
      site: box.all('site'),
      supply: box.all('supply'),
      pair: box.all('pair'),
      person: box.all('person'),
      role: box.all('role'),
    }
    os = await serve({ keep, first: () => initial })
    const AT = 'http://shop.test'
    const jar = new Map<string, string>()
    const ask = async (path: string, body?: Record<string, string>) => {
      const res = await os!.fetch(new Request(AT + path, {
        ...(body ? { method: 'POST', body: new URLSearchParams(body).toString() } : {}),
        headers: {
          origin: AT,
          cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
          ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
        },
      }), '10.0.0.1')
      for (const one of res.headers.getSetCookie()) {
        const [, name, value] = /^(\w+)=([^;]*)/.exec(one)!
        jar.set(name!, value!)
      }
      return { status: res.status, text: await res.text() }
    }

    const pageRes = await ask('/s/products/desk-lamp/lamp-black?v=lamp-cream')
    expect(pageRes.status).toBe(200)
    expect(pageRes.text).toContain('name="add" value="lamp-cream"')
    expect(pageRes.text).toContain('Showing family photo')

    const addRes = await ask('/s/cart', { add: 'lamp-cream', qty: '2' })
    expect([200, 303]).toContain(addRes.status)
    const cartPage = await ask('/s/cart')
    expect(cartPage.text).toContain('DL-CR')
    expect(cartPage.text).toContain('Cream')

    if (!chromePath()) return
    const httpServer = createServer(async (req, res) => {
      const url = `http://127.0.0.1:${(httpServer.address() as { port: number }).port}${req.url ?? '/'}`
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk as Buffer)
      const body = chunks.length ? Buffer.concat(chunks) : undefined
      const headers = new Headers()
      for (const [k, v] of Object.entries(req.headers)) if (v) headers.set(k, Array.isArray(v) ? v.join(', ') : v)
      const got = await os!.fetch(new Request(url, { method: req.method, headers, ...(body ? { body } : {}) }), '127.0.0.1')
      res.statusCode = got.status
      got.headers.forEach((v, k) => res.setHeader(k, v))
      res.end(Buffer.from(await got.arrayBuffer()))
    })
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve))
    const { port } = httpServer.address() as { port: number }
    const browser = await launch()
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
      const errors: string[] = []
      page.on('pageerror', (err) => errors.push(err.message))
      await page.goto(`http://127.0.0.1:${port}/s/products/desk-lamp/lamp-black`)

      await page.locator('[data-colour-pick="lamp-cream"]').click()
      expect(await page.locator('[data-colour-pick="lamp-cream"]').getAttribute('aria-pressed')).toBe('true')
      expect(await page.locator('[data-part="code"]').innerText()).toContain('DL-CR')
      expect(await page.locator('[data-part="photo-note"]').innerText()).toContain('Showing family photo')

      await page.locator('[data-colour-pick="lamp-navy"]').click()
      expect(await page.locator('[data-part="state"]').innerText()).toContain('Check availability')
      expect(await page.locator('#buy-form').count()).toBe(0)

      await page.locator('[data-colour-pick="lamp-white"]').click()
      expect(await page.locator('[data-part="code"]').innerText()).toContain('DL-WH')
      expect(await page.locator('#buy-form input[name="add"]').inputValue()).toBe('lamp-white')

      for (const [width, height] of [[390, 844], [1440, 900]] as const) {
        await page.setViewportSize({ width, height })
        for (const colorScheme of ['light', 'dark'] as const) {
          await page.emulateMedia({ colorScheme })
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
          expect(overflow, `${width}x${height} ${colorScheme}`).toBeLessThanOrEqual(0)
        }
      }
      expect(errors).toEqual([])
    } finally {
      await browser.close()
      httpServer.close()
    }
  }, 60_000)
})
