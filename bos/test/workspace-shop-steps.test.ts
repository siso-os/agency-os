// origin: siso build. On a product's own page its room fills as somebody chooses: the thing by itself, with the two that stand nearest, or the whole room, each with its sum and one press.
import { beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { shop as sample } from '../workspace/src/sample/shop/open.ts'
import { goodsIn, type Goods } from '../workspace/src/shop/goods.ts'
import { inShop } from '../workspace/src/shop/lib/now.ts'
import { paper, sheetFor } from '../workspace/src/shop/page.tsx'
import { roomWith, stepsOf } from '../workspace/src/shop/room.ts'
import type { Scene, Shopfront } from '../workspace/src/shop/settings.ts'

const now = Date.UTC(2026, 9, 14, 9)
let held: Held, goods: Goods, set: Shopfront, scenes: Scene[], box: Box
beforeAll(async () => { held = await sample({ now, pictures: 'https://pictures.example/shop', house: { lang: 'en' } }) as Held; box = new Box(memorySource(), held); set = box.one('site', 'shop')!.shop!; goods = goodsIn(box, set); scenes = set.scenes! }, 60_000)

const stepsFor = (row: string) => { const { room, spot } = roomWith(goods, scenes, goods.of.get(row)!, row)!; return { room, spot, steps: stepsOf(room, spot).map((step) => step.map((one) => one.variant.id)) } }
function card(row: string) {
  const one = goods.of.get(row)!, path = ['products', one.slug, row], house = box.one('house', 'house')!, site = box.one('site', 'shop')!
  const page = inShop({ base: '/s', lang: 'en', langs: set.langs, area: 0, path: path.join('/'), house, site, set, goods, seen: [], cart: [], later: [], now, zone: 'UTC', once: 'test', pic: (ref: string) => ref || undefined } as never, () => paper('en', sheetFor('en', path, new URLSearchParams(), 'https://shop.example') as never, { at: 'https://shop.example', css: [], js: '' }))
  const parts = new Map([...page.matchAll(/<template data-option-parts="([^"]+)".*?<\/template>/gs)].map((each) => [each[1]!, each[0]])), cardIn = (html: string) => /<section data-section="in-room".*?<\/section>/s.exec(html)?.[0] ?? ''
  return { card: cardIn(page.replace(/<template.*?<\/template>/gs, '')), of: (id: string) => cardIn(parts.get(id) ?? '') }
}
const takes = (html: string) => [...html.matchAll(/<form [^>]*data-of="(\d)".*?<\/form>/gs)].map((form) => [...form[0].matchAll(/name="add" value="([^"]+)"/g)].map((one) => one[1]!))
const sums = (html: string) => [...html.matchAll(/class="rm-step">.*?<b>([^<]+)<\/b>/gs)].map((one) => Number(one[1]!.replace(/[^\d.]/g, '')))

describe('as much of the room as somebody chooses', () => {
  it('begins with the thing, adds the two that stand nearest, and ends with all there is', () => {
    const { room, steps } = stepsFor('low-sofa-cream'); expect(steps.map((one) => one.length)).toEqual([1, 3, room.n]); expect(room.n).toBeGreaterThan(3)
    for (const step of steps) { expect(step[0]).toBe('low-sofa-cream'); expect(new Set(step).size).toBe(step.length) }
    expect(steps[1]!.every((id) => steps[2]!.includes(id))).toBe(true); const near = room.spots.filter((one) => one.on && steps[1]!.includes(one.on.variant.id)).map((one) => one.spot.id); expect(near.sort()).toEqual(['rug', 'sofa', 'table'])
  })
  it('leaves out a step that adds nothing', () => {
    const { room, spot } = stepsFor('low-sofa-cream'), only = (n: number) => { const mine = room.spots.find((one) => one.spot.id === spot.id)!; return { spots: [mine, ...room.spots.filter((one) => one !== mine).slice(0, n - 1)] } }
    expect(stepsOf(only(1), spot).map((one) => one.length)).toEqual([1]); expect(stepsOf(only(2), spot).map((one) => one.length)).toEqual([1, 2]); expect(stepsOf(only(3), spot).map((one) => one.length)).toEqual([1, 3]); expect(stepsOf({ spots: [] }, spot)).toEqual([])
  })
  it('stands in the fullest set it belongs to, and in the fullest of all where it belongs to none', () => {
    const quiet = scenes.find((one) => one.id === 'living')!.sets!.find((one) => one.id === 'light')!; expect([...stepsFor('low-sofa-cream').steps.at(-1)!].sort()).toEqual(Object.values(quiet.with).sort())
    for (const scene of scenes) for (const spot of scene.spots) for (const { row, wide } of spot.things) { if (wide === undefined || !goods.of.get(row)) continue; const found = roomWith(goods, scenes, goods.of.get(row)!, row)!; expect([row, found.room.n >= 4]).toEqual([row, true]) }
  })
})

describe('on the page of a product', () => {
  it('puts exactly what the picture shows into the cart, for the sum it says', () => {
    for (const row of ['low-sofa-cream', 'lever-espresso-steel', 'five-globe-light-brass']) {
      const { steps } = stepsFor(row), { card: html } = card(row), price = (id: string) => goods.of.get(id)!.variants.find((one) => one.id === id)!.price!
      expect([row, takes(html)]).toEqual([row, steps]); expect([row, sums(html)]).toEqual([row, steps.map((step) => step.reduce((sum, id) => sum + price(id), 0) / 100)])
      // What the picture leaves out at a step is marked with the step it comes in at.
      const from = new Map([...html.matchAll(/data-stands="[^~"]+~([^"]+)"[^>]*>/g)].map((one) => [one[1]!, Number(/data-from="(\d)"/.exec(one[0])?.[1] ?? 0)])); expect(from.size).toBe(steps.at(-1)!.length); for (const [id, step] of from) expect([id, step]).toEqual([id, steps.findIndex((one) => one.includes(id))])
    }
  }, 60_000)
  it('follows the option: each colour with its own room, and none to choose where a colour has no picture there', () => {
    const kettle = goods.of.get('tall-kettle-evergreen')!, { of } = card('tall-kettle-evergreen'); for (const one of kettle.variants) expect([one.id, takes(of(one.id))[0]]).toEqual([one.id, [one.id]])
    const inRoom = new Set(scenes.flatMap((scene) => scene.spots.flatMap((spot) => spot.things.map((one) => one.row)))), sofa = goods.of.get('low-sofa-cream')!, other = sofa.variants.find((one) => !inRoom.has(one.id))!; expect(other).toBeDefined()
    const html = card('low-sofa-cream').of(other.id); expect(html).toContain('rm-near'); expect(html).not.toContain('data-steps'); expect(takes(html)).toEqual([])
  }, 60_000)
})
