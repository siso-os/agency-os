// origin: siso build. What a shopper means by a word, before a shop has written any words of its own: a colour and its shades, the other names
// of an everyday thing in English and in Vietnamese, and a price said in words. Pure. A name counts only where the shop has goods by it.
import { stripDiacritics } from '../base/fold.ts'

/** Words as they are written: small letters with their marks, a plural as one. `đèn` is a lamp and `đen` is black. */
export const spoken = (text: string): string[] => (text.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) ?? []).map((one) => (one.length > 3 && /[^s]s$/.test(one) ? one.slice(0, -1) : one))
const phrase = (text: string) => ` ${spoken(text).join(' ')} `

/** One colour as it is asked for, and after the arrow the shades it is sold by. A shade that is asked for is only itself. */
const COLOURS = `green, xanh lá, xanh lá cây > emerald, evergreen, forest, moss, olive, sage, mint, jade, fern, teal, xanh rêu, xanh ngọc
blue, xanh dương, xanh da trời > navy, marine, cobalt, azure, sky, denim, indigo, teal, turquoise, aqua, ocean, xanh biển, xanh navy
xanh > green, blue, emerald, evergreen, forest, sage, mint, navy, marine, teal, xanh
red, đỏ > crimson, scarlet, cherry, ruby, burgundy, wine, đỏ đô
brown, nâu > cognac, walnut, chestnut, chocolate, caramel, mocha, tan
yellow, vàng > mustard, lemon, saffron
gold, golden, vàng gold, ánh kim > brass
silver, bạc, inox > steel, chrome, nickel, stainless
grey, gray, xám, ghi > charcoal, slate, graphite, storm, pebble, smoke, pewter, taupe
white, trắng > ivory, whitewash, chalk, snow, pearl
cream, beige, kem, be > ivory, oat, sand, linen, natural
black, đen > onyx, ebony, jet
pink, hồng > blush, rose, salmon
orange, cam > terracotta, amber, rust, tangerine
purple, tím > lilac, plum, lavender, violet, aubergine
wooden, wood, gỗ > oak, walnut, ash, beech, teak, acacia, bamboo, pine`
/** One thing on a line, by all its names. */
const THINGS = `sofa, couch, settee, ghế sofa, sô pha, đi văng
armchair, lounge chair, club chair, ghế bành
chair, ghế
footstool, ottoman, pouf, stool, ghế đôn
table, bàn
desk, bàn làm việc
bed, giường
mattress, nệm, đệm
mirror, gương
rug, carpet, thảm
curtain, drape, rèm
cushion, pillow, gối
lamp, light, chandelier, pendant, đèn
shelf, shelves, bookcase, bookshelf, kệ, giá sách
wardrobe, closet, tủ quần áo
cabinet, cupboard, sideboard, tủ
chest of drawers, dresser, tủ ngăn kéo
vase, lọ hoa, bình hoa
blanket, throw, chăn, mền
coffee machine, coffee maker, espresso machine, espresso, máy pha cà phê, máy cà phê
coffee grinder, máy xay cà phê
kettle, ấm đun, ấm đun nước, ấm siêu tốc
toaster, máy nướng bánh mì, lò nướng bánh mì
blender, máy xay, máy xay sinh tố
juicer, máy ép, máy ép trái cây
mixer, máy trộn, máy đánh trứng
air fryer, nồi chiên, nồi chiên không dầu
rice cooker, nồi cơm, nồi cơm điện
pan, frying pan, skillet, chảo
pot, saucepan, casserole, dutch oven, nồi
knife, knives, dao
chopping board, cutting board, thớt
plate, đĩa
bowl, bát, tô
mug, cup, cốc, tách
cutlery, flatware, silverware
dinner set, dinnerware, crockery, tableware, bộ bát đĩa
hob, cooktop, stove, bếp
extractor, cooker hood, range hood, máy hút mùi
fridge, refrigerator, tủ lạnh
microwave, lò vi sóng
dishwasher, máy rửa bát, máy rửa chén
washing machine, washer, máy giặt
vacuum, vacuum cleaner, hoover, máy hút bụi
fan, quạt
tap, faucet, vòi
trousers, pants, quần
jumper, sweater, pullover, áo len
trainers, sneakers, giày thể thao
dress, váy, đầm
phone, mobile, smartphone, điện thoại
tv, television, tivi, ti vi`
const SMALL = new Set(spoken('a an the for with in of and or my to some màu cho cái chiếc bộ'))

