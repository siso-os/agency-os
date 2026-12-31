// origin: a partner shop's drawn bottles, made general: a thing without a photograph is shown as what it is, a bottle, a book, a coat, in the colours of the shop. Which one it is
// is read from its name and its group, in both languages. A drawing never passes for a photograph: it is flat, and has the thing's own first letters on it. Pure.
import { fold } from '../base/fold.ts'

export const SHAPE_IDS = ['bottle', 'jar', 'box', 'pack', 'bag', 'garment', 'book', 'cup', 'lamp'] as const
export type ShapeId = (typeof SHAPE_IDS)[number]
const CUES: Record<ShapeId, string> = {
  box: 'box, set, kit, parcel, hamper, hộp, bộ, thùng, set quà',
  cup: 'mug, cup, tumbler, glass, glasses, teapot, bowl, espresso, latte, cappuccino, flat white, cốc, ly, tách, chén, bát, ấm trà',
  book: 'book, books, notebook, diary, journal, novel, planner, magazine, sách, sổ, vở, truyện, tạp chí, nhật ký',
  garment: 'overcoat, raincoat, socks, hat, gloves, shirt, tee, t shirt, jumper, sweater, coat, jacket, dress, hoodie, cardigan, blouse, vest, trousers, jeans, shorts, skirt, scarf, robe, apron, clothing, clothes, áo, quần, váy, đầm, khăn, quần áo, tạp dề',
  lamp: 'lamp, lamps, light, lantern, đèn',
  bag: 'tote, bag, bags, rucksack, backpack, purse, handbag, shopper, basket, túi, ba lô, giỏ, ví',
  pack: 'cookie, biscuit, beans, coffee, tea, flour, rice, granola, crisps, snack, seeds, sachet, pouch, sugar, pasta, bánh quy, hạt, trà, chè, bột, gạo, mì, cà phê, đường',
  jar: 'jar, jam, honey, candle, cream, balm, butter, pickle, pickles, chutney, spice, sauce, powder, lọ, hũ, mứt, mật ong, nến, kem, gia vị, sốt',
  bottle: 'bottle, bottles, flask, wine, whisky, gin, beer, oil, vinegar, juice, water, lemonade, shampoo, soap, serum, lotion, perfume, vase, jug, kettle, chai, bình, rượu, bia, dầu, giấm, nước, nước hoa, dầu gội, lọ hoa, ấm',
}
const words = (text: string) => ` ${fold(text).replace(/[^a-z0-9]+/g, ' ').trim()} `
// "bags" and "bag" are one word; the longest cue is asked first, so a "tea cup" is a cup and a "water bottle" a bottle.
const LIST = Object.entries(CUES).flatMap(([id, all]) => all.split(',').map((one) => ({ id: id as ShapeId, cue: words(one) })))
/** What a name ends in is what it is ("tea towel box"); in Vietnamese it is what it begins with ("túi vải trà"). */
function shapeIn(text: string, first: boolean): ShapeId | undefined {
  const all = words(text), seen = LIST.flatMap(({ id, cue }) => [cue, `${cue.trimEnd()}s `].flatMap((one) => { const at = first ? all.indexOf(one) : all.lastIndexOf(one); return at < 0 ? [] : [{ id, at, long: one.length }] }))
  return seen.sort((a, z) => (first ? a.at - z.at : z.at + z.long - a.at - a.long) || z.long - a.long)[0]?.id
}
const VIET = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i
/** Its name says it first, then the shelf it stands on. What nobody can tell comes in a box. */
export function shapeOf({ name, group = '' }: { name: string; group?: string }): ShapeId {
  // What stands behind the first comma or bracket is its size and its colour.
  const own = name.split(/[,(]/)[0]!; return shapeIn(own, VIET.test(own)) ?? shapeIn(name, VIET.test(name)) ?? shapeIn(group, VIET.test(group)) ?? 'box'
}
const SMALL = new Set(['of', 'the', 'and', 'for', 'with', 'a', 'an', 'to', 'in', 'no'])
/** One or two letters somebody knows it by. */
export function lettersOf(name: string): string {
  const all = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean), some = all.filter((one) => !SMALL.has(one.toLowerCase())), use = some.length ? some : all
  return use.length ? [...use.slice(0, 2)].map((one) => [...one][0]!).join('').toLocaleUpperCase() : '?'
}
/** How strong its colour is, so that a shelf of drawings is not one drawing many times over. */
const TINTS = [100, 78, 60, 88, 46] as const
export const tintFor = (id: string): number => { let n = 7; for (const one of id) n = (n * 31 + one.codePointAt(0)!) >>> 0; return TINTS[n % TINTS.length]! }

