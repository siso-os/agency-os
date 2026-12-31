// origin: siso build. A shop in two languages calls its shelves by a name in each. The first language is the list of goods; the other stands in the shop's settings.
import { beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import { shop as sample } from '../workspace/src/sample/shop/open.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { foreignShelf, inShop, shop } from '../workspace/src/shop/lib/now.ts'
import { paper, sheetFor } from '../workspace/src/shop/page.tsx'
import { matchShelves } from '../workspace/src/shop/search.ts'
import type { Shopfront } from '../workspace/src/shop/settings.ts'
import { shelvesIn } from '../workspace/src/shop/shelf-names.ts'
import { startsWith } from '../workspace/src/shop/shops.ts'

const now = Date.UTC(2026, 9, 14, 9)
let held: Held
beforeAll(async () => { held = (await sample({ now, pictures: 'https://pictures.example/shop', house: { lang: 'en' } })) as Held }, 60_000)

const of = (over: Partial<Shopfront> = {}) => { const box = new Box(memorySource(), held), house = box.one('house', 'house')!, site = box.one('site', 'shop')!, set = { ...site.shop!, ...over }; return { house, site, set, goods: goodsIn(box, set) } }
const inPage = <T>(lang: Lang, run: () => T, over?: Partial<Shopfront>, path: string[] = []): T => { const { house, site, set, goods } = of(over); return inShop({ base: '/s', lang, langs: set.langs, area: 0, path: path.join('/'), house, site, set, goods, seen: [], cart: [], later: [], now, zone: 'UTC', once: 'test', pic: (ref: string) => ref || undefined } as never, run) }
const drawn = (lang: Lang, path: string[] = [], over?: Partial<Shopfront>) => inPage(lang, () => paper(lang, sheetFor(lang, path, new URLSearchParams(), 'https://shop.example') as never, { at: 'https://shop.example', css: [], js: '' }), over, path)
/** What stands in the page to read, without its marks. */
const words = (page: string) => page.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, '|')

describe('the names of the shelves', () => {
  it('are those of the language of the page, on every page that names one', () => {
    const { goods } = of(), first = goods.groups.find((one) => one.id.endsWith('.textile'))!
    for (const path of [[], ['collections', first.slug, first.id]]) {
      expect(words(drawn('vi', path))).toContain('Gối và rèm'); expect(words(drawn('vi', path))).not.toContain('Cushions and curtains')
      expect(words(drawn('en', path))).toContain('Cushions and curtains'); expect(words(drawn('en', path))).not.toContain('Gối và rèm')
    }
  })
  it('leave every shelf at the address it had', () => {
    const slugs = (lang: Lang) => inPage(lang, () => shop().goods.groups.map((one) => [one.id, one.slug]))
    expect(slugs('vi')).toEqual(slugs('en')); expect(inPage('vi', () => shop().goods.groupBy.get('products.rugs')!.name)).toBe('Thảm')
  })
  it('keep the name of the list where nobody wrote one, and say which language that is in', () => {
    const { goods, set } = of(), [one, two] = goods.groups.map((each) => each.id) as [string, string], only = { shelfNames: { [one]: { vi: 'Bếp nhà' }, [two]: { vi: '  ' } } }
    const names = inPage('vi', () => shop().goods.groups.slice(0, 2).map((each) => [each.name, foreignShelf('vi', each.name)]), only)
    expect(names).toEqual([['Bếp nhà', undefined], [goods.groups[1]!.name, 'en']])
    expect(shelvesIn(goods, undefined, 'vi')).toBe(goods); expect(shelvesIn(goods, set.shelfNames, 'vi')).toBe(shelvesIn(goods, set.shelfNames, 'vi'))
  })
  it('are found by what a shopper types in their own language', () => {
    expect(inPage('vi', () => matchShelves(shop().goods, 'phòng ngủ')).map((one) => one.slug)).toEqual(inPage('en', () => matchShelves(shop().goods, 'bedroom')).map((one) => one.slug))
  })
  it('go along to a further shop of the same house', () => { const { set } = of(); expect(startsWith(set).shelfNames).toBe(set.shelfNames) })
})