/** One part of what is asked: a word as it stands, or every name it goes by. A colour stands on an option more often than in a name; a thing never
 *  does: `Espresso` is also a brown. */
export interface Need { said: string; names: string[]; is?: 'shade' | 'thing' }
const known = new Map<string, Need>(), learn = (said: string, need: Need) => { for (const one of said.includes(' ') ? [said, stripDiacritics(said)] : [said]) if (!known.has(one)) known.set(one, need) }
for (const line of COLOURS.split('\n')) { const [asked = '', held = ''] = line.split(' > '), all = asked.split(', '); for (const one of all) { const said = phrase(one).trim(); learn(said, { said, names: [...all, ...held.split(', ')].map(phrase), is: 'shade' }) } }
for (const line of THINGS.split('\n')) { const all = line.split(', '); for (const one of all) { const said = phrase(one).trim(); learn(said, { said, names: all.map(phrase), is: 'thing' }) } }

/** What is asked for, part by part, the longest name first. Nothing where no word of it is known here: then there is nothing to add to what was typed. */
export function needsIn(q: string): Need[] | null {
  const all = spoken(q), needs: Need[] = []; let any = false
  for (let i = 0; i < all.length;) {
    let many = Math.min(4, all.length - i); while (many > 0 && !known.has(all.slice(i, i + many).join(' '))) many--
    const need = known.get(all.slice(i, i + many).join(' '))
    if (many && need) { needs.push(need); any = true } else if (!SMALL.has(all[i]!)) needs.push({ said: all[i]!, names: [` ${all[i]} `] })
    i += Math.max(1, many)
  }
  return any ? needs : null
}
/** Whether a text, written as `held` writes it, has one of the names. */
export const has = (text: string, need: Need): boolean => need.names.some((one) => text.includes(one))
export const held = phrase
/** Whether a name says that this is what it is: at the end in English, `Light round chairs` are chairs, and at the beginning in Vietnamese. */
export const isA = (name: string, need: Need): boolean => {
  if (stripDiacritics(name) !== name) { const all = phrase(name); return need.names.some((one) => all.startsWith(one)) }
  const all = phrase(name.split(/[,(·]| (?:with|for|in|on|and|of) /i)[0]!); return need.names.some((one) => all.endsWith(one))
}

export interface Price { from?: number; to?: number }
const NUMBER = String.raw`[$€£₫]?\s*(\d[\d.,]*)\s*(k|nghìn|ngàn|nghin|ngan|triệu|trieu|tr)?(?![\p{L}\d])(?!\s*(?:cm|mm|m|km|ml|l|kg|g|w|kw|v|inch|inches|lít|lit|"|%))(?:\s*(?:usd|dollars?|euros?|pounds?|vnd|đồng|dong|đ|[$€£₫]))?`
const UNDER = new RegExp(String.raw`(?:^|\s)(?:under|below|less than|up to|cheaper than|no more than|at most|dưới|duoi|không quá|khong qua|tối đa|toi da)\s+${NUMBER}`, 'iu')
const OVER = new RegExp(String.raw`(?:^|\s)(?:over|above|more than|at least|trên|tren|ít nhất|it nhat)\s+${NUMBER}`, 'iu')
const worth = (n: string, times = '') => (/^\d{1,3}(?:[.,]\d{3})+$/.test(n) ? Number(n.replace(/[.,]/g, '')) : parseFloat(n.replace(',', '.'))) * (/^tr/i.test(times) ? 1_000_000 : times ? 1000 : 1)
/** A price that is said in words, in the smallest coin of the house, and what is asked for without it. "Under 60 cm" is no price. */
export function priceIn(q: string, digits: number): { rest: string; price: Price | null } {
  const price: Price = {}, coin = 10 ** digits; let rest = q.normalize('NFC')
  for (const [side, rule] of [['to', UNDER], ['from', OVER]] as const) { const hit = rule.exec(rest); if (hit) { price[side] = Math.round(worth(hit[1]!, hit[2]) * coin); rest = `${rest.slice(0, hit.index)} ${rest.slice(hit.index + hit[0].length)}` } }
  return price.from === undefined && price.to === undefined ? { rest: q, price: null } : { rest: rest.trim(), price }
}
export const within = (price: Price, one: number | null): boolean => one !== null && (price.to === undefined || one <= price.to) && (price.from === undefined || one >= price.from)
