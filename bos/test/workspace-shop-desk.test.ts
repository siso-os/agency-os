// The page "Shop": what a change makes of the shop, and that the shop outside shows it and nothing half written.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { draftOf } from '../workspace/src/outside/sites.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { fills, firstOn, homeOf, linesOf, moved, newScene, patched, setShop, spotGone, thingFirst, thingGone, thingIn, wordsWith } from '../workspace/src/shop-desk/edit.ts'
import { roomOf } from '../workspace/src/shop/room.ts'
import { HOME, readShop, safeLink, type Shopfront } from '../workspace/src/shop/settings.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { shopHeld } from './shop-goods.ts'

const boxOf = () => new Box(memorySource(), shopHeld())
describe('its words', () => {
  it('changes one language and leaves the other', () => { expect(wordsWith({ en: 'Hi', vi: 'Chào' }, 'en', ' Hello ')).toEqual({ en: 'Hello', vi: 'Chào' }) })
  it('keeps nothing when nothing is said in any language', () => { expect(wordsWith({ en: 'Hi' }, 'en', '  ')).toBeUndefined(); expect(wordsWith({ en: 'Hi', vi: 'Chào' }, 'en', undefined)).toEqual({ vi: 'Chào' }) })
})
describe('its first page', () => {
  it('has every part once, those somebody put in order first', () => {
    expect(homeOf({}).map((one) => one.id)).toEqual([...HOME])
    const parts = homeOf({ home: [{ id: 'deals' }, { id: 'top', off: true }, { id: 'deals' }, { id: 'gone' as 'top' }] }); expect(parts.slice(0, 2)).toEqual([{ id: 'deals' }, { id: 'top', off: true }]); expect(parts.map((one) => one.id).sort()).toEqual([...HOME].sort())
  })
  it('moves a part one place, and no further than the ends', () => { const all = homeOf({}); expect(moved(all, 'seen', -1)[0]!.id).toBe('seen'); expect(moved(all, 'top', -1)).toEqual(all); expect(moved(all, all.at(-1)!.id, 1)).toEqual(all) })
  it('leaves no empty word behind', () => { expect(patched([{ id: 'a', off: true as true | undefined }], 'a', { off: undefined })).toEqual([{ id: 'a' }]) })
})
describe('a room', () => {
  const made = () => { let one = newScene({ en: 'A corner' }); for (const row of ['lamp', 'globe']) one = thingIn(one, 'lamp', { row, wide: 30 }); return thingIn(one, 'side', { row: 'kettle-green', wide: 20 }) }
  const box = boxOf(); for (const id of ['lamp', 'globe', 'kettle-green']) box.patch('row', id, { values: { ...box.one('row', id)!.values, photo: 'https://pictures.example/a.jpg' } })
  it('is shown once something stands in it, and only where something does', () => { const goods = goodsIn(box); expect(roomOf(goods, newScene({ en: 'Empty' }))).toBeNull(); expect(roomOf(goods, made())!.spots.map((one) => one.spot.id)).toEqual(['lamp', 'side']) })
  it('takes the same thing once, and puts another first', () => { const one = thingIn(made(), 'lamp', { row: 'lamp', wide: 50 }), at = (scene: typeof one) => scene.spots.find((each) => each.id === 'lamp')!; expect(at(one).things).toEqual([{ row: 'globe', wide: 30 }, { row: 'lamp', wide: 50 }]); expect(firstOn(one, at(one))).toBe('globe'); const next = thingFirst(one, 'lamp', 'lamp'); expect(firstOn(next, at(next))).toBe('lamp') })
  it('takes what goes out of the ready-made sets as well', () => {
    const one = { ...made(), sets: [{ id: 's', name: { en: 'Both' }, with: { lamp: 'lamp', side: 'kettle-green' } }] }; expect(thingGone(one, 'lamp', 'globe').sets![0]!.with).toEqual({ lamp: 'lamp', side: 'kettle-green' }); expect(thingGone(one, 'lamp', 'lamp').sets![0]!.with).toEqual({ side: 'kettle-green' }); expect(spotGone(one, 'side').sets![0]!.with).toEqual({ lamp: 'lamp' })
    const other = thingFirst(one, 'lamp', 'globe'); expect(firstOn(other, other.spots.find((each) => each.id === 'lamp')!)).toBe('globe')
  })
  it('finds a thing in the white of its photo', () => {
    const dots = new Uint8ClampedArray(10 * 10 * 4).fill(255); for (let y = 2; y < 6; y++) for (let x = 3; x < 8; x++) dots.set([90, 60, 40, 255], (y * 10 + x) * 4)
    expect(fills(dots, 10, 10)).toEqual([30, 20, 50, 40]); expect(fills(new Uint8ClampedArray(400).fill(255), 10, 10)).toBeNull(); expect(fills(new Uint8ClampedArray(400), 10, 10), 'nothing but glass').toBeNull()
  })
  it('names every choice of a thing', () => { expect(linesOf(goodsIn(boxOf())).filter((one) => one.product.id === 'kettle-red').map((one) => one.label)).toEqual(['Brook kettle, Red · 1 l', 'Brook kettle, Green · 1 l', 'Brook kettle, Green · 1.7 l']) })
})
describe('what people outside see of it', () => {
  it('has nothing half written, and no link that runs something', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', '//evil.example', 'https://a.example/"x', '', 'about']) expect(safeLink(bad), bad).toBe(false)
    for (const good of ['https://a.example/x', 'tel:+4420', 'mailto:a@b.example', '/o/x', '#places']) expect(safeLink(good), good).toBe(true)
    const shop: Shopfront = { ways: [{ id: 'a', name: {} }, { id: 'b', name: { vi: 'Giao' } }], links: [{ id: 'a', label: { en: 'Us' }, href: '' }, { id: 'b', label: { en: 'Us' }, href: 'javascript:x()' }], chats: [{ id: 'a', name: '', href: 'https://a.example' }], pays: ['delivery', 'transfer'] }, read = readShop(shop)
    expect(read.ways!.map((one) => one.id)).toEqual(['b']); expect(read.links).toEqual([]); expect(read.chats).toEqual([]); expect(read.pays, 'nobody can transfer to nowhere').toEqual(['delivery']); expect(readShop({ ...shop, bank: 'Bank 1' }).pays).toEqual(['delivery', 'transfer']); expect(readShop(undefined)).toEqual({})
  })
  it('adds to the newest shop, not to the one a screen still holds', () => { const box = boxOf(), site = box.all('site').find((one) => one.kind === 'shop') ?? draftOf(box, 'shop'); setShop(box, site, { hours: '9–5' }); setShop(box, site, { closes: 12 }); expect(box.one('site', site.id)!.shop).toMatchObject({ hours: '9–5', closes: 12 }); setShop(box, site, { hours: undefined }); expect(box.one('site', site.id)!.shop).not.toHaveProperty('hours') })
  let folder: string, os: Served
  beforeEach(async () => { folder = mkdtempSync(join(tmpdir(), 'os-shop-')); os = await serve({ keep: sqliteKeep(folder), first: shopHeld }) })
  afterEach(async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) })
  it('stands in the shop at once, and is gone when the shop is shut', async () => {
    const get = async () => { const answer = await os.fetch(new Request('http://shop.test/s/'), '10.0.0.1'); return { status: answer.status, text: await answer.text() } }, site = os.box.all('site').find((one) => one.kind === 'shop')!
    setShop(os.box, site, { title: { en: 'Kettles <for> all' }, home: [{ id: 'groups' }] }); expect((await get()).text).toContain('Kettles &lt;for&gt; all')
    os.box.patch('site', site.id, { on: false }); expect((await get()).status).toBe(404)
  })
})
