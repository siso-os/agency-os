import { expect, it } from 'vitest'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { matchBrands, matchShelves, search } from '../workspace/src/shop/list.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { shopHeld } from './shop-goods.ts'

const goods = goodsIn(new Box(memorySource(), shopHeld()))
function shelf(...names: string[]) {
  return { ...goods, products: names.map((name, i) => ({ ...goods.products[0]!, id: String(i), name, words: '', brand: null, variants: [] })) }
}

it('ranks literal matches before equivalent names, without changing the query or repeating products', () => {
  const rules = { en: { synonyms: 'Kettle, boiler, hot pot\nboiler, kettle' } }
  const items = shelf('Kettle', 'Boiler')
  expect(search(items, 'boiler', 'en', rules)).toEqual({ items: [items.products[1], items.products[0]], searchedAs: null })
  expect(search(items, 'hot pot', 'en', rules).items).toHaveLength(2)
  expect(search(items, 'hot pot', 'vi', rules).items).toHaveLength(0)
  expect(search(goods, 'BK-102').items[0]?.id).toBe('kettle-red')
})
it('recovers joined words, adjacent swaps and two mistakes in a long word', () => {
  const all = shelf('Air Fryer', 'Air Fry Er', 'Thermostat', 'Frying Pan')
  for (const q of ['airfryer', 'ari fryre']) expect(search(all, q).searchedAs).toBe('Air Fryer')
  expect(search(all, 'thermo stat').searchedAs).toBe('Thermostat')
  expect(search(all, 'thermostetx').searchedAs).toBe('Thermostat')
  expect(search(all, 'buy frying pan cheap').searchedAs).toBe('Frying Pan')
  expect(search(all, 'frying pan please', 'en', { en: { ignore: 'please' } }).searchedAs).toBe('Frying Pan')
  expect(search(shelf('Buy'), 'buy').searchedAs).toBeNull()
})
it('keeps a literal compound and prefers frequent spellings at equal distance', () => {
  expect(search(shelf('Air Fryer', 'Airfryer'), 'airfryer').searchedAs).toBeNull()
  expect(search(shelf('Car', 'Cat', 'Cat tree'), 'cap').searchedAs).toBe('Cat')
})
it('only decodes whole Vietnamese words and leaves model numbers alone', () => {
  const all = shelf('Nồi Điện', 'Kettle X200', 'KLF03', 'Đường', 'Nồi cơm')
  expect(search(all, 'nooif ddieenj', 'vi').searchedAs).toBe('Nồi Điện')
  expect(search(all, 'noi2 die6n5', 'vi').searchedAs).toBe('Nồi Điện')
  expect(search(all, 'dduwowngf', 'vi').searchedAs).toBe('Đường')
  expect(search(shelf('X201'), 'x202').items).toHaveLength(0)
  expect(search(shelf('Chair'), 'thair').items).toHaveLength(0)
  expect(search(shelf('Free Shipping'), 'freeshpping').items).toHaveLength(0)
  expect(search(all, 'noi2', 'en').items).toHaveLength(0)
  for (const q of ['noi2x', 'KLF04', 'kettle x201', 'x201', '___', '']) expect(search(all, q, 'vi').items, q).toHaveLength(0)
})

it('allows only an owner to change search aliases', () => {
  const box = new Box(memorySource(), shopHeld())
  box.put('person', { ...box.one('person', 'me')!, id: 'worker', access: 'member' })
  const was = box.one('site', 'shop')!
  const now = { ...was, shop: { ...was.shop, searchWords: { en: { synonyms: 'kettle,boiler' } } } }
  expect(mayWrite(box, 'me', { of: 'site', was, now })).toBe(true)
  expect(mayWrite(box, 'worker', { of: 'site', was, now })).not.toBe(true)
})

it('matches shelves and makers for live search suggestions', () => {
  expect(matchShelves(goods, 'lamp').map((g) => g.name)).toEqual(['Lamps'])
  expect(matchShelves(goods, '   ')).toEqual([])
  expect(matchBrands(goods, 'tid').map((b) => b.name)).toEqual(['Tide'])
  expect(matchBrands(goods, '')).toEqual([])
})
