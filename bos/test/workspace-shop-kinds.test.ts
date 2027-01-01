// origin: siso build. Inside a category a thing is found by its kind: a page for each, a picture of each to press, and the kind's own things in the category's room.
import { beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import { shop as sample } from '../workspace/src/sample/shop/open.ts'
import { canBuy, goodsIn } from '../workspace/src/shop/goods.ts'
import { inShop } from '../workspace/src/shop/lib/now.ts'
import { linedUp, roomsOfLineups } from '../workspace/src/shop/lineup.ts'
import { paper, sheetFor } from '../workspace/src/shop/page.tsx'
import { stagedIn } from '../workspace/src/shop/room.ts'
import { shelvesIn } from '../workspace/src/shop/shelf-names.ts'

const AT = 'https://pictures.example/shop', now = Date.UTC(2026, 9, 14, 9)
let held: Held
beforeAll(async () => { held = await sample({ now, pictures: AT, house: { lang: 'en' } }) as Held }, 60_000)

const shopOf = (from: Held) => { const box = new Box(memorySource(), from), house = box.one('house', 'house')!, site = box.one('site', 'shop')!, set = site.shop!; return { box, house, site, set, goods: goodsIn(box, set) } }
const drawn = (from: Held, path: string[], lang: Lang = 'en') => {
  const { house, site, set, goods: all } = shopOf(from), goods = shelvesIn(all, set.shelfNames, lang)
  return inShop({ base: '/s', lang, langs: set.langs, area: 0, path: path.join('/'), house, site, set, goods, seen: [], cart: [], later: [], now, zone: 'UTC', once: 'test', pic: (ref: string) => ref || undefined } as never, () => paper(lang, sheetFor(lang, path, new URLSearchParams(), 'https://shop.example') as never, { at: 'https://shop.example', css: [], js: '' }))
}
const panel = (html: string) => [...(/<ul[^>]*data-subs[\s\S]*?<\/ul>/.exec(html)?.[0] ?? '').matchAll(/<a href="([^"]+)"([^>]*)>/g)].map((one) => ({ href: one[1]!, here: one[2]!.includes('aria-current') }))
/** The same house, and its goods table says so of its columns. */
const saying = (sell: (from: Record<string, unknown>) => Record<string, unknown>): Held => ({ ...held, table: held.table!.map((one) => ('sell' in one && one.sell ? { ...one, sell: sell(one.sell as never) } : one)) as never })

describe('the kinds of a category', () => {
  it('are its own shelves: each holds a part of it, nothing lies in two, and together they are all of it', () => {
    const { goods } = shopOf(held), over = goods.groups.filter((one) => !one.parent)
    expect(over.length).toBeGreaterThan(5)
    for (const one of over) {
      const inside = one.subs.flatMap((id) => goods.groupBy.get(id)!.products); expect(one.subs.length, one.id).toBeGreaterThan(1)
      expect(new Set(inside).size, one.id).toBe(inside.length); expect([...inside].sort(), one.id).toEqual([...one.products].sort())
      for (const id of inside) { const thing = goods.byId.get(id)!; expect(thing.group).toBe(one.id); expect(one.subs).toContain(thing.kind) }
    }
  })
  it('are only there where the house says which column holds them, and where there is more than one to choose from', () => {
    const none = shopOf(saying(({ specs: _off, ...sell }) => sell)).goods; expect(none.groups.every((one) => !one.parent && !one.subs.length)).toBe(true); expect(none.products.every((one) => one.kind === undefined)).toBe(true)
    const same = shopOf(saying((sell) => ({ ...sell, specs: { kind: 'group', rules: [] } }))).goods; expect(same.groups.every((one) => !one.parent)).toBe(true)
    // Written by hand instead of chosen from a list: what is written the same way but for its capitals is one kind.
    const byHand = shopOf({ ...saying((sell) => sell), table: held.table!.map((one) => ('sell' in one && one.sell ? { ...one, fields: one.fields.map((each) => (each.id === 'kind' ? { ...each, type: 'text', options: undefined } : each)) } : one)) as never, row: held.row!.map((one, n) => (one.values.kind === 'sofas' ? { ...one, values: { ...one.values, kind: n % 2 ? 'Big sofas' : 'big sofas ' } } : one)) }).goods
    const big = byHand.groups.filter((one) => one.id.includes('sofa')); expect(big.map((one) => one.slug)).toEqual(['big-sofas']); expect(big[0]!.products.length).toBe(shopOf(held).goods.groups.find((one) => one.id.endsWith('.living.sofas'))!.products.length)
    const { goods } = shopOf(held), living = goods.groups.find((one) => one.id.endsWith('.living'))!, sofas = new Set(goods.groupBy.get(living.subs[0]!)!.products.flatMap((id) => goods.byId.get(id)!.variants.map((one) => one.id)))
    const only = shopOf({ ...held, row: held.row!.filter((one) => one.values.group !== 'living' || sofas.has(one.id)) }).goods; expect(only.groupBy.get(living.id)!.subs).toEqual([])
  })
})

describe('the page of a kind', () => {
  it('is reached from its category, shows its neighbours beside it, and leads back to all of them, in both languages', () => {
    const { goods } = shopOf(held), living = goods.groups.find((one) => one.id.endsWith('.living'))!
    for (const lang of ['en', 'vi'] as const) {
      const at = shelvesIn(goods, shopOf(held).set.shelfNames, lang), kinds = living.subs.map((id) => at.groupBy.get(id)!), top = panel(drawn(held, ['collections', at.groupBy.get(living.id)!.slug, living.id], lang))
      expect(top.map((one) => decodeURIComponent(one.href.split('/').pop()!)), lang).toEqual(living.subs); expect(top.some((one) => one.here)).toBe(false)
      const html = drawn(held, ['collections', kinds[1]!.slug, kinds[1]!.id], lang), beside = panel(html); expect(beside.map((one) => one.here)).toEqual(kinds.map((_one, n) => n === 1)); expect(html).toContain(at.groupBy.get(living.id)!.slug)
      expect(html).toContain(kinds[1]!.name); if (lang === 'vi') expect(kinds[1]!.name).not.toBe(goods.groupBy.get(kinds[1]!.id)!.name)
    }
  })
  it('opens in its category’s room, with things of its own kind in it and no others', () => {
    const { goods, set } = shopOf(held)
    for (const over of goods.groups.filter((one) => !one.parent)) for (const id of over.subs) {
      const kind = goods.groupBy.get(id)!, lined = linedUp(goods, kind, set.lineups![over.id], set.scenes!, true); expect(lined, id).not.toBeNull()
      for (const one of lined!.things) { expect(one.product.kind, one.variant.id).toBe(id); expect(canBuy(one.variant)).toBe(true) }
      expect(new Set(lined!.things.map((one) => one.product.id)).size, id).toBe(lined!.things.length); if (lined!.things.length > 2) expect(lined!.side[0], id).toBeLessThanOrEqual(lined!.tall[0] * 8.5)
      expect(drawn(held, ['collections', kind.slug, id]), id).toContain('<section class="hd"')
    }
  })
  it('hangs what hangs, and the page of that thing hangs it too', () => {
    const { goods, set } = shopOf(held), rooms = roomsOfLineups(set.lineups), light = goods.groups.find((one) => one.id.endsWith('.light'))!
    const how = light.subs.map((id) => new Set(linedUp(goods, goods.groupBy.get(id)!, set.lineups![light.id], set.scenes!, true)!.things.map((one) => one.stand.hung))); expect(how).toContainEqual(new Set(['ceiling'])); expect(how).toContainEqual(new Set(['wall'])); expect(how).toContainEqual(new Set([undefined]))
    for (const [hung, at] of [['ceiling', 'hangs'], ['wall', 'wall']] as const) { const row = set.lineups![light.id]!.more!.flat().find((one) => one.hung === hung && goods.of.has(one.row))!, staged = stagedIn(rooms, goods.of.get(row.row)!)!; expect(staged.spot[at], row.row).toBe(true) }
  })
  it('leads from a thing to others of its kind first', () => {
    const { goods } = shopOf(held), kind = goods.groups.find((one) => one.id.endsWith('.living.armchairs'))!, one = goods.byId.get(kind.products[0]!)!, html = drawn(held, ['products', one.slug, one.id])
    expect(html).toContain(`/s/collections/${kind.slug}/${kind.id}`)
  })
})
