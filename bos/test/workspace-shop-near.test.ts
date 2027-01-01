// origin: siso build. A thing seen close on its own page: which pictures, on which photo, and that one sees them with and without movement.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import { closeAt } from '../workspace/src/sample/shop/close.ts'
import { shop as sample } from '../workspace/src/sample/shop/open.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { inShop } from '../workspace/src/shop/lib/now.ts'
import { MOST_CLOSE, nearOf } from '../workspace/src/shop/near.ts'
import { paper, sheetFor } from '../workspace/src/shop/page.tsx'
import type { Close, Shopfront } from '../workspace/src/shop/settings.ts'

const AT = 'https://pictures.example/shop', now = Date.UTC(2026, 9, 14, 9), SOFA = 'low-sofa-cream', close = closeAt(AT)
let held: Held
beforeAll(async () => { held = await sample({ now, pictures: AT, house: { lang: 'en' } }) as Held }, 60_000)
const shopOf = () => { const box = new Box(memorySource(), held), house = box.one('house', 'house')!, site = box.one('site', 'shop')!, set = site.shop!; return { house, site, set, goods: goodsIn(box, set) } }
/** The page of one thing, and its part seen close alone. */
function page(row: string, more: Partial<Shopfront> = {}, lang: Lang = 'en'): string {
  const { house, site, set, goods } = shopOf(), thing = goods.of.get(row)!
  return inShop({ base: '/s', lang, langs: set.langs, area: 0, path: '', house, site, set: { ...set, ...more }, goods, seen: [], cart: [], later: [], now, zone: 'UTC', once: 'test', pic: (ref: string) => ref || undefined } as never, () => paper(lang, sheetFor(lang, ['products', thing.slug, thing.id], new URLSearchParams(), 'https://shop.example') as never, { at: 'https://shop.example', css: [], js: '' }))
}
const near = (html: string) => /<section[^>]*data-section="near"[\s\S]*?<\/section>/.exec(html)?.[0] ?? ''

describe('a thing seen close', () => {
  it('is of things the shop knows, with two to five parts, words in both tongues, and points that lie on the photo', () => {
    const rows = new Set(held.row!.map((one) => one.id))
    expect(Object.keys(close).length).toBeGreaterThan(40)
    for (const [row, parts] of Object.entries(close)) {
      expect(rows.has(row), row).toBe(true); expect(parts.length, row).toBeGreaterThan(1); expect(parts.length, row).toBeLessThanOrEqual(MOST_CLOSE)
      for (const one of parts) {
        for (const words of [one.title, one.line!]) { expect(words.en, row).toBeTruthy(); expect(words.vi, row).toBeTruthy() }
        if (one.at) { const [x, y, by] = one.at; expect(Math.min(x, y), row).toBeGreaterThan(0); expect(Math.max(x, y), row).toBeLessThan(100); expect(by, row).toBeGreaterThan(1); expect(by, row).toBeLessThanOrEqual(6) }
      }
    }
  })
  it('has a page for each of them, or for another colour of the same thing', () => {
    const { goods } = shopOf(), there = Object.keys(close).filter((row) => goods.of.has(row)); expect(there.length).toBeGreaterThan(Object.keys(close).length * 0.9)
    for (const row of there) expect(nearOf(close, goods.of.get(row)!), row).not.toBeNull()
  })
  it('shows the photo once, every part with its picture and its words, and a way to each', () => {
    const html = near(page(SOFA)), parts = close[SOFA]!; expect(html).toContain('Up close')
    expect(html.match(/nr-lens/g)).toHaveLength(parts.length); expect(html.match(/nr-whole/g)).toHaveLength(1); expect(html).toContain(`${AT}/${SOFA}-`)
    parts.forEach((one, n) => { expect(html).toContain(one.title.en!); expect(html).toContain(one.line!.en!); expect(html).toContain(one.pic); expect(html).toContain(`id="near-${n + 1}"`); expect(html).toContain(`href="#near-${n + 1}"`) })
    expect(near(page(SOFA, {}, 'vi'))).toContain(parts[0]!.title.vi!)
  })
  it('goes to the very point: it stands in the middle of the picture, so many times larger', () => {
    const html = near(page(SOFA)); close[SOFA]!.forEach((one, n) => {
      const [, x, y, by] = new RegExp(`--at-${n + 1}:translate\\(([-\\d.]+)%, ([-\\d.]+)%\\) scale\\(([\\d.]+)\\)`).exec(html)!.map(Number), at = one.at ?? [50, 50, 1]
      expect(x! + at[0] * by!).toBeCloseTo(50); expect(y! + at[1] * by!).toBeCloseTo(50); expect(by).toBe(at[2])
    })
  })
  it('says which colour it is of, and goes with the colour somebody chose', () => {
    const { goods } = shopOf(), thing = goods.of.get(SOFA)!, other = thing.variants.find((one) => one.id !== SOFA && one.photoAt >= 0)!, parts: Close[] = [{ pic: 'a', title: { en: 'A' } }, { pic: 'b', title: { en: 'B' } }]
    expect(near(page(SOFA))).toContain(`You are looking at: ${thing.variants.find((one) => one.id === SOFA)!.label}`)
    expect(nearOf({ ...close, [other.id]: parts }, thing, other.id)!.parts).toEqual(parts); expect(nearOf({ ...close, [other.id]: parts }, thing, other.id)!.photo).toBe(thing.photos[other.photoAt])
    expect(nearOf(close, thing, other.id)!.parts).toEqual(close[SOFA])
  })
  it('is not there for a thing without such pictures, nor for one picture alone, and never holds more than the sheet has ways for', () => {
    const { goods } = shopOf(), thing = goods.of.get(SOFA)!, one: Close = { pic: 'a', title: { en: 'A' } }
    expect(near(page(SOFA, { close: undefined }))).toBe(''); expect(nearOf({ [SOFA]: [one] }, thing)).toBeNull(); expect(nearOf({ [SOFA]: [one, { ...one, pic: '' }] }, thing)).toBeNull()
    expect(nearOf({ [SOFA]: Array.from({ length: 9 }, () => one) }, thing)!.parts).toHaveLength(MOST_CLOSE)
  })
  it('moves only where a browser can and somebody has nothing against it, and has a clock and a way for every part', () => {
    const sheet = readFileSync(new URL('../workspace/src/shop/shop.css', import.meta.url), 'utf8'), from = sheet.indexOf('/* A thing seen close.'), still = sheet.slice(from, sheet.indexOf('@supports (timeline-scope', from))
    expect(from).toBeGreaterThan(0); expect(still).not.toMatch(/animation|sticky|clip-path/)
    for (const block of sheet.slice(from).split('@supports (timeline-scope').slice(1)) expect(block).toMatch(/^[^{]*\{\s*@media \(prefers-reduced-motion: no-preference\)/)
    for (let n = 1; n <= MOST_CLOSE; n += 1) { expect(sheet).toContain(`@keyframes nr-${n} `); expect(sheet).toMatch(new RegExp(`timeline-scope: [^;]*--nr-${n}`)) }
  })
})
