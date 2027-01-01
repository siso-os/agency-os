// origin: siso build. The page of things good to know: what the shop itself says of bringing, sending back, its promise and paying, and the ways that lead there.
import { beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import { shop as sample } from '../workspace/src/sample/shop/open.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { knownOf } from '../workspace/src/shop/lib/know.ts'
import { inShop } from '../workspace/src/shop/lib/now.ts'
import { sitemap } from '../workspace/src/shop/lib/seo.ts'
import { paper, sheetFor } from '../workspace/src/shop/page.tsx'
import type { Shopfront } from '../workspace/src/shop/settings.ts'
import { panelsOf } from '../workspace/src/shop/ui/home/home-data.ts'

const ZONE = 'Asia/Ho_Chi_Minh', AT = 'https://pictures.example/shop', NOW = Date.UTC(2026, 9, 14, 3) // A Wednesday, ten in the morning.
let held: Held, box: Box
beforeAll(async () => { held = await sample({ now: NOW, pictures: AT, house: { lang: 'en' } }) as Held; box = new Box(memorySource(), held) }, 60_000)
interface How { lang?: Lang; shop?: Partial<Shopfront> }
function here<T>(run: () => T, { lang = 'en', shop = {} }: How = {}): T {
  const site = box.one('site', 'shop')!, set = { ...site.shop!, ...shop } as Shopfront
  return inShop({ base: '/s', lang, langs: set.langs, area: 0, path: '', house: box.one('house', 'house')!, site, set, goods: goodsIn(box, set), seen: [], cart: [], later: [], now: NOW, zone: ZONE, once: 'test', pic: (ref: string) => ref || undefined } as never, run)
}
const sheet = (path: string[], how: How = {}) => here(() => sheetFor(how.lang ?? 'en', path, new URLSearchParams(), 'https://shop.example'), how) as { status: number; title: string }
const page = (path: string[], how: How = {}) => here(() => paper(how.lang ?? 'en', sheetFor(how.lang ?? 'en', path, new URLSearchParams(), 'https://shop.example') as never, { at: 'https://shop.example', css: [], js: '' }), how)
const KNOW = ['good-to-know'], cards = (html: string) => [...html.matchAll(/data-know="(\w+)"/g)].map((one) => one[1]), foot = (html: string) => /<footer.*<\/footer>/s.exec(html)![0]
/** A house that wrote none of it down. */
const SILENT: Partial<Shopfront> = { ways: [], promises: [], pays: [] }

describe('the page of things good to know', () => {
  it('says what stands in the settings, in both languages, under the pictures of the house', () => {
    const html = page(KNOW), said = sheet(KNOW); expect([said.status, said.title]).toEqual([200, 'Good to know']); expect(cards(html)).toEqual(['bring', 'back', 'promise', 'pay'])
    for (const text of ['To your door: $6', 'Free from $150', 'Fetch it from a shop: Free', 'before 16:00', 'Two years of guarantee', 'Bank transfer', 'Mill Lane shop']) expect(html).toContain(text)
    for (const picture of ['why-brought', 'know-back', 'why-made', 'know-paid']) expect(html).toContain(`${AT}/art/${picture}-800.webp`)
    const vi = page(KNOW, { lang: 'vi' }); expect(cards(vi)).toHaveLength(4); for (const text of ['Điều cần biết', 'Giao tận nhà', 'Bảo hành hai năm', 'Đổi trả']) expect(vi).toContain(text)
  }, 60_000)
  it('says the days once, beside the road, and of every other way on its own line', () => {
    const door = box.one('site', 'shop')!.shop!.ways!.find((one) => one.days)!, far = { ...door, id: 'far', name: { en: 'To the islands' }, days: [6, 9] as [number, number] }
    const one = here(() => knownOf('en'))[0]!; expect(one.way?.until).toMatch(/\d/); expect(JSON.stringify(one.lines)).not.toContain(one.way!.until)
    const two = here(() => knownOf('en'), { shop: { ways: [door, far] } })[0]!; expect(two.way).toEqual(one.way); expect(two.lines[0]!.note).not.toMatch(/there/); expect(two.lines[1]!.note).toMatch(/there /)
  })
  it('puts a full stop between two things the owner wrote, and no second one', () => {
    const back = (note: string) => here(() => knownOf('en'), { shop: { promises: [{ id: 'b', mark: 'back', title: { en: 'Back in 30 days' }, note: { en: note }, text: { en: 'Changed your mind?' } }] } }).find((one) => one.id === 'back')!.lines[0]!.note
    expect(back('In its box')).toBe('In its box. Changed your mind?'); expect(back('In its box!')).toBe('In its box! Changed your mind?'); expect(back('')).toBe('Changed your mind?')
  })
  it('shows our own neutral picture where the house has none', () => { const html = page(KNOW, { shop: { art: {} } }); expect(cards(html)).toHaveLength(4); expect(html).not.toContain('know-paid'); expect(html.match(/<section[^>]*kn-card.*?<img/gs)).toHaveLength(4) }, 60_000)
  it('leaves out what the house says nothing about, and is not there when it says nothing at all', () => {
    expect(here(() => knownOf('en'), { shop: { promises: [] } }).map((one) => one.id)).toEqual(['bring', 'pay'])
    expect(sheet(KNOW, { shop: SILENT }).status).toBe(404); expect(page([], { shop: SILENT })).not.toContain('good-to-know'); expect(here(() => sitemap('https://shop.example'), { shop: SILENT })).not.toContain('good-to-know')
  }, 60_000)
  it('is reached from the foot of every page, from the picture panels and by a search engine', () => {
    const low = foot(page([])); for (const id of ['bring', 'back', 'promise', 'pay', 'open']) expect(low).toContain(`good-to-know#${id}"`)
    const to = here(() => panelsOf('en')).map((one) => one.href); expect(to.length).toBeGreaterThan(0); expect(to.some((one) => one?.includes('good-to-know#bring'))).toBe(true)
    const all = here(() => sitemap('https://shop.example')); expect(all).toContain('/s/good-to-know<'); expect(all).toContain('/s/vi/good-to-know')
  }, 60_000)
  it('lays over the picture of the foot what the house says it needs, and half without a word', () => {
    const art = box.one('site', 'shop')!.shop!.art!; expect(foot(page([]))).toContain('--foot-shade:28%'); const { footShade: _, ...plain } = art
    expect(foot(page([], { shop: { art: plain } }))).not.toContain('--foot-shade'); const { foot: _foot, ...ours } = art; expect(foot(page([], { shop: { art: ours } }))).not.toContain('--foot-shade')
  }, 60_000)
  it('leaves a panel its own address', () => {
    const panels = box.one('site', 'shop')!.shop!.panels!.map((one) => ({ ...one, href: 'collections/all' })); expect(here(() => panelsOf('en'), { shop: { panels } }).some((one) => one.href?.includes('good-to-know'))).toBe(false)
  })
})
