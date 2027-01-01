// origin: siso build. A shop in its house's own art: the room in three lights, things that stand by themselves, the first room a thing fits in, its own
// silk, stages and banners, and its logo on the bar.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import type { Family } from '../workspace/src/sample/shop/goods.ts'
import { tillOf } from '../workspace/src/order-rules/pay.ts'
import { shop as sample } from '../workspace/src/sample/shop/open.ts'
import { kitchenAt } from '../workspace/src/sample/shop/room.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { inShop } from '../workspace/src/shop/lib/now.ts'
import { stageOf } from '../workspace/src/shop/lib/scenery.ts'
import { orderSheet, paper, sheetFor } from '../workspace/src/shop/page.tsx'
import { lightOf, roomOf, roomWith, stagedIn } from '../workspace/src/shop/room.ts'

const AT = 'https://pictures.example/shop', read = (name: string) => JSON.parse(readFileSync(new URL(`../workspace/src/sample/shop/${name}`, import.meta.url), 'utf8')), GOODS = read('goods.json') as Family[], DRAWN = read('drawn.json') as string[]
let held: Held, plain: Held
beforeAll(async () => { const now = Date.UTC(2026, 9, 14, 9); [held, plain] = await Promise.all([sample({ now, pictures: AT, house: { lang: 'en' } }), sample({ now, house: { lang: 'en' } })]) as [Held, Held] }, 60_000)

const shopOf = (from: Held) => { const box = new Box(memorySource(), from), house = box.one('house', 'house')!, site = box.one('site', 'shop')!, set = site.shop!; return { house, site, set, goods: goodsIn(box, set) } }
const drawn = (from: Held, path: string[], lang: Lang = 'en', cart: { id: string; qty: number }[] = []) => {
  const { house, site, set, goods } = shopOf(from)
  return inShop({ base: '/s', lang, langs: set.langs, area: 0, path: path.join('/'), house, site, set, goods, seen: [], cart, later: [], now: Date.UTC(2026, 9, 14, 9), zone: 'UTC', once: 'test', pic: (ref: string) => ref || undefined } as never, () => paper(lang, sheetFor(lang, path, new URLSearchParams(), 'https://shop.example') as never, { at: 'https://shop.example', css: [], js: '' }))
}

describe('the light of a room', () => {
  it('is day for the first three things, then evening comes, and with all of them it is night', () => {
    expect([1, 2, 3].map((n) => lightOf(n, 8))).toEqual([{ evening: 0, night: 0 }, { evening: 0, night: 0 }, { evening: 0, night: 0 }])
    const after = [4, 5, 6, 7, 8].map((n) => lightOf(n, 8)); for (const [n, one] of after.entries()) { expect(one.evening).toBeGreaterThan(0); if (n) { expect(one.evening).toBeGreaterThanOrEqual(after[n - 1]!.evening); expect(one.night).toBeGreaterThanOrEqual(after[n - 1]!.night) } }
    expect(after.at(-1)).toEqual({ evening: 1, night: 1 }); expect(lightOf(1, 1)).toEqual({ evening: 1, night: 1 })
  })
})

describe('a thing in the room it fits', () => {
  it('stands on its own place beside what is there already, and a thing no room takes has none', () => {
    const { goods, set } = shopOf(held), kettle = goods.of.get('tall-kettle-evergreen')!, there = roomWith(goods, set.scenes!, kettle)!
    expect(there.room.scene.id).toBe('kitchen'); expect(there.spot.id).toBe('kettle')
    const curtain = goods.products.find((one) => one.group.endsWith('.textile') && !set.scenes!.some((scene) => scene.spots.some((spot) => spot.things.some((thing) => one.variants.some((each) => each.id === thing.row)))))!
    expect(roomWith(goods, set.scenes!, curtain)).toBeNull()
    // Its own page opens there too, each colour where the photo of that colour was; what belongs in no room opens as it did.
    const staged = stagedIn(set.scenes!, kettle)!; expect(staged.scene.id).toBe('kitchen'); expect(staged.of.size).toBeGreaterThan(0); expect(stagedIn(set.scenes!, curtain)).toBeNull()
    for (const [at, one] of staged.of) { expect(at).toBeLessThan(kettle.photos.length); expect(one.alone).toContain('/alone/'); expect(kettle.variants.find((each) => each.id === one.row)?.photoAt).toBe(at) }
  })
  it('is framed so that all of it is seen: by its own height where it stands, and from the top where it hangs', () => {
    const { goods } = shopOf(held), frame = (row: string) => /<div class="rm rm-near"[^>]*>/.exec(drawn(held, ['products', goods.of.get(row)!.slug, row]))![0], tall = (row: string) => Number(/--tall:(\d+)/.exec(frame(row))![1])
    expect(tall('lever-espresso-steel')).toBeGreaterThan(tall('tall-kettle-evergreen')); expect(frame('lever-espresso-steel')).not.toContain('data-from-top')
    expect(frame('five-globe-light-brass')).toContain('data-from-top')
  })
  it('is shown on its page, and not on the page of a thing without a room', () => {
    const { goods } = shopOf(held), page = (row: string) => { const one = goods.of.get(row)!; return drawn(held, ['products', one.slug, row]) }
    expect(page('tall-kettle-evergreen')).toContain('rm-near'); expect(page(goods.products.find((one) => one.group.endsWith('.textile') && !one.variants.some((each) => shopOf(held).set.scenes!.some((scene) => scene.spots.some((spot) => spot.things.some((thing) => thing.row === each.id)))))!.variants[0]!.id)).not.toContain('rm-near')
  })
})

