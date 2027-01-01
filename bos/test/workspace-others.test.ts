// @vitest-environment jsdom
// What others ask for the same thing: only what is the same down to every choice counts, only while it is news, and what is not sure waits for a person.
import { beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Person, Rival } from '../workspace/src/base/model.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { bringPrice, judge, pageOf, sayRival, sayRivals, shelfOf, shopOf, sideOfGap, standOf } from '../workspace/src/goods-stalls/others.ts'

beforeEach(() => { setLocale('en') })
const DAY = 86_400_000, NOW = Date.UTC(2026, 5, 1, 12)
const shop = () => {
  const held = bare({ name: 'Shop', currency: 'EUR' }) as Held, fields = [['name', 'text'], ['price', 'money'], ['code', 'text'], ['brand', 'text'], ['family', 'text'], ['colour', 'text'], ['size', 'text']] as const
  const row = (id: string, name: string, price: number, code: string, colour = '', size = '') => ({ id, table: 'goods', order: 1, by: 'me', at: 1, made: 1, values: { name, price, code, brand: 'Fernhill', ...(colour ? { family: 'pan', colour } : {}), size } })
  return new Box(memorySource(), { ...held, table: [{ id: 'goods', name: 'Goods', one: 'Good', icon: 'Package', order: 1, views: [], by: 'me', at: 0, fields: fields.map(([id, type]) => ({ id, name: id[0]!.toUpperCase() + id.slice(1), type })), sell: { price: 'price', code: 'code', brand: 'brand', family: 'family', options: ['colour'], facts: ['size'] } }], row: [row('pan', 'Fernhill FH240 pan 14 cm', 108, 'FH240', 'Red', '14 cm'), row('pan-b', 'Fernhill FH240 pan 14 cm, blue', 108, 'FH240', 'Blue', '14 cm'), row('pot', 'Fernhill QT900 pot 18/10 steel 20 cm', 50, 'QT900', '', '20 cm')] } as Held)
}
const thing = (box: Box, id: string) => thingsOf(box).find((one) => one.id === id)!
const fit = (id: string, title: string, code = '') => { const box = shop(); return judge(shelfOf(box), thing(box, id), { title, code }) }
const BOT = { id: 'bot', name: 'Bot', role: '', team: '', email: '', access: 'member', agent: true, boss: 'me', limits: undefined } as unknown as Person
const stand = (box: Box, id: string, now = NOW) => standOf(shelfOf(box), thing(box, id), box.all('rival').filter((one) => one.row === id), now)

