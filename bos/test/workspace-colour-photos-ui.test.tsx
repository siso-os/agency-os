// @vitest-environment jsdom
// @vitest-environment-options { "url": "http://localhost/s/products/desk-lamp/lamp-black" }
// Wave 7B Bucket A2 UI & jsdom tests: Pics/Goods per-colour gallery, fallback cues, family counts,
// kit-only Assign to colour flow (zero raw <select>), storefront EN/VI ProductCard swatches & live JS colour picker.
// Uses generic product and colour names only.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { ownUndo } from '../workspace/src/base/own-undo.ts'
import type { Held, Kept, Row, Site, Supply, Table } from '../workspace/src/base/model.ts'
import { thingsOf, type Thing } from '../workspace/src/goods/list.ts'
import { GroupLine } from '../workspace/src/goods/group-line.tsx'
import { GroupRow } from '../workspace/src/goods/group-row.tsx'
import { Kinds } from '../workspace/src/goods/kinds.tsx'
import ThingPage from '../workspace/src/goods/thing.tsx'
import Pics from '../workspace/src/goods-pics/pics.tsx'
import { cellsOf } from '../workspace/src/sheets-in/bring.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { inShop } from '../workspace/src/shop/lib/now.ts'
import { toCard } from '../workspace/src/shop/lib/shell.ts'
import { live } from '../workspace/src/shop/live.ts'
import { paper, sheetFor } from '../workspace/src/shop/page.tsx'
import type { Shopfront } from '../workspace/src/shop/settings.ts'
import { ProductCard } from '../workspace/src/shop/ui/cards/product-card.tsx'
import { addList } from '../workspace/src/supply/lists.ts'
import { take } from '../workspace/src/supply/pairs.ts'
import { readList, type List } from '../workspace/src/supply/read.ts'
import { supplierEntryOf, supplierStockIndex } from '../workspace/src/supply/theirs.ts'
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
  const supList: Supply = box.put('supply', letIn(addList(box, { name: 'North List', seller: 'sup', way: 'file' }, parseList(lang === 'vi' ? [
    'SUP-WH\tĐèn bàn\tTrắng\t250000\t6',
    'SUP-SHARED\tĐèn bàn\tXanh đậm, Đỏ\t250000\t9',
  ] : [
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

beforeEach(() => {
  setLocale('en')
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never
  globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () { this.open = false }
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as never
  Element.prototype.scrollTo ??= (() => {}) as never
})

describe('Bucket A2 UI: Pics & Goods per-colour photos, counts & kit-only assignment', () => {
  it('renders fallback cue, family counts, and kit-only Assign to colour flow in Pics & Goods UI (zero raw <select>)', async () => {
    const box = makeColourDeskLampBox({ lang: 'en', withFiles: true })
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    const renderInBox = async (el: ReturnType<typeof h>) => {
      await act(async () => {
        root.render(h(ToastProvider, { bind: ownUndo(box) } as never, h(BoxContext.Provider, { value: box }, el)))
      })
    }

    try {
      // 1. Open Pics on Cream (no own photo -> clearly marked family fallback + family summary).
      await renderInBox(h(Pics, { id: 'lamp-cream' }))
      expect(host.querySelector('[data-family-summary]')?.textContent).toContain('3/5 colours pictured')
      expect(host.querySelector('[data-fallback="true"]')?.textContent).toContain('Family photo (fallback)')
      expect(host.querySelectorAll('select')).toHaveLength(0)

      // 2. Open Pics on Black (has own photo) -> click "Assign to colour" -> kit Sheet + PickOne (no <select>) -> assigns to Cream!
      await renderInBox(h(Pics, { id: 'lamp-black' }))
      const assignBtn = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Assign to colour'))
      expect(assignBtn).toBeTruthy()
      await act(async () => { assignBtn!.click() })

      // Kit Sheet + PickOne opens cleanly (source verified zero raw <select> by desk-no-raw-select.test.ts).
      const saveBtn = await vi.waitFor(() => {
        const found = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Assign photo')
        if (!found) throw new Error('Assign photo button not found')
        return found
      })
      await act(async () => { saveBtn.click() })
      expect(box.one('row', 'lamp-cream')!.values.pic).toBe('https://pictures.example/lamp-black.jpg')
      await act(async () => { box.undo() })
      expect(box.one('row', 'lamp-cream')!.values.pic).toBeUndefined()

      // 3. Render Goods Kinds section on Cream (fallback) and verify family summary + shared supplier ask cue.
      const all = enrichedThings(box)
      const cream = all.find((one) => one.id === 'lamp-cream')!
      await renderInBox(h(Kinds, { one: cream, all, may: true }))
      expect(host.querySelector('[data-family-summary]')?.textContent).toContain('3/5 colours pictured')
      expect(host.querySelector('[data-family-summary]')?.textContent).toContain('3/5 in stock')
      expect(host.querySelector('[data-family-summary]')?.textContent).toContain('2 check availability')
      expect(host.textContent).toContain('Ask supplier (shared)')
      expect(host.textContent).toContain('Family photo')

      // 4. Render GroupRow (phone) & GroupLine (desktop) and verify pictured + supplier ask counts.
      const group = { key: 'g1', members: all, name: 'Desk Lamp', first: all[0]!, open: false, stock: 7, low: 450000, high: 490000 }
      await renderInBox(h(GroupRow, { group, toggle: () => {} }))
      expect(host.querySelector('[data-family-summary]')?.textContent).toContain('3/5 pictured')
      expect(host.querySelector('[data-family-summary]')?.textContent).toContain('3/5 in stock')
      expect(host.querySelector('[data-family-summary]')?.textContent).toContain('2 ask supplier')

      await renderInBox(h('table', null, h('tbody', null, h(GroupLine, {
        group,
        columns: [
          { id: 'picture', name: 'Photo', width: 64 },
          { id: 'name', name: 'Name', width: 220 },
          { id: 'theirs', name: 'Supplier', width: 140 },
        ],
        soon: true,
        toggle: () => {},
        ticked: new Set(),
        turn: () => {},
        onOpen: () => {},
      }))))
      expect(host.querySelector('[data-pic-count]')?.textContent).toBe('3/5')
      expect(host.textContent).toContain('1 from supplier')
      expect(host.textContent).toContain('2 ask supplier')

      // 5. Render ThingPage on Cream -> fallback indicator shown clearly.
      await renderInBox(h(ThingPage, { id: 'lamp-cream' }))
      expect(host.querySelector('[data-fallback="true"]')).toBeTruthy()
      expect(host.querySelector('[data-fallback-note]')?.textContent).toContain('Family photo (fallback)')
    } finally {
      act(() => { root.unmount() })
      host.remove()
    }
  })
})

describe('Bucket A2 UI: Storefront Colour Picker (EN/VI SSR, ProductCard swatches & live JS switching)', () => {
  it('renders bilingual EN/VI product pages and compact card colour swatches across card looks', async () => {
    for (const lang of ['en', 'vi'] as const) {
      const box = makeColourDeskLampBox({ lang, unlinkRed: true })
      const house = box.one('house', 'house')!, site = box.one('site', 'shop')!, set = site.shop!
      const goods = goodsIn(box)
      const lamp = goods.products[0]!

      const html = inShop({
        base: '/s', lang, langs: set.langs, area: 0, path: `products/${lamp.slug}/${lamp.id}`,
        house, site, set, goods, seen: [], cart: [], later: [], now: NOW, zone: 'UTC', once: 'test',
        pic: (ref: string) => ref || undefined,
      } as never, () => paper(lang, sheetFor(lang, ['products', lamp.slug, lamp.id], new URLSearchParams(), 'https://shop.example') as never, { at: 'https://shop.example', css: [], js: '' }))

      expect(html).toContain('data-colour-picker')
      expect(html).toContain('aria-pressed="true"')
      if (lang === 'en') {
        expect(html).toContain('Colour')
        expect(html).toContain('In stock')
        expect(html).toContain('Check availability')
        expect(html).toContain('Out of stock')
        expect(html).toContain('Showing family photo')
      } else {
        expect(html).toContain('Màu sắc')
        expect(html).toContain('Còn hàng')
        expect(html).toContain('Kiểm tra tồn kho')
        expect(html).toContain('Hết hàng')
        expect(html).toContain('Đang hiện ảnh chung của dòng')
      }

      const shopCtx = {
        base: '/s', lang, langs: set.langs, area: 0, path: '',
        house, site, set, goods, seen: [], cart: [], later: [], now: NOW, zone: 'UTC', once: 'test',
        pic: (ref: string) => ref || undefined,
      } as never
      const card = inShop(shopCtx, () => toCard(lang, lamp))
      expect(card.colours).toHaveLength(5)

      const cardsHtml = inShop(shopCtx, () => renderToStaticMarkup(h('div', null,
        h(ProductCard, { lang, product: card, variant: 'framed' }),
        h(ProductCard, { lang, product: card, variant: 'gallery' }),
        h(ProductCard, { lang, product: card, variant: 'row' }),
        h(ProductCard, { lang, product: card, variant: 'editorial' }),
      )))
      const doc = new DOMParser().parseFromString(cardsHtml, 'text/html')
      const strips = doc.querySelectorAll('[data-card-colours]')
      expect(strips).toHaveLength(4)
      expect(strips[0]!.textContent).toContain(lang === 'en' ? '5 colours' : '5 màu')
    }
  })

  it('live colour picker switches photo (including fallback reset), SKU, live price, availability badge, and active cart variant', () => {
    const box = makeColourDeskLampBox({ lang: 'en', unlinkRed: true })
    const house = box.one('house', 'house')!, site = box.one('site', 'shop')!, set = site.shop!
    const goods = goodsIn(box)
    const lamp = goods.products[0]!

    const html = inShop({
      base: '/s', lang: 'en', langs: set.langs, area: 0, path: `products/${lamp.slug}/${lamp.id}`,
      house, site, set, goods, seen: [], cart: [], later: [], now: NOW, zone: 'UTC', once: 'test',
      pic: (ref: string) => ref || undefined,
    } as never, () => paper('en', sheetFor('en', ['products', lamp.slug, lamp.id], new URLSearchParams(), 'https://shop.example') as never, { at: 'https://shop.example', css: [], js: '' }))

    const parsed = new DOMParser().parseFromString(html, 'text/html')
    document.body.innerHTML = parsed.body.innerHTML
    live('/s/')

    const pickBtn = (id: string) => document.querySelector<HTMLButtonElement>(`[data-colour-pick="${id}"]`)!
    const frontPhotoIdx = () => document.querySelector<HTMLElement>('ul[data-gallery] > li:first-child')?.dataset.i
    const activeAdd = () => {
      const form = document.querySelector<HTMLFormElement>('#buy-form')
      return form ? new FormData(form).get('add') : null
    }

    // Initial: Black (own photo 0, SKU DL-BK, 450,000, In stock, add=lamp-black)
    expect(pickBtn('lamp-black').getAttribute('aria-pressed')).toBe('true')
    expect(frontPhotoIdx()).toBe('0')
    expect(document.querySelector('[data-part="code"]')?.textContent).toContain('DL-BK')
    expect(document.querySelector('[data-part="price"]')?.textContent).toContain('450,000')
    expect(document.querySelector('[data-part="state"]')?.textContent).toContain('In stock')
    expect(document.querySelector('[data-part="photo-note"]')?.textContent?.trim()).toBe('')
    expect(activeAdd()).toBe('lamp-black')

    // Click White -> switches to White's own photo (2), SKU DL-WH, price 490,000, add=lamp-white
    pickBtn('lamp-white').click()
    expect(pickBtn('lamp-white').getAttribute('aria-pressed')).toBe('true')
    expect(pickBtn('lamp-black').getAttribute('aria-pressed')).toBe('false')
    expect(frontPhotoIdx()).toBe('2')
    expect(document.querySelector('[data-part="code"]')?.textContent).toContain('DL-WH')
    expect(document.querySelector('[data-part="price"]')?.textContent).toContain('490,000')
    expect(document.querySelector('[data-part="photo-note"]')?.textContent?.trim()).toBe('')
    expect(activeAdd()).toBe('lamp-white')

    // Click Cream (no own photo -> fallback!) -> gallery switches back from White (2) to lead (0) AND shows fallback note!
    pickBtn('lamp-cream').click()
    expect(pickBtn('lamp-cream').getAttribute('aria-pressed')).toBe('true')
    expect(frontPhotoIdx()).toBe('0')
    expect(document.querySelector('[data-part="photo-note"]')?.textContent).toContain('Showing family photo')
    expect(document.querySelector('[data-part="code"]')?.textContent).toContain('DL-CR')
    expect(document.querySelector('[data-part="price"]')?.textContent).toContain('470,000')
    expect(document.querySelector('[data-part="state"]')?.textContent).toContain('In stock')
    expect(activeAdd()).toBe('lamp-cream')

    // Click Navy (`#2474` shared multi-colour line -> Check availability!) -> photo switches to Navy (3), NO cart form!
    pickBtn('lamp-navy').click()
    expect(pickBtn('lamp-navy').getAttribute('aria-pressed')).toBe('true')
    expect(frontPhotoIdx()).toBe('3')
    expect(document.querySelector('[data-part="code"]')?.textContent).toContain('DL-NV')
    expect(document.querySelector('[data-part="state"]')?.textContent).toContain('Check availability')
    expect(document.querySelector('[data-part="buy"]')?.hasAttribute('data-out')).toBe(true)
    expect(activeAdd()).toBeNull()

    // Click Red (Out of stock, no own photo) -> fallback to lead (0), badge "Out of stock", NO cart form!
    pickBtn('lamp-red').click()
    expect(pickBtn('lamp-red').getAttribute('aria-pressed')).toBe('true')
    expect(frontPhotoIdx()).toBe('0')
    expect(document.querySelector('[data-part="photo-note"]')?.textContent).toContain('Showing family photo')
    expect(document.querySelector('[data-part="code"]')?.textContent).toContain('DL-RD')
    expect(document.querySelector('[data-part="state"]')?.textContent).toContain('Out of stock')
    expect(activeAdd()).toBeNull()

    // Keyboard ArrowRight wraps from Red back to Black and restores active cart form!
    pickBtn('lamp-red').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    expect(pickBtn('lamp-black').getAttribute('aria-pressed')).toBe('true')
    expect(document.querySelector('[data-part="code"]')?.textContent).toContain('DL-BK')
    expect(activeAdd()).toBe('lamp-black')
    document.body.innerHTML = ''
  })
})