describe('what a first page asks a phone to fetch', () => {
  const part = (html: string, name: string) => { const from = html.indexOf(`data-section="${name}"`), to = html.indexOf('data-section="', from + 10); return html.slice(from, to < 0 ? undefined : to) }
  it('cuts every shape out of the small picture, and names the large one only for a large window', () => {
    const html = drawn(held, []), small = [...html.matchAll(/--alone:\s?url\((?:&quot;|")?([^)&"]+)/g)].map((one) => one[1]!), large = [...html.matchAll(/--alone-l:\s?url\((?:&quot;|")?([^)&"]+)/g)].map((one) => one[1]!)
    expect(small.length).toBeGreaterThan(20); for (const one of small) expect(one).toMatch(/-320\.webp$/); expect(large.length).toBeGreaterThan(0); for (const one of large) expect(one).toMatch(/-(800|1400)\.webp$/)
  })
  it('fetches the things of the room on top at once, and those of every room below it when it comes near', () => {
    const html = drawn(held, []), pictures = (name: string) => [...part(html, name).matchAll(/<img\b[^>]*>/g)].map((one) => one[0]).filter((one) => one.includes('/alone/'))
    expect(pictures('top').some((one) => !one.includes('loading="lazy"'))).toBe(true)
    for (const name of ['rooms', 'ready']) { expect(pictures(name).length, name).toBeGreaterThan(4); for (const one of pictures(name)) expect(one, name).toContain('loading="lazy"') }
  })
})