/** `a` its body, `b` the side the light does not reach, `c` its label. Each stands on the same line, 106 below the top. */
export const DRAWN: Record<ShapeId, { a: string; b: string; c?: string; /** Drawn as a line: a handle. */ line?: string; /** The middle of its letters, and how large they are. */ at: [x: number, y: number, size: number] }> = {
  bottle: { a: 'M50 14h20v20c0 9 14 13 14 28v38a6 6 0 0 1-6 6H42a6 6 0 0 1-6-6V62c0-15 14-19 14-28z', b: 'M48 8h24v12H48zM63 20h7v14c0 9 14 13 14 28v38a6 6 0 0 1-6 6h-8a6 6 0 0 0 6-6V62c0-15-13-19-13-28z', c: 'M36 66h48v24H36z', at: [60, 83, 14] },
  jar: { a: 'M36 32h48a6 6 0 0 1 6 6v58a10 10 0 0 1-10 10H40a10 10 0 0 1-10-10V38a6 6 0 0 1 6-6z', b: 'M33 18h54v16H33zM80 34h4a6 6 0 0 1 6 4v58a10 10 0 0 1-10 10h-8a10 10 0 0 0 8-10z', c: 'M30 54h60v28H30z', at: [60, 74, 17] },
  box: { a: 'M24 44h72v62H24z', b: 'M20 30h80v16H20zM84 46h12v60H84z', c: 'M40 60h32v28H40z', at: [56, 79, 14] },
  pack: { a: 'M32 28h56l6 72a6 6 0 0 1-6 6H32a6 6 0 0 1-6-6z', b: 'M32 14h56v14H32zM80 28h8l6 72a6 6 0 0 1-6 6h-8a6 6 0 0 0 6-6z', c: 'M42 50h36v32H42z', at: [60, 71, 15] },
  bag: { a: 'M28 42h64l6 58a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6z', b: 'M84 42h8l6 58a6 6 0 0 1-6 6h-9a6 6 0 0 0 6-6z', line: 'M44 54V32a16 16 0 0 1 32 0v22', at: [59, 85, 20] },
  garment: { a: 'M45 18c4 9 26 9 30 0l27 13-10 25-12-6v52a4 4 0 0 1-4 4H44a4 4 0 0 1-4-4V50l-12 6-10-25z', b: 'M45 18c4 9 26 9 30 0l5 2c-6 13-34 13-40 0zM73 44l7 6v52a4 4 0 0 1-4 4h-6a4 4 0 0 0 4-4z', at: [57, 66, 14] },
  book: { a: 'M34 14h52a4 4 0 0 1 4 4v82H34z', b: 'M34 14a6 6 0 0 0-6 6v80a6 6 0 0 0 6 6h56v-6H38V14z', c: 'M48 30h32v26H48z', at: [64, 48, 14] },
  cup: { a: 'M28 42h56v34a24 24 0 0 1-24 24h-8a24 24 0 0 1-24-24z', b: 'M74 42h10v34a24 24 0 0 1-24 24h-6a24 24 0 0 0 20-24zM22 100h68v6H22z', line: 'M84 52h4a12 12 0 0 1 0 24h-4', at: [51, 76, 16] },
  lamp: { a: 'M44 16h32l18 44H26z', b: 'M67 16h9l18 44H80zM57 60h6v38h-6zM40 98h40v8H40z', at: [57, 47, 13] },
}
