import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { canBuy, goodsIn } from '../workspace/src/shop/goods.ts'
import { inShop } from '../workspace/src/shop/lib/now.ts'
import { roomKindFor, roomPicsFor, stageKindFor, stagePicFor, whyBannersFor, whyKindsFor } from '../workspace/src/shop/lib/scenery.ts'
import { paper, sheetFor } from '../workspace/src/shop/page.tsx'
import { OwnIcon } from '../workspace/src/shop/ui/kit/own-icon.tsx'
import { shopHeld } from './shop-goods.ts'

/** WCAG relative luminance and contrast ratio for sRGB hex / rgb tuples. */
function relLum([r, g, b]: [number, number, number]): number {
  const f = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
const contrast = (a: [number, number, number], b: [number, number, number]) => {
  const l1 = relLum(a), l2 = relLum(b)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}
const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  Math.round(a[0] * (1 - t) + b[0] * t),
  Math.round(a[1] * (1 - t) + b[1] * t),
  Math.round(a[2] * (1 - t) + b[2] * t),
]
const over = (fg: [number, number, number], alpha: number, bg: [number, number, number]): [number, number, number] => mix(bg, fg, alpha)

describe('shop scenery matching', () => {
  it('matches rooms in English and Vietnamese and returns null when nothing fits', () => {
    expect(roomKindFor({ id: 'living', title: { en: 'Your living room' } })).toBe('living')
    expect(roomKindFor({ id: 'r1', title: { vi: 'Phòng khách ấm cúng' } })).toBe('living')
    expect(roomKindFor({ id: 'r2', title: { en: 'Our kitchen' } })).toBe('kitchen')
    expect(roomKindFor({ id: 'r3', title: { vi: 'Căn bếp của bạn' } })).toBe('kitchen')
    expect(roomKindFor({ id: 'r4', title: { en: 'Quiet bedroom' } })).toBe('bedroom')
    expect(roomKindFor({ id: 'r5', title: { vi: 'Phòng ngủ nhỏ' } })).toBe('bedroom')
    expect(roomKindFor({ id: 'r6', title: { en: 'Main bathroom' } })).toBe('bathroom')
    expect(roomKindFor({ id: 'r7', title: { vi: 'Phòng tắm' } })).toBe('bathroom')
    expect(roomKindFor({ id: 'office', title: { en: 'Toolshed' } })).toBeNull()
  })

  it('always prefers a house own room picture and evening photo', () => {
    const custom = roomPicsFor({ id: 'living', title: { en: 'Living room' }, picture: 'own-day.webp', pictureEvening: 'own-night.webp' })
    expect(custom).toEqual({ day: 'own-day.webp', evening: 'own-night.webp', own: true })
    const kit = roomPicsFor({ id: 'living', title: { en: 'Living room' } })
    expect(kit?.own).toBe(false)
    expect(typeof kit?.day).toBe('object')
    expect(typeof kit?.evening).toBe('object')
    expect(roomPicsFor({ id: 'workshop', title: { en: 'Workshop' } })).toBeNull()
  })

  it('matches category stages in English and Vietnamese and falls back to plain', () => {
    expect(stageKindFor('Living room')).toBe('living')
    expect(stageKindFor('Phòng khách')).toBe('living')
    expect(stageKindFor('Storage & shelves')).toBe('storage')
    expect(stageKindFor('Tủ kệ')).toBe('storage')
    expect(stageKindFor('Cooking')).toBe('kitchen')
    expect(stageKindFor('Nồi & Chảo')).toBe('kitchen')
    for (const said of ['Dining tables', 'Tables and chairs', 'Coffee table', 'Bàn ghế']) expect(stageKindFor(said), said).toBe('dining')
    expect(stageKindFor('At the table')).toBe('table')
    expect(stageKindFor('Chén đĩa')).toBe('table')
    expect(stageKindFor('Bedroom')).toBe('bedroom')
    expect(stageKindFor('Rugs')).toBe('rugs')
    expect(stageKindFor('Thảm trải sàn')).toBe('rugs')
    expect(stageKindFor('Lighting')).toBe('light')
    expect(stageKindFor('Đèn treo')).toBe('light')
    expect(stageKindFor('Bathroom towels')).toBe('bath')
    expect(stageKindFor('Garden & patio')).toBe('garden')
    expect(stageKindFor('Sân vườn')).toBe('garden')
    expect(stageKindFor('Stationery & paper')).toBe('plain')
    expect(stageKindFor('Kế toán')).toBe('plain')
    // Avoid partial-word false positives ("pan" inside "panel", "ke" inside "kettle")
    expect(stageKindFor('Wall panels')).toBe('plain')
  })

  it('always prefers a house own category picture over a kit stage', () => {
    expect(stagePicFor('Rugs', 'https://example.com/my-rug.webp')).toEqual({
      src: 'https://example.com/my-rug.webp',
      own: true,
      kind: 'own',
    })
    expect(stagePicFor('Rugs', null).own).toBe(false)
    expect(stagePicFor('Rugs', null).kind).toBe('rugs')
  })

  it('uses house panels first, else builds banners from three house promises without inventing copy', () => {
    const p3 = [
      { id: 'a', mark: 'shield' as const, title: 'Two years cover', note: 'We fix it', text: '' },
      { id: 'b', mark: 'truck' as const, title: 'Fast delivery', note: 'Door to door', text: '' },
      { id: 'c', mark: 'store' as const, title: 'Try in person', note: 'Two shops', text: '' },
    ]
    const fromPromises = whyBannersFor('en', {}, p3, (p) => `/s/${p}`)
    expect(fromPromises).toHaveLength(3)
    expect(fromPromises.map((x) => x.title)).toEqual(['Two years cover', 'Fast delivery', 'Try in person'])
    expect(fromPromises.every((x) => !x.own)).toBe(true)

    expect(whyBannersFor('en', {}, p3.slice(0, 2), (p) => `/s/${p}`)).toEqual([])
    // Each stands on the picture its sign is about, and none twice.
    expect(whyKindsFor(['shield', 'truck', 'back'])).toEqual(['why-made', 'why-brought', 'why-back'])
    expect(whyKindsFor(['back', 'gift', 'truck'])).toEqual(['why-back', 'why-made', 'why-brought'])
    expect(whyKindsFor(['store', 'pin', 'help'])).toEqual(['why-shown', 'why-made', 'why-brought'])

    const custom = whyBannersFor('en', { panels: [{ id: 'p1', title: { en: 'Our story' }, picture: 'story.webp', href: 'read/story' }] }, p3, (p) => `/s/${p}`)
    expect(custom).toEqual([{ id: 'p1', title: 'Our story', note: '', picture: 'story.webp', href: '/s/read/story', own: true }])
  })
})

