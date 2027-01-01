// origin: siso build. The tall panel beside each shelf: a corner of a room with real things of the shop in it, each as large as it is.
import { beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import { stagesAt } from '../workspace/src/sample/shop/corners.ts'
import { shop as sample } from '../workspace/src/sample/shop/open.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { inShop } from '../workspace/src/shop/lib/now.ts'
import { paper, sheetFor } from '../workspace/src/shop/page.tsx'
import { cornerOf } from '../workspace/src/shop/room.ts'
import type { Corner, Stage } from '../workspace/src/shop/settings.ts'

const AT = 'https://pictures.example/shop', now = Date.UTC(2026, 9, 14, 9)
let held: Held
beforeAll(async () => { held = await sample({ now, pictures: AT, house: { lang: 'en' } }) as Held }, 60_000)
const shopOf = () => { const box = new Box(memorySource(), held), house = box.one('house', 'house')!, site = box.one('site', 'shop')!, set = site.shop!; return { house, site, set, goods: goodsIn(box, set) } }
const front = (stages?: Record<string, string | Stage>, lang: Lang = 'en') => {
  const { house, site, set, goods } = shopOf(), own = stages ? { ...set, stagePictures: stages } : set
  return inShop({ base: '/s', lang, langs: set.langs, area: 0, path: '', house, site, set: own, goods, seen: [], cart: [], later: [], now, zone: 'UTC', once: 'test', pic: (ref: string) => ref || undefined } as never, () => paper(lang, sheetFor(lang, [], new URLSearchParams(), 'https://shop.example') as never, { at: 'https://shop.example', css: [], js: '' }))
}
const corners = () => Object.entries(stagesAt(AT)).flatMap(([group, one]) => (one.corner ? [[group, one.corner] as const] : []))
const cm = (html: string, name: string) => Number(new RegExp(`--${name}:(-?[\\d.]+)`).exec(html)![1])

describe('what stands in a tall corner', () => {
  it('is there on every shelf of the first page, each thing one the shop sells', () => {
    const { goods } = shopOf(); expect(corners().length).toBe(6)
    for (const [group, corner] of corners()) {
      const asked = corner.spots.reduce((n, one) => n + 1 + (one.top ? 1 : 0), 0); expect(cornerOf(goods, corner).length, group).toBe(asked)
      for (const one of corner.spots.flatMap((each) => [each.things[0]!, ...(each.top?.things.slice(0, 1) ?? [])])) expect(goods.of.has(one.row), `${group}: ${one.row}`).toBe(true)
    }
  })
  it('puts what stands on a thing at its upper edge, and no higher than the panel', () => {
    const { goods } = shopOf()
    for (const [group, corner] of corners()) for (const { y, piece, on } of cornerOf(goods, corner)) {
      const high = piece.stand.wide! / piece.stand.shape!; expect(y + high, `${group}: ${piece.variant.id}`).toBeLessThan(corner.tall * 0.72)
      if (on) { const under = corner.spots.find((one) => one.top?.things.includes(piece.stand))!, first = under.things[0]!; expect(y).toBeCloseTo((under.y ?? 0) + first.wide! / first.shape! - (under.top!.sink ?? 0)) }
    }
  })
  it('lets the next of its kind stand in for what is not sold, and takes what stood on a thing away with it', () => {
    const { goods } = shopOf(), lamp = { row: 'ceramic-lamp-grey', wide: 28, shape: 0.47, alone: `${AT}/lamp.webp` }, chest = { row: 'shoe-cabinet-oak', wide: 66, shape: 0.5, alone: `${AT}/chest.webp` }, gone = { ...chest, row: 'never-was' }
    const at = (spot: Corner['spots'][number]) => cornerOf(goods, { tall: 300, spots: [spot] }).map((one) => [one.piece.variant.id, one.x, one.y])
    expect(at({ x: 5, y: 2, things: [gone, chest], top: { x: 3, sink: 4, things: [lamp] } })).toEqual([['shoe-cabinet-oak', 5, 2], ['ceramic-lamp-grey', 8, 130]])
    expect(at({ x: 5, things: [gone], top: { things: [lamp] } })).toEqual([]); expect(at({ x: 5, things: [chest], top: { things: [gone] } })).toEqual([['shoe-cabinet-oak', 5, 0]])
    expect(at({ x: 5, things: [{ ...chest, alone: undefined }] })).toEqual([]); expect(cornerOf(goods, undefined)).toEqual([])
  })
})

describe('the tall panel', () => {
  const panels = (html: string) => html.split('data-banner').slice(1).map((one) => one.slice(0, one.indexOf('</a>')))
  it('shows the corner where it is tall, and one thing on a phone', () => {
    const all = panels(front()); expect(all.length).toBe(6)
    for (const one of all) {
      expect(one).toMatch(/class="sh-corner [^"]*max-lg:hidden"/); expect(one.split('class="rm-spot"').length).toBeGreaterThan(2); expect(cm(one, 'tall')).toBeGreaterThan(100)
      expect(one).toMatch(/class="sh-cutout [^"]*lg:hidden"/); expect(one.match(/<img[^>]*>/g)!.every((img) => img.includes('loading="lazy"') || !img.includes('/corner-'))).toBe(true)
    }
  })
  it('stays as it was for a house that has set nothing there, or whose things are all sold out', () => {
    const { goods } = shopOf(), group = goods.groups[0]!.id, none = { url: `${AT}/art/stage-cook.webp`, stand: 20, corner: { tall: 180, spots: [{ x: 0, things: [{ row: 'never-was', wide: 30, shape: 1, alone: `${AT}/x.webp` }] }] } }
    for (const one of [panels(front({ [group]: none }))[0]!, panels(front({}))[0]!]) { expect(one).not.toContain('sh-corner'); expect(one).toContain('sh-cutout'); expect(one).not.toContain('lg:hidden') }
  })
  it('says nothing twice to somebody who listens: the corner is a picture', () => { for (const one of panels(front(undefined, 'vi'))) { expect(one).toMatch(/<span aria-hidden="true" class="sh-corner/); expect(one.match(/alt="[^"]+"/g)).toBeNull() } })
})
