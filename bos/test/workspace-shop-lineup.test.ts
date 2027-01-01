// origin: siso build. The head of a category: its own things side by side in a room, in true proportion, never one that is sold out, each a way to its own page.
import { beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import { shop as sample } from '../workspace/src/sample/shop/open.ts'
import { canBuy, goodsIn, type Goods } from '../workspace/src/shop/goods.ts'
import { inShop } from '../workspace/src/shop/lib/now.ts'
import { linedUp, roomsOfLineups } from '../workspace/src/shop/lineup.ts'
import { paper, sheetFor } from '../workspace/src/shop/page.tsx'
import { stagedIn } from '../workspace/src/shop/room.ts'
import type { Shopfront } from '../workspace/src/shop/settings.ts'

const AT = 'https://pictures.example/shop', now = Date.UTC(2026, 9, 14, 9)
let held: Held, plain: Held
beforeAll(async () => { [held, plain] = await Promise.all([sample({ now, pictures: AT, house: { lang: 'en' } }), sample({ now, house: { lang: 'en' } })]) as [Held, Held] }, 60_000)

const shopOf = (from: Held, say: Partial<Shopfront> = {}) => { const box = new Box(memorySource(), from), house = box.one('house', 'house')!, site = box.one('site', 'shop')!, set = { ...site.shop!, ...say }; return { house, site, set, goods: goodsIn(box, set) } }
const drawn = (from: Held, path: string[], say: Partial<Shopfront> = {}, lang: Lang = 'en') => {
  const { house, site, set, goods } = shopOf(from, say)
  return inShop({ base: '/s', lang, langs: set.langs, area: 0, path: path.join('/'), house, site, set, goods, seen: [], cart: [], later: [], now, zone: 'UTC', once: 'test', pic: (ref: string) => ref || undefined } as never, () => paper(lang, sheetFor(lang, path, new URLSearchParams(), 'https://shop.example') as never, { at: 'https://shop.example', css: [], js: '' }))
}
const groupOf = (goods: Goods, id: string) => goods.groups.find((one) => one.id === id)!, head = (html: string) => /<section class="hd"[\s\S]*?<\/section>/.exec(html)?.[0] ?? ''
/** The same goods, and these are gone. */
const without = (goods: Goods, rows: string[]): Goods => ({ ...goods, of: new Map([...goods.of].map(([id, one]) => [id, one.variants.some((each) => rows.includes(each.id)) ? { ...one, variants: one.variants.map((each) => (rows.includes(each.id) ? { ...each, state: 'out' as const, left: 0 } : each)) } : one])) })

describe('what stands at the head of a category', () => {
  it('is what the shop said, place by place, each thing once and only what can be bought', () => {
    const { goods, set } = shopOf(held)
    for (const [id, said] of Object.entries(set.lineups!)) {
      const group = groupOf(goods, id), lined = linedUp(goods, group, said, set.scenes!)!
      expect(lined, id).not.toBeNull(); expect(lined.things.length, id).toBeGreaterThanOrEqual(2); expect(lined.things.length, id).toBeLessThanOrEqual(6)
      expect(new Set(lined.things.map((one) => one.variant.id)).size, id).toBe(lined.things.length)
      for (const one of lined.things) { expect(canBuy(one.variant), one.variant.id).toBe(true); expect(group.products, one.variant.id).toContain(one.product.id) }
    }
  })
  it('makes way for the next of its place when it is sold out, and leaves the place when nothing of it is left', () => {
    const { goods, set } = shopOf(held), id = Object.keys(set.lineups!).find((one) => one.endsWith('.living'))!, said = set.lineups![id]!, rows = (from: Goods) => linedUp(from, groupOf(from, id), said, [])?.things.map((one) => one.variant.id) ?? []
    const before = rows(goods), place = said.places.find((one) => one.length > 1 && before.includes(one[0]!.row) && canBuy(goods.of.get(one[1]!.row)!.variants.find((each) => each.id === one[1]!.row)!))!
    const after = rows(without(goods, [place[0]!.row])); expect(after).not.toContain(place[0]!.row); expect(after).toContain(place[1]!.row); expect(after).toHaveLength(before.length)
    expect(rows(without(goods, place.map((one) => one.row)))).toHaveLength(before.length - 1)
    // One thing alone is no line-up: the page then opens as it always did.
    expect(rows(without(goods, before.slice(1).concat(said.places.flat().map((one) => one.row).filter((row) => row !== before[0]))))).toEqual([])
  })
  it('measures all of them, and the three a phone shows; rugs lie into each other', () => {
    const { goods, set } = shopOf(held)
    for (const [id, said] of Object.entries(set.lineups!)) {
      const lined = linedUp(goods, groupOf(goods, id), said, set.scenes!)!, wide = (n: number) => lined.things.slice(0, n).reduce((sum, one) => sum + one.stand.wide!, 0), tallest = Math.max(...lined.things.map((one) => one.stand.wide! / one.stand.shape!))
      expect(lined.side[1], id).toBeLessThanOrEqual(lined.side[0]); expect(lined.tall[1], id).toBeLessThanOrEqual(lined.tall[0])
      if (said.lies) { expect(lined.side[0]).toBeLessThan(wide(6)); expect(lined.tall[0]).toBeGreaterThan(tallest) }
      else { expect(lined.side[0], id).toBeGreaterThan(wide(6)); expect(lined.side[1], id).toBeGreaterThan(wide(3)); expect(lined.tall[0], id).toBeCloseTo(tallest, 0) }
    }
  })
  it('is taken from a room of the first page where nobody said: what stands on its feet there, never what hangs', () => {
    const { goods, set } = shopOf(held), kitchen = goods.groups.find((one) => one.id.endsWith('.kitchen'))!; expect(set.lineups![kitchen.id]!.places).toEqual([])
    const lined = linedUp(goods, kitchen, undefined, set.scenes!)!, hanging = set.scenes!.flatMap((scene) => scene.spots.filter((one) => one.hangs || one.wall).flatMap((one) => one.things.map((each) => each.row)))
    expect(lined.scene!.id).toBe('kitchen'); for (const one of lined.things) expect(hanging).not.toContain(one.variant.id)
    expect(linedUp(goods, kitchen, set.lineups![kitchen.id], set.scenes!)!.things).toEqual(lined.things); expect(linedUp(goods, kitchen, undefined, [])).toBeNull()
  })
})

describe('the page of a category', () => {
  it('opens with its name in the room, and every thing in it leads to its own page with its price', () => {
    const { goods, set } = shopOf(held)
    for (const id of [...Object.keys(set.lineups!), goods.groups.find((one) => one.id.endsWith('.kitchen'))!.id]) {
      const group = groupOf(goods, id), html = drawn(held, ['collections', group.slug, id]), at = head(html), lined = linedUp(goods, group, set.lineups![id], set.scenes!)!
      expect(at, id).toContain('data-room'); expect(at.match(/<h1/g), id).toHaveLength(1); expect(html.match(/<h1/g), id).toHaveLength(1)
      for (const one of lined.things) { expect(at, one.variant.id).toContain(one.variant.id); expect(at).toContain(one.stand.alone!) }
      expect(at.match(/class="hd-thing"/g), id).toHaveLength(lined.things.length); expect(at.match(/class="hd-tag/g), id).toHaveLength(lined.things.length)
      if (set.lineups![id]) expect(at, id).toContain(set.lineups![id]!.picture!)
      expect(at, id).not.toMatch(/undefined|NaN|\[object/)
    }
  })
  it('lights its lamps in an evening room only', () => {
    const { set } = shopOf(held), id = Object.keys(set.lineups!).find((one) => one.endsWith('.light'))!, path = ['collections', groupOf(shopOf(held).goods, id).slug, id], lit = head(drawn(held, path)), day = head(drawn(held, path, { lineups: { [id]: { ...set.lineups![id]!, evening: undefined } } }))
    expect(lit).toContain('data-evening'); expect(lit.match(/class="lamp-shine"/g)!.length).toBe(lit.match(/class="hd-thing"/g)!.length); expect(day).not.toContain('lamp-shine')
  })
  it('opens as it always did where nothing was said and no room has its things', () => {
    const { goods } = shopOf(held), group = goods.groups.find((one) => one.id.endsWith('.kitchen'))!, html = drawn(held, ['collections', group.slug, group.id], { lineups: undefined, scenes: [] })
    expect(html).not.toContain('class="hd"'); expect(html).toContain('data-section="category-head"'); expect(html).toContain('data-stage="own"'); expect(html.match(/<h1/g)).toHaveLength(1)
  })
  it('is the same room for the other colours of a thing, and a shop without pictures alone says none', () => {
    expect(shopOf(plain).set.lineups).toBeUndefined()
    const { goods, set } = shopOf(held)
    const unsold: string[] = []
    for (const said of Object.values(set.lineups!)) for (const place of [...said.places, ...(said.more ?? [])]) {
      const sold = place.filter((one) => goods.of.has(one.row)); if (!sold.length) unsold.push(place[0]!.row)
      for (const one of sold) { const wide = new Set(sold.filter((each) => goods.of.get(each.row) === goods.of.get(one.row)).map((each) => each.wide)); expect(wide.size, one.row).toBe(1); expect(one.shape, one.row).toBeGreaterThan(0.1) }
    }
    expect(unsold).toEqual([])
  })
})

describe('the page of a thing that stands there', () => {
  it('opens in the same room', () => {
    const { goods, set } = shopOf(held), rooms = roomsOfLineups(set.lineups)
    expect(rooms).toHaveLength(Object.keys(set.lineups!).length)
    for (const [id, said] of Object.entries(set.lineups!)) {
      const row = said.places.length ? linedUp(goods, groupOf(goods, id), said, [])!.things[0]!.variant.id : said.more![0]![0]!.row, one = goods.of.get(row)!
      expect(stagedIn(rooms, one)!.scene.id, row).toBe(id)
      if (!stagedIn(set.scenes!, one)) { const html = drawn(held, ['products', one.slug, row]); expect(html, row).toContain('data-staged'); expect(html, row).toContain(said.picture!) }
    }
  })
  it('is there for every colour that has a photo of its own: none opens on white while its sister stands in a room', () => {
    const { goods, set } = shopOf(held), rooms = [...set.scenes!, ...roomsOfLineups(set.lineups)], bare: string[] = []; let seen = 0
    for (const one of goods.products) { const staged = stagedIn(rooms, one); for (const each of one.variants) if (each.photoAt >= 0) { seen += 1; if (!staged?.of.has(each.photoAt)) bare.push(each.id) } }
    expect(bare).toEqual([]); expect(seen).toBeGreaterThan(400)
    // Another colour's picture never stands there in its place.
    for (const one of goods.products) for (const [at, stand] of stagedIn(rooms, one)?.of ?? []) expect(one.variants.find((each) => (each.as ?? each.id) === stand.row)?.photoAt, stand.row).toBe(at)
  })
  it('hangs free above the table, reaches down where it is as wide as a window, and lies flat where it cannot stand', () => {
    const how = (row: string) => { const { goods } = shopOf(held), one = goods.of.get(row)!; return /class="st-thing" data-how="(\w+)"/.exec(drawn(held, ['products', one.slug, row]))?.[1] }
    expect(['cube-shelves-walnut', 'lantern-sconce-brass', 'blackout-curtains-blue', 'cutlery-matt-steel', 'tongs-steel', 'drum-chandelier-nickel', 'steel-pan-steel', 'corner-sofa-navy', 'knot-rug-aqua'].map(how)).toEqual(['wall', 'wall', 'window', 'flat', 'flat', 'hangs', 'worktop', 'floor', 'lies'])
  })
  it('is lit only in an evening room, and a solid shade keeps the colour that is sold', () => {
    const light = (row: string) => { const { goods } = shopOf(held), one = goods.of.get(row)!, html = drawn(held, ['products', one.slug, row]).split('data-gallery-thumb')[0]!; return [html.includes('lamp-wash'), html.includes('lamp-shine')] }
    expect(['glass-lamp-smoke', 'globe-sconce-brass'].map(light)).toEqual([[true, true], [true, true]])
    for (const row of ['clerk-lamp-nickel', 'disc-lamp-black', 'task-lamp-white', 'wood-cap-sconce-white', 'concrete-pendant-concrete']) expect(light(row), row).toEqual([true, false])
    for (const row of ['drum-chandelier-brass', 'drum-chandelier-black', 'drum-chandelier-nickel', 'five-globe-light-black']) expect(light(row), row).toEqual([false, false])
  })
})