describe('shop scenery contrast, glaze filter, and icons', () => {
  it('keeps white text at >= 4.5:1 over every scrim in blue, purple, forest, and near-black', () => {
    const palettes = [
      { name: 'blue', action: '#1d4ed8', ink: '#0f172a' },
      { name: 'purple', action: '#6a2fb5', ink: '#1e1b2e' },
      { name: 'forest', action: '#1c6b43', ink: '#111815' },
      { name: 'near-black', action: '#222831', ink: '#111418' },
    ]
    const white: [number, number, number] = [255, 255, 255]
    const black: [number, number, number] = [0, 0, 0]
    for (const p of palettes) {
      // Mirrors shop.css: --shop-deep = color-mix(action, ink 45%)
      const deep = mix(hex(p.action), hex(p.ink), 0.45)
      // Scrim text zone minimum stop across stage (76% deep), band (68% deep+black), why (74% deep), footer (half of the foot's own deep colour over the brightest fold of the silk)
      const stageTop = over(deep, 0.92, white)
      const bandLeft = over(mix(deep, black, 0.12), 0.88, white)
      const whyLeft = over(deep, 0.92, white)
      // The silk is painted over in the house's colour: its brightest fold comes out at 93% of it.
      const foot = over(mix(hex(p.action), black, 0.36), 0.5, mix(hex(p.action), black, 0.07))
      expect(contrast(white, stageTop), `${p.name} stage`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(white, bandLeft), `${p.name} band`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(white, whyLeft), `${p.name} why`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(white, foot), `${p.name} footer`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('uses 3D WebP icons at 28 px or larger and drawn SVG below 28 px', () => {
    const big = renderToStaticMarkup(createElement(OwnIcon, { mark: 'truck', className: 'size-12' }))
    expect(big).toContain('own-icon-3d')
    expect(big).toContain('loading="lazy"')
    expect(big).toContain('url(#bos-glaze)')

    const edge = renderToStaticMarkup(createElement(OwnIcon, { mark: 'gift', className: 'size-7', bare: true }))
    expect(edge).toContain('own-icon-3d')

    const small = renderToStaticMarkup(createElement(OwnIcon, { mark: 'truck', className: 'size-5', bare: true }))
    expect(small).toContain('own-icon-svg')
    expect(small).not.toContain('own-icon-3d')

    const explicitSmall = renderToStaticMarkup(createElement(OwnIcon, { mark: 'award', size: 20, bare: true }))
    expect(explicitSmall).toContain('own-icon-svg')
  })

  it('inlines #bos-glaze and lazy-loads non-hero scenery on server-rendered pages', () => {
    const box = new Box(memorySource(), shopHeld())
    const house = box.one('house', 'house')!
    const goods = goodsIn(box)
    const one = {
      house,
      set: {
        promises: [
          { id: 'w', mark: 'shield' as const, title: { en: 'Two years cover' }, note: { en: 'We mend it' } },
          { id: 'r', mark: 'back' as const, title: { en: '30-day returns' }, note: { en: 'In its box' } },
          { id: 'h', mark: 'help' as const, title: { en: 'Real help' }, note: { en: 'Call our shop' } },
        ],
        scenes: [{
          id: 'living',
          title: { en: 'Your living room', vi: 'Phòng khách của bạn' },
          across: 400,
          spots: [{ id: 's1', name: { en: 'Lamp' }, x: 50, y: 10, things: [{ row: goods.products[0]!.id, wide: 40 }] }],
        }],
      },
      goods,
      lang: 'en' as const,
      langs: ['en' as const],
      base: '/s',
      path: '',
      pic: (ref: string) => ref || undefined,
      cart: [],
      later: [],
      seen: [],
      area: 0,
      now: Date.now(),
      zone: 'UTC',
      once: 'test',
    }
    const html = inShop(one, () => paper('en', sheetFor('en', [], new URLSearchParams(), 'http://localhost') as any, { at: 'http://localhost', css: [], js: '' }))
    expect(html).toContain('id="bos-glaze"')
    // With a photo the first room goes from edge to edge; a room of drawn walls stands in the page, beside the list of groups.
    const sold = goods.products.flatMap((each) => each.variants).find((each) => canBuy(each))!.id, opens = (id: string, title: string) => inShop({ ...one, set: { ...one.set, scenes: [{ id, title: { en: title }, across: 400, spots: [{ id: 's1', name: { en: 'Lamp' }, x: 50, y: 10, things: [{ row: sold }] }] }] } }, () => paper('en', sheetFor('en', [], new URLSearchParams(), 'http://localhost') as any, { at: 'http://localhost', css: [], js: '' }))
    const photographed = opens('living', 'Your living room'), drawn = opens('shed', 'Your shed')
    expect(photographed).toMatch(/data-section="top" data-wide/); expect(photographed).toMatch(/class="rm-lit"[^>]* data-wide/)
    expect(drawn).toContain('rm-wall'); expect(drawn).not.toContain('data-wide')
    expect(html).toContain('id="rm-cut"')
    expect(html).toContain('footer-silk')
    expect(html).toContain('why-made')
    // Only the active room day image (not evening, silk, stage, sale, banner, or icon) should load eagerly
    const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0])
    const eagerScenery = imgs.filter((tag) => /loading="eager"/.test(tag) && /(stage-|why-|footer-silk|band-silk|sale-|living-evening)/.test(tag))
    expect(eagerScenery).toEqual([])
    const lazyScenery = imgs.filter((tag) => /(stage-|why-|footer-silk|band-silk|sale-|living-evening|own-icon-3d)/.test(tag))
    expect(lazyScenery.length).toBeGreaterThan(0)
    for (const tag of lazyScenery) {
      expect(tag).toContain('loading="lazy"')
      expect(tag).toMatch(/width="\d+"/)
      expect(tag).toMatch(/height="\d+"/)
    }
  })

  it('documents origin and usage in both new picture folders', () => {
    const picReadme = readFileSync(new URL('../src/pictures/shop/README.md', import.meta.url), 'utf8')
    const markReadme = readFileSync(new URL('../src/marks/shop/README.md', import.meta.url), 'utf8')
    expect(picReadme).toContain('31 Dec 2026')
    expect(markReadme).toContain('31 Dec 2026')
  })
})