describe('the example shop', () => {
  it('opens on its kitchen with every place filled by something it sells', () => {
    const { goods, set } = shopOf(held), room = roomOf(goods, set.scenes![0]!)!
    expect(set.scenes!.map((one) => one.id)).toEqual(['kitchen', 'living']); expect(room.spots).toHaveLength(8)
    // Each thing of both rooms is a picture of the thing alone, as wide for its height as that picture is.
    for (const one of set.scenes!.flatMap((scene) => scene.spots.flatMap((spot) => spot.things))) { expect(one.alone, one.row).toBe(`${AT}/alone/${one.row}-800.webp`); expect(one.shape, one.row).toBeGreaterThan(0.1) }
    for (const spot of set.scenes![0]!.spots) for (const one of spot.things) expect(goods.of.has(one.row), one.row).toBe(true)
    for (const one of set.scenes![0]!.sets!) for (const [spot, row] of Object.entries(one.with)) expect(set.scenes![0]!.spots.find((each) => each.id === spot)!.things.some((each) => each.row === row), `${one.id} ${spot}`).toBe(true)
  })
  it('wears its own art, with its logo in its own colours on the bar and its emblem on a phone', () => {
    const html = drawn(held, [])
    for (const one of ['band', 'gifts', 'foot', 'kitchen-day', 'kitchen-evening', 'kitchen-night', 'corner-cook', 'why-made', 'logo-night', 'emblem']) expect(html, one).toContain(`${AT}/art/${one}`)
    expect(html).toContain('data-worktop'); expect(html).toMatch(/alone\/lever-espresso-steel-800/); expect(html).not.toMatch(/undefined|NaN|\[object/)
  })
  it('says what it promises once on a page: beside a filled basket, or above the foot', () => {
    const { goods, set } = shopOf(held), filled = drawn(held, ['cart'], 'en', [{ id: goods.products.find((one) => one.price)!.variants[0]!.id, qty: 1 }]), empty = drawn(held, ['cart'])
    expect(set.promises!.length).toBeGreaterThan(0)
    expect(filled).toContain('data-section="says"'); expect(filled).not.toContain('data-promise-card')
    expect(empty).not.toContain('data-section="says"'); expect(empty).toContain('data-promise-card')
  })
  it('has its new things in front on their shelf, the first six at less than before', () => {
    const { goods, set } = shopOf(held), shelf = goods.products.filter((one) => one.group.endsWith('.kitchen'))
    expect(shelf[0]!.name).toBe('Lever espresso machine'); expect(shelf.filter((one) => one.was && one.price! < one.was).length).toBeGreaterThanOrEqual(6)
    const group = goods.groups.find((one) => one.id.endsWith('.kitchen'))!; expect(goods.groups[0]).toBe(group)
    expect(stageOf(group, undefined, set.stagePictures)).toMatchObject({ own: true, src: { src: `${AT}/art/corner-cook.webp`, stand: 12 } })
    expect(drawn(held, ['collections', group.slug, group.id])).toContain('data-section="category-head" data-room="true"')
  })
  it('keeps its art to itself: a shop lent to somebody with a name or colour of their own wears the kit in their colours', async () => {
    for (const house of [{ name: 'Pear and Pine' }, { look: '#6a2fb5' }]) {
      const lent = await sample({ now: Date.UTC(2026, 9, 14, 9), pictures: AT, house: { lang: 'en', ...house } }) as Held, { set, house: whose } = shopOf(lent), html = drawn(lent, [])
      expect(set.art).toBeUndefined(); expect(whose.logo).toBeUndefined(); expect(html).not.toContain('/art/gifts'); expect(html).not.toContain('/art/stage-'); expect(html).toContain('/art/kitchen-day'); expect(html).toContain('band-silk')
    }
  }, 60_000)
  it('has six things in more than one colour, and every set puts only what is for sale where it belongs', () => {
    const scene = kitchenAt(AT), rows = new Set(GOODS.flatMap((one) => one.colours.map((colour) => `${one.id}-${colour}`))), stands = new Map(scene.spots.map((spot) => [spot.id, spot.things.map((one) => one.row)]))
    for (const row of [...stands.values()].flat()) expect([row, rows.has(row), DRAWN.includes(row)]).toEqual([row, true, true])
    for (const set of scene.sets!) for (const [spot, row] of Object.entries(set.with)) expect([set.id, spot, stands.get(spot)?.includes(row)]).toEqual([set.id, spot, true])
    expect(GOODS.filter((one) => one.first && one.colours.length > 1).map((one) => one.id).sort()).toEqual(['coffee-grinder', 'lever-espresso', 'round-casserole', 'stand-mixer', 'tall-kettle', 'two-slot-toaster'])
    for (const id of ['cream', 'black']) expect(Object.keys(scene.sets!.find((one) => one.id === id)!.with).length).toBeGreaterThanOrEqual(5)
  })
  it('says which pictures were drawn for it, and without pictures it promises none', () => {
    expect(shopOf(held).set.seller).toContain('drawn for this example'); const { set } = shopOf(plain)
    expect(set.seller).not.toContain('drawn for this example'); expect(set.art).toBeUndefined(); expect(set.scenes!.map((one) => one.id)).toEqual(['living']); expect(drawn(plain, [])).not.toContain('/art/')
  })
})

describe('a stage', () => {
  it('is the one the house keeps for a shelf, else for the shelf above it, else the one its name asks for', () => {
    const own = { 'g.cook': { url: 'cook.webp', stand: 20 }, lamps: 'lamps.webp' }, cook = { id: 'g.cook', slug: 'cooking', name: 'Cooking' }
    expect(stageOf(cook, undefined, own).src).toEqual({ src: 'cook.webp', stand: 20 }); expect(stageOf({ id: 'g.pans', slug: 'pans', name: 'Pans' }, cook, own).src).toEqual({ src: 'cook.webp', stand: 20 })
    expect(stageOf({ id: 'g.light', slug: 'lamps', name: 'Lamps' }, undefined, own).src).toBe('lamps.webp'); expect(stageOf({ id: 'g.rugs', slug: 'rugs', name: 'Rugs' }, undefined, own)).toMatchObject({ own: false, kind: 'rugs' })
  })
})

describe('the page after an order', () => {
  it('shows the gifts drawn for this house, and those of the kit where it has none', () => {
    const thanks = (from: Held) => {
      const { house, site, set, goods } = shopOf(from), box = new Box(memorySource(), from), got = box.all('order').find((one) => one.placed)!, order = { ...got, web: { ...got.web, key: 'a-key-of-its-own' } } as typeof got
      return inShop({ base: '/s', lang: 'en', langs: set.langs, area: 0, path: '', house, site, set, goods, seen: [], cart: [], later: [], now: Date.UTC(2026, 9, 14, 9), zone: 'UTC', once: 'test', pic: (ref: string) => ref || undefined } as never, () => paper('en', orderSheet('en', order, tillOf(box).order(got)), { at: 'https://shop.example', css: [], js: '' }))
    }
    const own = shopOf(held).set.art!.gift!; expect(own).toContain(AT); expect(thanks(held)).toMatch(new RegExp(`<img src="${own.replace(/[.?]/g, '\\$&')}"[^>]*od-own`))
    expect(thanks(plain)).not.toContain('od-own'); expect(thanks(plain)).toContain('od-gift')
    // The telephone stands on a white tile there, as everything on the bar does: its own green would be lost on it.
    expect(thanks(held)).toMatch(/href="tel:[^"]+"[^>]*><span[^>]*bg-card/)
  })
})