describe('is it the same', () => {
  it.each<[string, string, string, string]>([
    ['its code, its size and its colour', 'pan', 'Fernhill FH240 frying pan red 14 cm', 'same'], ['a size written together and in other units', 'pan', 'Fernhill FH240 pan red 14CM', 'same'], ['in millimetres', 'pan', 'Fernhill FH240 pan red 140 mm', 'same'],
    ['one code on another size', 'pan', 'Fernhill FH240 pan red 16 cm', 'other'], ['one code in another colour', 'pan', 'Fernhill FH240 pan blue 14 cm', 'other'], ['another code', 'pan', 'Fernhill FH260 pan red 14 cm', 'other'], ['a maker nobody here knows', 'pan', 'Otherby FH240 pan red 14 cm', 'ask'],
    ['no colour said', 'pan', 'Fernhill FH240 pan 14 cm', 'ask'], ['no size said', 'pan', 'Fernhill FH240 pan red', 'ask'], ['no code at all', 'pan', 'Fernhill pan red 14 cm', 'ask'], ['steel of 18/10 is no code', 'pot', 'Fernhill QT900 pot 18/10 steel 20 cm', 'same'],
  ])('%s', (_, id, title, is) => { expect(fit(id, title).fit).toBe(is) })
  it('says what differs, and what they do not say', () => { expect(fit('pan', 'Fernhill FH240 pan red 16 cm').points.map((one) => [one.fact, one.theirs, one.ours])).toEqual([['length', ['160'], ['140']]]); expect(fit('pan', 'Fernhill FH240 pan 14 cm').unsaid).toEqual(['Red']) })
  it('what a person said holds, whatever it is called', () => { const box = shop(); expect(judge(shelfOf(box), thing(box, 'pan'), { title: 'Fernhill FH240 pan red 16 cm', said: { same: true, by: 'me', at: 1 } }).fit).toBe('same') })
})
describe('where we stand', () => {
  const SAME = 'Fernhill FH240 pan red 14 cm'
  it('we are 8 % above the cheapest', () => { const box = shop(); bringPrice(box, 'pan', { shop: 'A', title: SAME, cents: 100_00, currency: 'EUR' }, NOW); bringPrice(box, 'pan', { shop: 'B', title: SAME, cents: 120_00, currency: 'EUR' }, NOW); const now = stand(box, 'pan'); expect([now.gap, now.cheapest!.one.shop, now.count.map((one) => one.vs)]).toEqual([800, 'A', [-741, 1111]]); expect(sideOfGap(now.gap!)).toBe('above') })
  it('we are the cheapest, or as cheap', () => { const box = shop(); bringPrice(box, 'pan', { shop: 'A', title: SAME, cents: 120_00, currency: 'EUR' }, NOW); expect(sideOfGap(stand(box, 'pan').gap!)).toBe('under'); bringPrice(box, 'pan', { shop: 'A', title: SAME, cents: 108_20, currency: 'EUR' }, NOW + 1); expect(sideOfGap(stand(box, 'pan').gap!)).toBe('level') })
  it('one that is not surely the same is in no figure until somebody says so', () => { const box = shop(), one = bringPrice(box, 'pan', { shop: 'A', title: 'Fernhill FH240 pan 14 cm', cents: 90_00, currency: 'EUR' }, NOW); expect(stand(box, 'pan')).toMatchObject({ count: [], asks: [{ one: { id: one.id } }] }); expect(stand(box, 'pan').gap).toBeUndefined(); sayRival(box, one.id, true); expect(stand(box, 'pan').gap).toBe(2000); sayRival(box, one.id, false); expect(stand(box, 'pan')).toMatchObject({ count: [], asks: [] }) })
  it.each<[string, Partial<{ cents: number; currency: string }>, number, string]>([['an old one', { cents: 90_00 }, NOW - 15 * DAY, 'old'], ['one they have none of', {}, NOW, 'gone'], ['one in other money', { cents: 90_00, currency: 'USD' }, NOW, 'money'], ['one that is far off', { cents: 9_00 }, NOW, 'far']])('%s says nothing', (_, seen, at, quiet) => { const box = shop(); bringPrice(box, 'pan', { shop: 'A', title: SAME, currency: 'EUR', ...seen }, at); expect(stand(box, 'pan').all[0]!.quiet).toBe(quiet); expect(stand(box, 'pan').count).toEqual([]) })
  it('the price of the next day goes behind the one before, for the same page and the same shop', () => { const box = shop(), url = 'https://a.example/pan'; bringPrice(box, 'pan', { url, title: SAME, cents: 100_00, currency: 'EUR' }, NOW - DAY); bringPrice(box, 'pan', { url, cents: 95_00, currency: 'EUR' }, NOW); const all = box.all('rival'); expect(all.map((one) => [one.shop, one.seen.map((each) => each.cents)])).toEqual([['a.example', [100_00, 95_00]]]); expect(stand(box, 'pan').all[0]!.before).toBe(100_00) })
  it('a page that is called something else since is looked at again', () => { const box = shop(); bringPrice(box, 'pan', { shop: 'A', title: 'x', cents: 100_00, currency: 'EUR', same: true }, NOW); bringPrice(box, 'pan', { shop: 'A', title: 'Fernhill FH240 pan red 16 cm', cents: 90_00, currency: 'EUR' }, NOW + 1); expect(stand(box, 'pan', NOW + 1).count).toEqual([]) })
  it('only a page on the web is one', () => { expect(['javascript:alert(1)', 'a.example/x', 'https://www.a.example/', 'words', '', 'file:///etc'].map(pageOf)).toEqual([undefined, 'https://a.example/x', 'https://www.a.example/', undefined, undefined, undefined]); expect(shopOf('https://www.a.example/x')).toBe('a.example') })
})
describe('an agent brings it', () => {
  const open = () => { const box = shop(); box.put('person', BOT); return box }, bring = (box: Box, more: Record<string, unknown> = {}) => act(box, 'bot', 'others', { product: 'row/pan', url: 'https://a.example/p/1', name: 'Fernhill FH240 pan red 14 cm', price: 100, ...more })
  it('says at once whether it counts, and how we stand', () => {
    const box = open(), one = bring(box); expect(one.wrong, one.text).toBeFalsy(); expect(one.text).toContain('it is the same'); expect(one.text).toContain('we are 8.0% above'); expect(box.all('rival')).toHaveLength(1)
    const other = bring(box, { url: 'https://b.example/p/1', name: 'Fernhill FH240 pan red 16 cm', price: 50 }); expect(other.text).toContain('something else'); expect(other.text).toContain('160 there, 140 here'); expect(other.text).toContain('we are 8.0% above'); expect(bring(box, { url: 'https://c.example/1', name: 'Fernhill FH240 pan 14 cm', price: 50 }).text).toContain('until a person says')
  })
  it.each([[{ url: 'nowhere' }, 'url:'], [{ name: ' ' }, 'name:'], [{ price: 0 }, 'price:'], [{ price: -4 }, 'price:'], [{ product: 'row/none' }, '']])('turns away %j', (more, says) => { const box = open(), said = bring(box, more); expect(said.wrong).toBeTruthy(); expect(said.text).toContain(says); expect(box.all('rival')).toHaveLength(0) })
  it('and never says itself that it is the same, nor writes in the name of another, nor changes what was seen', () => {
    const box = open(), one: Rival = { id: 'r', row: 'pan', shop: 'A', seen: [{ cents: 1, currency: 'EUR', at: 1, by: 'me' }], by: 'me', at: 1 }, may = (who: string, was: Rival | null, now: Rival | null) => mayWrite(box, who, { of: 'rival', was, now }) === true
    expect(may('bot', one, { ...one, said: { same: true, by: 'bot', at: 2 } })).toBe(false); expect(may('me', one, { ...one, said: { same: true, by: 'me', at: 2 } })).toBe(true); expect(may('me', one, { ...one, said: { same: true, by: 'bot', at: 2 } })).toBe(false)
    expect(may('bot', one, { ...one, seen: [...one.seen, { cents: 2, currency: 'EUR', at: 2, by: 'bot' }] })).toBe(true); expect(may('bot', one, { ...one, seen: [...one.seen, { cents: 2, currency: 'EUR', at: 2, by: 'me' }] })).toBe(false); expect(may('bot', one, { ...one, seen: [{ cents: 9, currency: 'EUR', at: 1, by: 'me' }] })).toBe(false); expect(may('me', one, { ...one, seen: [] })).toBe(false); expect(may('bot', one, null)).toBe(false); expect(may('me', one, null)).toBe(true)
  })
})

