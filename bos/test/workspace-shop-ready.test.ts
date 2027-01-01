// origin: siso build. The rooms somebody of the house put together, on the first page: each with what all of it comes to today, and all of it into the cart at once.
import { beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import { shop as sample } from '../workspace/src/sample/shop/open.ts'
import { canBuy, goodsIn } from '../workspace/src/shop/goods.ts'
import { inShop } from '../workspace/src/shop/lib/now.ts'
import { paper, sheetFor } from '../workspace/src/shop/page.tsx'
import { HOME, homeParts, type Shopfront } from '../workspace/src/shop/settings.ts'

const AT = 'https://pictures.example/shop', now = Date.UTC(2026, 9, 14, 9)
let held: Held
beforeAll(async () => { held = await sample({ now, pictures: AT, house: { lang: 'en' } }) as Held }, 60_000)

function drawn(more: (set: Shopfront) => Partial<Shopfront> = () => ({}), lang: Lang = 'en') {
  const box = new Box(memorySource(), held), house = box.one('house', 'house')!, was = box.one('site', 'shop')!, set = { ...was.shop!, ...more(was.shop!) } as Shopfront, site = { ...was, shop: set }, goods = goodsIn(box, set)
  const page = inShop({ base: '/s', lang, langs: set.langs, area: 0, path: '', house, site, set, goods, seen: [], cart: [], later: [], now, zone: 'UTC', once: 'test', pic: (ref: string) => ref || undefined } as never, () => paper(lang, sheetFor(lang, [], new URLSearchParams(), 'https://shop.example') as never, { at: 'https://shop.example', css: [], js: '' }))
  const order = [...page.matchAll(/data-section="(top|rooms|ready|groups)"/g)].map((one) => one[1]!), part = /<section[^>]*data-section="ready".*?<\/section>/s.exec(page)?.[0]
  const cards = part?.split('<li class="sh-ready-card').slice(1).map((card) => ({
    large: card.includes('data-large'), title: /class="sh-ready-link[^>]*>([^<]+)</.exec(card)![1]!, href: /<a href="([^"]+)" rel="nofollow"/.exec(card)![1]!.replaceAll('&amp;', '&'),
    sum: /<b [^>]*>([^<]+)<\/b>/.exec(card)![1]!, ids: [...card.matchAll(/name="add" value="([^"]+)"/g)].map((one) => one[1]!),
  })) ?? []
  return { page, order, part, cards, goods, set }
}

describe('whole rooms, ready to buy', () => {
  it('shows five, one of each room in turn, and never the one that stands on the page already', () => {
    const { cards, set, page } = drawn(), on = new Set([...page.matchAll(/aria-current="true"[^>]*>([^<]+)</g)].map((one) => one[1]))
    expect(on.size).toBeGreaterThan(0); expect(cards).toHaveLength(5); expect(cards.map((one) => one.large)).toEqual([true, false, false, false, false])
    const rooms = cards.map((one) => new URL(one.href, AT).searchParams.get('room')); expect(new Set(rooms.slice(0, 2)).size).toBe(2); for (const room of rooms) expect(set.scenes!.map((one) => one.id)).toContain(room)
    for (const one of cards) expect([one.title, on.has(one.title)]).toEqual([one.title, false])
  }, 60_000)
  it('says what all of it costs today, and puts exactly those things into the cart', () => {
    const { cards, goods } = drawn(), all = new Map(goods.products.flatMap((product) => product.variants.map((one) => [one.id, { product, one }] as const)))
    for (const card of cards) {
      expect(card.ids.length).toBeGreaterThanOrEqual(3); expect(new Set(card.ids).size).toBe(card.ids.length)
      const things = card.ids.map((id) => all.get(id)!); for (const { one } of things) expect([card.title, one.id, canBuy(one)]).toEqual([card.title, one.id, true])
      expect([card.title, Number(card.sum.replace(/[^\d.]/g, ''))]).toEqual([card.title, things.reduce((sum, { one }) => sum + one.price!, 0) / 100])
    }
  }, 60_000)
  it('reads in Vietnamese too', () => { const { part } = drawn(undefined, 'vi'); expect(part).toContain('Phòng phối sẵn, mua trọn bộ'); expect(part).toContain('Sáng và nhẹ') }, 60_000)
  it('is not there with fewer than three to show, without rooms, or where the house put it away', () => {
    expect(drawn((set) => ({ scenes: set.scenes!.map((one) => ({ ...one, sets: one.sets?.slice(0, 1) })) })).part).toBeUndefined()
    expect(drawn(() => ({ scenes: [] })).part).toBeUndefined()
    expect(drawn(() => ({ home: [{ id: 'ready', off: true }] })).part).toBeUndefined()
  }, 60_000)
})

describe('the parts of the first page', () => {
  it('puts a part that came after the choice behind the one it follows, and keeps the rest as chosen', () => {
    expect(homeParts([]).map((one) => one.id)).toEqual([...HOME])
    const old = [{ id: 'groups' }, { id: 'top' }, { id: 'rooms' }, { id: 'brands', off: true }, { id: 'seen' }, { id: 'banner' }, { id: 'tiles' }, { id: 'deals' }] as const, ids = homeParts(old).map((one) => one.id)
    expect(ids).toEqual(['groups', 'top', 'rooms', 'ready', 'brands', 'seen', 'banner', 'tiles', 'deals', 'visit']); expect(homeParts(old).find((one) => one.id === 'brands')!.off).toBe(true)
  })
  it('keeps each once, and drops a name nobody knows', () => { expect(homeParts([{ id: 'deals' }, { id: 'deals', off: true }, { id: 'gone' as never }]).filter((one) => one.id === 'deals' || (one.id as string) === 'gone')).toEqual([{ id: 'deals' }]) })
  it('stands behind the rooms on the page', () => { const { order } = drawn(); expect(order.indexOf('ready')).toBe(order.indexOf('rooms') + 1) }, 60_000)
})
