// The front of the shop: a draft beside what is live, one press to put it live, one to put it back; and an agent that changes it as a draft.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Order, Site } from '../workspace/src/base/model.ts'
import { shopFront } from '../workspace/src/hands/front.ts'
import { opensUp } from '../workspace/src/hands/may.ts'
import { draftOf } from '../workspace/src/outside/sites.ts'
import { inkOf, paperOf } from '../workspace/src/print/papers.ts'
import { LOOKS } from '../workspace/src/shop-brand/looks.ts'
import { dayOf } from '../workspace/src/shop-desk/day.ts'
import { firstFront } from '../workspace/src/shop-desk/first.ts'
import { differs, goLive, isDraft, liveOf, nameOf, putBack, throwAway, work, wornNow, wornPart } from '../workspace/src/shop-desk/worn.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { shopHeld } from './shop-goods.ts'

const shopIn = (box: Box): Site => { const site = box.all('site').find((one) => one.kind === 'shop') ?? draftOf(box, 'shop'); if (!box.one('site', site.id)) box.put('site', site); return box.one('site', site.id)! }
const boxOf = () => { const box = new Box(memorySource(), shopHeld()); shopIn(box); return box }
const loud = (box: Box) => { const site = shopIn(box); return firstFront('loud', box.one('house', 'house')!, site.shop ?? {}, goodsIn(box)) }
const draft = (box: Box) => work(box, shopIn(box).id, (now) => ({ ...now, shop: wornPart(now.shop, { brand: { on: true, front: loud(box) } }) }))

