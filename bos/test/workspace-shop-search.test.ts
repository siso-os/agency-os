import { expect, it } from 'vitest'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { matchBrands, matchShelves, search } from '../workspace/src/shop/list.ts'
import { needsIn, priceIn } from '../workspace/src/shop/meant.ts'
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

/** Goods with options: a name, what its options are called with what they cost, and what is written about it. */
const sold = (...all: [name: string, options: Record<string, number>, words?: string][]) => ({ ...goods, products: all.map(([name, options, words = '']) => ({
  ...goods.products[0]!, id: name, name, words, brand: null, variants: Object.entries(options).map(([label, price]) => ({ ...goods.products[0]!.variants[0]!, id: `${name}/${label}`, label, code: '', price })),
})) })
const HOME = sold(
  ['Leather club chair', { Cognac: 79_000, Black: 81_000 }, 'Beside a sofa it takes little room.'], ['Tufted three-seat sofa', { Emerald: 89_900, Mustard: 92_000 }], ['Low sofa', { Cream: 129_000 }],
  ['Stand mixer', { Evergreen: 32_900, Red: 32_900, Cream: 34_900 }], ['Lever machine for espresso', { Steel: 44_900 }, 'Makes coffee.'], ['Hall bench', { Espresso: 21_900 }], ['Light round chairs, pair', { White: 12_900 }], ['Globe lamp', { Brass: 14_900 }], ['Tall kettle', { Black: 8_900 }],
)
const asked = (q: string, digits = 2) => { const { items, searchedAs } = search(HOME, q, 'en', undefined, digits); return [items.map((one) => one.lead ?? one.id), searchedAs] }

it('finds a thing by the other names people have for it, in both languages', () => {
  for (const q of ['couch', 'settee', 'ghế sofa', 'sô pha']) expect(asked(q), q).toEqual([['Tufted three-seat sofa', 'Low sofa'], null])
  // Light chairs are chairs: what a thing is stands at the end of its name.
  for (const q of ['đèn', 'lamps', 'chandelier']) expect(asked(q), q).toEqual([['Globe lamp', 'Light round chairs, pair'], null])
  // Espresso is a machine here and a brown there.
  for (const q of ['coffee machine', 'máy pha cà phê']) expect(asked(q), q).toEqual([['Lever machine for espresso'], null])
  // The word in a description comes after the thing itself.
  expect(asked('sofa')).toEqual([['Tufted three-seat sofa', 'Low sofa', 'Leather club chair'], null])
})
it('knows the shades of a colour, and puts the option that was asked for in front', () => {
  for (const q of ['green sofa', 'sofa green', 'sofa màu xanh lá']) expect(asked(q), q).toEqual([['Tufted three-seat sofa'], null])
  expect(asked('yellow couch')).toEqual([['Tufted three-seat sofa/Mustard'], null]); expect(asked('red mixer')).toEqual([['Stand mixer/Red'], null])
  // `đen` is black and `đèn` is a lamp.
  expect(asked('đen')[0]).toEqual(['Leather club chair/Black', 'Tall kettle'])
  // Not in that colour: the things are shown, and it is said that the colour was left out.
  expect(asked('purple sofa')).toEqual([['Tufted three-seat sofa', 'Low sofa'], 'sofa'])
  // A whole word only: tufted is not red. A shade that is asked for is only itself.
  expect(asked('red')).toEqual([['Stand mixer/Red'], null]); expect(needsIn('emerald')).toBeNull(); expect(asked('emerald')).toEqual([['Tufted three-seat sofa'], null])
})
it('takes a price said in words, and says when nothing costs so little', () => {
  expect(asked('sofa under 1000')).toEqual([['Tufted three-seat sofa', 'Leather club chair'], null]); expect(asked('sofa over $1,000')).toEqual([['Low sofa'], null])
  expect(asked('under $100')).toEqual([['Tall kettle'], null]); expect(asked('mixer under 340')).toEqual([['Stand mixer'], null])
  expect(asked('sofa under 50')).toEqual([['Tufted three-seat sofa', 'Low sofa', 'Leather club chair'], 'sofa'])
  expect(priceIn('nồi dưới 5 triệu', 0)).toEqual({ rest: 'nồi', price: { to: 5_000_000 } }); expect(priceIn('chảo dưới 500k', 0)).toEqual({ rest: 'chảo', price: { to: 500_000 } }); expect(priceIn('ấm dưới 1.500.000 đ', 0).price).toEqual({ to: 1_500_000 })
  // A size is no price, and neither is a word that only begins like one.
  for (const q of ['table under 60 cm', 'shelf over 2m', 'under the bed', 'pan under 30cm']) expect(priceIn(q, 2), q).toEqual({ rest: q, price: null })
  // The number of a model is never left out.
  expect(asked('kettle x201')).toEqual([[], null])
})
