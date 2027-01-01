// origin: siso build. The shops one can walk into: their photo in the light of the hour, and whether their doors are open on the clock of the house.
import { beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import { shop as sample } from '../workspace/src/sample/shop/open.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { inShop } from '../workspace/src/shop/lib/now.ts'
import { visitsOf } from '../workspace/src/shop/lib/shell.ts'
import { openSaid } from '../workspace/src/shop/lib/visit.ts'
import { paper, sheetFor } from '../workspace/src/shop/page.tsx'
import type { Place, Shopfront } from '../workspace/src/shop/settings.ts'

const ZONE = 'Asia/Ho_Chi_Minh', AT = 'https://pictures.example/shop', at = (day: number, hour: number, minute = 0) => Date.UTC(2026, 9, day, hour - 7, minute) // 12 October 2026 is a Monday.
let held: Held, box: Box
beforeAll(async () => { held = await sample({ now: at(14, 9), pictures: AT, house: { lang: 'en' } }) as Held; box = new Box(memorySource(), held) }, 60_000)
function here<T>(now: number, run: () => T, { lang = 'en', places, house = {} }: { lang?: Lang; places?: (was: Place[]) => Place[]; house?: object } = {}): T {
  const site = box.one('site', 'shop')!, was = site.shop!, set = { ...was, ...(places ? { places: places(was.places!) } : {}) } as Shopfront
  return inShop({ base: '/s', lang, langs: set.langs, area: 0, path: '', house: { ...box.one('house', 'house')!, ...house }, site, set, goods: goodsIn(box, set), seen: [], cart: [], later: [], now, zone: ZONE, once: 'test', pic: (ref: string) => ref || undefined } as never, run)
}
const WEEK = { days: [1, 2, 3, 4, 5, 6], from: '09:00', until: '18:00' }, said = (now: number, lang: Lang = 'en', hours: Place['hours'] = WEEK, house = {}) => here(now, () => openSaid(lang, hours), { lang, house })
const page = (now: number, more: Parameters<typeof here>[2] = {}) => here(now, () => paper(more.lang ?? 'en', sheetFor(more.lang ?? 'en', [], new URLSearchParams(), 'https://shop.example') as never, { at: 'https://shop.example', css: [], js: '' }), more)
const part = (html: string) => /<section[^>]*data-section="visit".*?<\/section>/s.exec(html)?.[0]

describe('whether its doors are open', () => {
  it('says until when, and else when one can come', () => {
    expect(said(at(14, 10))).toEqual({ open: true, said: 'Open now, until 18:00' }); expect(said(at(14, 7, 30))).toEqual({ open: false, said: 'Opens at 9:00' })
    expect(said(at(14, 18))).toEqual({ open: false, said: 'Opens Thursday at 9:00' }); expect(said(at(17, 19))).toEqual({ open: false, said: 'Opens Monday at 9:00' })
    expect(said(at(14, 10), 'vi')!.said).toBe('Đang mở cửa, đến 18:00'); expect(said(at(17, 19), 'vi')!.said).toBe('Mở cửa Thứ Hai lúc 9:00')
  })
  it('knows a bar that closes after midnight, and a day the whole house is shut', () => {
    expect(said(at(15, 1), 'en', { days: [3], from: '17:30', until: '02:00' })).toEqual({ open: true, said: 'Open now, until 2:00' })
    expect(said(at(14, 10), 'en', WEEK, { hours: { days: [1, 2, 3, 4, 5], from: '09:00', until: '18:00', soon: 60, other: { '2026-10-14': null } } })).toEqual({ open: false, said: 'Opens Thursday at 9:00' })
  })
  it('says nothing where nobody said when it is open', () => { expect(said(at(14, 10), 'en', { ...WEEK, days: [] })).toBeNull(); expect(here(at(14, 10), () => openSaid('en', undefined))).toBeNull() })
})

describe('on the first page', () => {
  it('shows each shop with its front, its opening, its number and the way, and never the store behind', () => {
    const html = part(page(at(14, 10)))!; expect(html.match(/sh-visit-card/g)).toHaveLength(2); expect(html).toContain('Mill Lane shop'); expect(html).toContain('21 Quayside'); expect(html).not.toContain('Foundry Yard')
    expect(html.match(/Open now, until 18:00/g)).toHaveLength(2); expect(html.match(/href="tel:/g)).toHaveLength(2); expect(html.match(/google\.com\/maps/g)).toHaveLength(2)
  }, 60_000)
  it('stands in the light of the hour', () => {
    const first = (now: number) => here(now, () => visitsOf('en').map((one) => one.pictures[0]!.includes('evening'))); expect(first(at(14, 10))).toEqual([false, false]); expect(first(at(14, 18))).toEqual([true, true]); expect(first(at(14, 5))).toEqual([true, true])
  })
  it('is not there without a photo, and shows one photo where there is only one', () => {
    expect(part(page(at(14, 10), { places: (all) => all.map(({ picture: _a, pictureEvening: _b, ...one }) => one) }))).toBeUndefined()
    const html = part(page(at(14, 20), { places: (all) => all.map(({ pictureEvening: _b, ...one }) => one) }))!; expect(html).toContain('shop-mill-day'); expect(html).not.toContain('sh-front-other')
  }, 60_000)
})