describe('a draft of the front', () => {
  it('stands beside what is live, goes live whole, and can be put back', () => {
    const box = boxOf(), was = shopIn(box); draft(box)
    expect(liveOf(shopIn(box))).toEqual(liveOf(was)); expect(isDraft(shopIn(box))).toBe(true)
    expect(goLive(box, was.id, 5)).toBe(true); const live = shopIn(box); expect(live.shop?.brand?.on).toBe(true); expect(live.next).toBeUndefined(); expect(nameOf(liveOf(live), 'en')).toBe('Loud')
    expect(putBack(box, was.id, live.before![0]!.at, 6)).toBe(true); expect(shopIn(box).shop?.brand?.on ?? false).toBe(false); expect(nameOf(shopIn(box).before![0]!, 'vi')).toBe(LOOKS.loud.name.vi)
  })
  it('is none when it says what is live, and is gone when thrown away', () => {
    const box = boxOf(), { id } = shopIn(box); work(box, id, (now) => now); expect(shopIn(box).next).toBeUndefined()
    draft(box); throwAway(box, id); expect(isDraft(shopIn(box))).toBe(false); expect(goLive(box, id)).toBe(false)
  })
  it('leaves ways and money alone, and says in words what is new', () => {
    const box = boxOf(), site = shopIn(box); box.patch('site', site.id, { shop: { ...site.shop, hours: '9–5' } }); draft(box); box.patch('site', site.id, { shop: { ...shopIn(box).shop, hours: '8–4' } }); goLive(box, site.id)
    expect(shopIn(box).shop?.hours).toBe('8–4'); expect(differs(liveOf(site), liveOf(shopIn(box)), 'en')[0]).toContain('Loud')
  })
  it('begins with what the house said of itself, with the picture at the side of the words', () => { const box = boxOf(), front = loud(box); expect(front.name).toBe(box.one('house', 'house')!.name); expect(front.home[0]).toMatchObject({ kind: 'hero', on: true }); expect(front.home.some((one) => one.kind === 'said' || one.kind === 'numbers')).toBe(false) })
})
describe('an agent at the front', () => {
  it('writes a draft: the front, its words, a section in and out, and its place', () => {
    const box = boxOf(), { id } = shopIn(box), said = shopFront(box, { look: 'loud', title: 'Things that last', lang: 'en' }); expect(said).toContain('Written as a draft'); expect(shopIn(box).shop?.brand?.on ?? false).toBe(false)
    shopFront(box, { section: 'questions', title: 'Ask us', order: 2 }); shopFront(box, { section: 'range-1', on: false })
    const front = wornNow(box.one('site', id)!).shop.brand!.front; expect(front.home[1]).toMatchObject({ kind: 'questions', on: true }); expect(front.home.find((one) => one.id === 'range-1')!.on).toBe(false); expect(shopFront(box, {})).toContain('not shown: no items')
  })
  it('waits for a person before anything of it is live', () => {
    const box = boxOf(), first = shopIn(box); box.patch('site', first.id, { on: true }); const was = shopIn(box); shopFront(box, { look: 'neon' }); const next = shopIn(box); expect(opensUp({ of: 'site', was, now: next })).toBe(false)
    shopFront(box, { open: true }); expect(opensUp({ of: 'site', was: next, now: shopIn(box) })).toBe(true); expect(shopIn(box).shop?.brand?.front.look).toBe('neon')
  })
  it('changes the big shop too, and is told what it got wrong', () => {
    const box = boxOf(); shopFront(box, { title: 'Chào', lang: 'vi', section: 'deals', on: false }); const now = wornNow(shopIn(box)); expect(now.shop.title?.vi).toBe('Chào'); expect(now.shop.home?.find((one) => one.id === 'deals')?.off).toBe(true)
    expect(() => shopFront(box, { section: 'nothing' })).toThrow(/section is one of/); expect(() => shopFront(box, { look: 'pink-ish' })).toThrow(/look is/); shopFront(box, { look: 'loud' }); expect(() => shopFront(box, { section: 'play' })).toThrow(/section is one/)
  })
})
describe('beside it', () => {
  const now = Date.parse('2026-12-24T12:00:00Z'), order = (part: Partial<Order>): Order => ({ id: 'one', number: 'W1', who: 'Ana', currency: 'USD', state: 'confirmed', steps: [], lines: [{ id: 'l', words: 'Cup', count: 2, price: 500, tax: '0' }], by: 'me', at: now - 3_600_000, from: 'web', ...part })
  it('counts the orders of today from the web, and no other', () => {
    const day = dayOf([order({ id: 'a' }), order({ id: 'b', from: 'market' }), order({ id: 'c', at: now - 90_000_000 }), order({ id: 'd', state: 'cancelled' }), order({ id: 'e', at: now - 60_000 })], 'USD', 'UTC', now)
    expect(day.orders.map((each) => each.id)).toEqual(['e', 'a']); expect(day).toMatchObject({ sum: 2000, each: 1000, was: 1000, wait: 2 })
  })
  it('gives the papers of an order from the web the colour of the front, and leaves the others', () => {
    const box = boxOf(), house = box.one('house', 'house')!, ink = (id: string) => paperOf(box, { of: 'order', id, now })!.ink; box.put('order', order({})); box.put('order', order({ id: 'two', from: undefined })); draft(box); expect(ink('one')).toBe(inkOf(house))
    goLive(box, shopIn(box).id); expect(ink('one')).toBe(inkOf({ look: house.look, paper: { ink: LOOKS.loud.light.accent } })); expect(ink('two')).toBe(inkOf(house)); expect(ink('one')).not.toBe(ink('two'))
  })
})
describe('on the server', () => {
  let folder: string, os: Served
  beforeAll(async () => { folder = mkdtempSync(join(tmpdir(), 'os-draft-')); os = await serve({ keep: sqliteKeep(folder), first: shopHeld }) }); afterAll(async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) })
  it('shows nobody a draft, and everybody what went live', async () => {
    const get = async () => (await os.fetch(new Request('http://shop.test/s/'), '10.0.0.1')).text(), site = shopIn(os.box); os.box.patch('site', site.id, { on: true }); shopFront(os.box, { look: 'loud', title: 'Seen by nobody' })
    expect(await get()).not.toContain('Seen by nobody'); goLive(os.box, site.id); const page = await get(); expect(page).toContain('Seen by nobody'); expect(page).toContain('data-apart'); putBack(os.box, site.id, shopIn(os.box).before![0]!.at); expect(await get()).not.toContain('Seen by nobody')
  })
})