describe('bulk competitor match decisions', () => {
  it('marks 158 waiting matches at once and undoes them without overwriting newer edits', () => {
    const box = shop()
    const ids = Array.from({ length: 158 }, (_, i) =>
      bringPrice(box, 'pan', { shop: `Shop ${i + 1}`, title: 'Fernhill FH240 pan 14 cm', cents: 95_00 + i, currency: 'EUR' }, NOW).id,
    )
    expect(stand(box, 'pan').asks).toHaveLength(158)

    const res = sayRivals(box, ids, true, NOW + 10)
    expect(res.changed).toBe(158)
    expect(stand(box, 'pan').asks).toHaveLength(0)
    expect(stand(box, 'pan').count).toHaveLength(158)

    // Re-applying the same decision changes nothing
    expect(sayRivals(box, ids, true, NOW + 20).changed).toBe(0)

    // One row edited later by another timestamp stays as changed during undo
    box.patch('rival', ids[0]!, { said: { same: false, by: 'me', at: NOW + 99 } })
    const restored = res.undo()
    expect(restored).toBe(157)
    expect(box.one('rival', ids[0]!)?.said).toEqual({ same: false, by: 'me', at: NOW + 99 })
    expect(box.one('rival', ids[1]!)?.said).toBeUndefined()
    expect(stand(box, 'pan').asks).toHaveLength(157)
  })
})
