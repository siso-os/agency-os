// origin: siso build. Further photos of a thing: which there are, whose they are, and where the shop shows them.
import { beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import { viewsOf } from '../workspace/src/sample/shop/goods.ts'
import { shop as sample } from '../workspace/src/sample/shop/open.ts'
import views from '../workspace/src/sample/shop/views.json'
import { goodsIn, photosOf } from '../workspace/src/shop/goods.ts'
import { inShop } from '../workspace/src/shop/lib/now.ts'
import { paper, sheetFor } from '../workspace/src/shop/page.tsx'
import { shotFrom } from '../workspace/src/shop/shots.ts'
import { galleryOrder } from '../workspace/src/shop/ui/product-page/product-data.ts'

const AT = 'https://pictures.example/shop', now = Date.UTC(2026, 9, 14, 9), SOFA = 'low-sofa-cream'
let held: Held
beforeAll(async () => { held = await sample({ now, pictures: AT, house: { lang: 'en' } }) as Held }, 60_000)
const shopOf = () => { const box = new Box(memorySource(), held), house = box.one('house', 'house')!, site = box.one('site', 'shop')!, set = site.shop!; return { house, site, set, goods: goodsIn(box, set) } }
function page(path: string[], lang: Lang = 'en'): string {
  const { house, site, set, goods } = shopOf()
  return inShop({ base: '/s', lang, langs: set.langs, area: 0, path: '', house, site, set, goods, seen: [], cart: [], later: [], now, zone: 'UTC', once: 'test', pic: (ref: string) => ref || undefined, shot: (ref: string) => shotFrom(ref, undefined) } as never, () => paper(lang, sheetFor(lang, path, new URLSearchParams(), 'https://shop.example') as never, { at: 'https://shop.example', css: [], js: '' }))
}
const photo = (name: string) => `${AT}/${name}-800.webp`

describe('the further photos of the sample shop', () => {
  it('are of things it sells, each named once', () => {
    const rows = new Set(held.row!.map((one) => one.id)), ids = Object.values(views).flatMap((one) => one.split(' '))
    expect(ids.length).toBeGreaterThan(350); expect(new Set(ids).size).toBe(ids.length); expect(ids.filter((id) => !rows.has(id))).toEqual([])
    expect(Object.keys(views).filter((what) => !/^r?[vn]*$/.test(what))).toEqual([])
  })
  it('come after its own first photo, numbered from the second of a sort', () => {
    const [id] = views.rvv.split(' ') as [string, ...string[]]
    expect(viewsOf(id)).toEqual([`${id}-room`, `${id}-view`, `${id}-view-2`]); expect(viewsOf('no-such-thing')).toEqual([])
    expect(held.row!.find((one) => one.id === id)!.values.picture).toEqual([id, `${id}-room`, `${id}-view`, `${id}-view-2`].map(photo))
  })
})

describe('the photos of one option', () => {
  const p = { photos: ['a', 'a2', 'a3', 'b', 'b2', 'c'], variants: [{ id: 'a', photoAt: 0, more: [1, 2] }, { id: 'b', photoAt: 3, more: [4] }, { id: 'c', photoAt: 5 }, { id: 'none', photoAt: -1 }] } as unknown as Parameters<typeof galleryOrder>[0]
  it('are its first and its further ones, or none', () => { expect(p.variants.map(photosOf)).toEqual([[0, 1, 2], [3, 4], [5], []]) })
  it('lie first; of the others one each is seen, and nothing is lost', () => {
    for (const [id, order, shown] of [['a', [0, 1, 2, 3, 5, 4], 5], ['b', [3, 4, 0, 5, 1, 2], 4], ['c', [5, 0, 3, 1, 2, 4], 3]] as const) {
      const got = galleryOrder(p, id); expect(got.order, id).toEqual([...order]); expect(got.shown, id).toBe(shown); expect([...got.leads]).toEqual([0, 3, 5])
    }
  })
  it('of an option without a photo is every photo there is', () => { const got = galleryOrder(p, 'none'); expect(got.shown).toBe(6); expect(got.order).toEqual([0, 1, 2, 3, 4, 5]) })
})

describe('the pages', () => {
  it('show a thing in its room, and hide the further photos of other colours', () => {
    const { goods } = shopOf(), thing = goods.of.get(SOFA)!, html = page(['products', thing.slug, thing.id]), strip = /<ul data-gallery[\s\S]*?<\/ul>/.exec(html)![0], items = strip.match(/<li [^>]*>/g)!
    expect(items).toHaveLength(thing.photos.length); expect(items.filter((one) => !one.includes('hidden=""')).length).toBe(galleryOrder(thing, thing.variants[0]!.id).shown)
    expect(strip).toContain(`${SOFA}-room-`); expect(strip).toMatch(/<img[^>]*data-scene[^>]*-room-|<img[^>]*-room-[^>]*data-scene/)
  })
  it('know a room from a part seen near, and a shop that measured the picture itself', () => {
    const scene = (name: string) => shotFrom(photo(name), undefined)!.scene
    expect([scene('sofa-room'), scene('sofa-room-2'), scene('sofa-near'), scene('sofa-view'), scene('sofa'), scene('roomy-sofa')]).toEqual([true, true, 'near', undefined, undefined, undefined])
    expect(shotFrom('/p/1', { look: { plain: false } } as never)!.scene).toBe(true)
  })
  it('offer a list in rooms in both tongues, where most things have such a photo', () => {
    const { goods } = shopOf(), kind = goods.groups.find((one) => one.id.endsWith('.living.armchairs')) ?? goods.groups.find((one) => one.products.some((id) => goods.byId.get(id)?.photos.some((ref) => /-room-/.test(ref))))!
    for (const [lang, words] of [['en', 'In a room'], ['vi', 'Trong phòng']] as const) {
      const html = page(['collections', kind.slug, kind.id], lang), button = /<button[^>]*data-rooms[^>]*>.*?<\/button>/.exec(html)?.[0] ?? ''
      expect(button, lang).toContain(words); expect(button, lang).toContain('hidden=""'); expect(html.match(/data-second="[^"]*-room-/g)!.length, lang).toBeGreaterThan(1)
    }
  })
})
