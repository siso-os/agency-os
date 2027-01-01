// origin: siso build. How the made-up shop is found: twelve words with a year behind them, a guide with things in it, two old addresses that still bring people,
// and what buyers said. Three pages wait to be put right. Laid over the year; no sum of it changes.
import type { Doc, Heading, Held, Lang, Leaf, Moved, Order, Phrase, PhraseStand, Row } from '../../base/model.ts'
import { write, type Block } from '../../docs/write.ts'
import { worldOf } from '../../base/browser.ts'
import { thingOf } from '../../found/heard.ts'
import { pagesIn, standIn, thingPath } from '../../found/pages.ts'
import { TABLE } from './goods.ts'
import { say, type Both } from './words.ts'
import { dayOf, dice, midnight } from './year.ts'

/** What people type, the start of the thing it is for (or its shelf), and the places it had: a year ago, half a year ago, now. Nothing: not among the first hundred. */
const TYPED: [words: Both, page: string, went: [number | undefined, number | undefined, number]][] = [
  [['green velvet sofa', 'sofa nhung xanh'], 'tufted-sofa', [24, 11, 3.2]], [['woven pendant light', 'đèn thả đan mây'], 'woven-pendant', [18, 9, 2.4]], [['globe floor lamp', 'đèn cây cầu tròn'], 'globe-floor-lamp', [31, 14, 6.1]], [['reading lamp wood', 'đèn đọc sách gỗ'], 'task-lamp', [12, 8, 4.8]],
  [['three seat sofa', 'sofa ba chỗ'], 'c:products.living', [46, 32, 21]], [['table lamps', 'đèn bàn'], 'c:products.light', [22, 19, 12.6]], [['round rug', 'thảm tròn'], 'c:products.rugs', [28, 16, 9.3]], [['garden sofa', 'sofa ngoài trời'], 'garden-sofa', [15, 5, 13.4]],
  [['salad bowl with servers', 'tô trộn salad kèm muỗng nĩa'], 'salad-bowl', [undefined, 26, 7.5]], [['how to choose a lamp', 'cách chọn đèn'], 'r:lamps', [undefined, undefined, 17.8]], [['marble table lamp', 'đèn bàn đá cẩm thạch'], 'globe-table-lamp', [9, 6, 5.4]], [['balcony table and chairs', 'bàn ghế ban công'], 'bistro-set', [8, 4, 11.2]],
]
const GUIDE: Both = [`Three lamps make a room. One you see it by, one you read by, and one that is there because it is nice to look at.
## Over the table
Hang it low: about as far above the table as your arm is long from hand to elbow. Then nobody looks into the bulb, and the food looks good.
{hang}
## Beside the sofa
A lamp you read by stands a little behind you, on the side of the book. {reads} bends to where you need it.
{floor}
## On its own
Put a small one where nothing else is: on a shelf, by the door, in the corner you walk past.
{small}
## Which bulb
[ ] Warm white, 2700 K, for rooms you sit in
[ ] 400 lumen are enough to eat by, 800 to read by
[ ] Look on the lamp for the most it takes`, `Ba chiếc đèn làm nên một căn phòng. Một chiếc để nhìn rõ, một chiếc để đọc, và một chiếc chỉ vì nó đẹp.
## Trên bàn ăn
Treo thấp: cách mặt bàn chừng một khuỷu tay. Như vậy không ai bị chói mắt, và món ăn trông ngon hơn.
{hang}
## Cạnh sofa
Đèn đọc sách đứng hơi lùi sau lưng, về phía tay cầm sách. {reads} xoay được đúng chỗ bạn cần.
{floor}
## Đứng một mình
Đặt một chiếc nhỏ ở nơi còn trống: trên kệ, cạnh cửa, ở góc bạn hay đi ngang.
{small}
## Chọn bóng nào
[ ] Ánh sáng vàng ấm, 2700 K, cho phòng để ngồi chơi
[ ] 400 lumen là đủ để ăn, 800 để đọc
[ ] Xem trên đèn ghi tối đa bao nhiêu`]
/** Buyers who wrote nothing at first wrote this. The last one waits. */
const MORE: Both[] = [['Heavier than I thought, in a good way.', 'Nặng tay hơn mình nghĩ, mà thích.'], ['Easy to put up. The light is warm.', 'Lắp dễ. Ánh sáng ấm.']], SORRY: Both = ['We are sorry. A new one went out the same day, and the broken one was fetched.', 'Chúng tôi xin lỗi. Chiếc mới đã được gửi ngay trong ngày, và chiếc hỏng đã được lấy về.'], COLOUR: Both = ['Thank you for telling us. The pictures were taken again in daylight.', 'Cảm ơn bạn đã cho biết. Chúng tôi đã chụp lại ảnh dưới ánh sáng ban ngày.']

export function foundOf(held: Held, { now, lang }: { now: number; lang: Lang }): Pick<Held, 'phrase' | 'moved' | 'leaf' | 'doc' | 'order' | 'heading'> {
  const rows = (held.row ?? []).filter((one) => one.table === TABLE && !one.bin && one.values.online === true), like = (start: string): Row | undefined => rows.find((one) => one.id.startsWith(start)), day = (back: number) => dayOf(midnight(now, -back)), by = 'suki', roll = dice(4711)
  const named = (...starts: string[]) => starts.flatMap((start) => { const row = like(start); return row ? [`@[row:${row.id}]`] : [] }).join(', '), fill = (text: string) => text.replace('{hang}', named('woven-pendant', 'concrete-pendant')).replace('{reads}', named('clerk-lamp')).replace('{floor}', named('globe-floor-lamp', 'task-lamp')).replace('{small}', named('striped-lamp', 'pineapple-lamp', 'glass-lamp')).replaceAll('[ ]', '-')
  const picture = like('globe-floor-lamp')?.values.picture, shot = [picture].flat()[0], made = midnight(now, -61) + 10 * 3_600_000
  const lines = write(fill(say(lang, GUIDE)))
  const body: Block[] = typeof shot === 'string' && shot ? [...lines.slice(0, 1), { id: `guide-shot-${lang}`, type: 'image', props: { url: shot, name: 'IMG_4127.jpg' } } as Block, ...lines.slice(1)] : lines
  const page: Doc = { id: `guide-${lang}`, parent: null, order: 40, title: say(lang, ['Which lamp goes where', 'Đèn nào đặt ở đâu']), icon: 'Lightbulb:action', by, at: made, made, body }
  const leaf: Leaf = { id: 'lamps', kind: 'guide', slug: say(lang, ['which-lamp-goes-where', 'den-nao-dat-o-dau']), docs: { [lang]: page.id }, sign: by, day: day(61), on: true, foot: true, by, at: made }
  // Every second week somebody looked, or brought in the file: from where it stood to where it stands, a little up and down on the way.
  const phrase = TYPED.map(([words, at, [first, half, last]], n): Phrase => {
    const row = at.includes(':') ? undefined : like(at), often = 90 + Math.floor(roll() * 600), stands: PhraseStand[] = []
    for (let back = 364; back > 0; back -= 14) {
      const far = (364 - back) / 357, from = far < .5 ? first : half, to = far < .5 ? half : last, part = far < .5 ? far * 2 : far * 2 - 1, on = day(back - 11 + (n % 5)), plain = from === undefined ? (to === undefined || part < .75 ? null : to + (1 - part) * 60) : to === undefined ? null : from + (to - from) * part, place = plain === null ? null : back <= 14 ? last : Math.max(1, Math.round((plain + (roll() - .5) * Math.min(4, plain * .3)) * 10) / 10)
      const seen = place === null ? 0 : Math.round(often / Math.sqrt(place)); stands.push({ day: on, at: place, from: n % 3 ? 'file' : 'typed', ...(n % 3 && seen ? { shown: seen, taps: Math.round(seen * Math.min(.3, .32 / place!)) } : {}), by })
    }
    return { id: `ph-${n}`, words: say(lang, words), page: row ? `p:${row.id}` : at, stands, by, at: midnight(now, -364) }
  })
  const used = (least: number, most: number) => Object.fromEntries(Array.from({ length: 58 }, (_, n) => [day(58 - n), Math.round(least + roll() * (most - least))] as const).filter(([, many]) => many > 0))
  const world = worldOf(held), stand = standIn(world), sofa = like('tufted-sofa'), thing = sofa && stand?.goods.of.get(sofa.id)
  const moved: Moved[] = [...(thing ? [{ id: 'mv-sofa', from: '/shop/green-velvet-sofa.html', to: `/s/${thingPath(thing)}`, uses: used(0, 4), by, at: midnight(now, -60) }] : []), { id: 'mv-lamps', from: '/blog/choosing-a-lamp', to: `/s/read/${leaf.slug}`, uses: used(-1, 2), by, at: midnight(now, -60) }]
  // Of what the shop has online: those who wrote something, then two more with a word: eight, and the newest unhappy one waits to be read.
  const said = (held.order ?? []).filter((one) => one.asked?.got && !!stand?.goods.of.get(thingOf(one) ?? '')).sort((a, z) => Number(!!z.asked!.words) - Number(!!a.asked!.words) || a.asked!.got! - z.asked!.got!).slice(0, 8), waits = said.findLast((one) => one.asked!.words && one.asked!.score! <= 2)?.id ?? said.at(-1)?.id; let more = 0
  const spoken = new Map(said.map((one): [string, Order] => { const { asked } = one, words = asked!.words ?? say(lang, MORE[more++ % MORE.length]!), at = Math.min(now, asked!.got! + 5 * 3_600_000), who = one.by === by || one.whose === by ? 'idris' : by, answer = asked!.score === 1 ? SORRY : asked!.score === 3 ? COLOUR : undefined; return [one.id, { ...one, asked: { ...asked!, words, may: true, ...(one.id === waits ? {} : { show: { yes: true, by: who, at }, ...(answer ? { reply: { words: say(lang, answer), by: who, at } } : {}) }) } }] }))
  return { phrase, moved, leaf: [leaf], doc: [...(held.doc ?? []), page], order: (held.order ?? []).map((one) => spoken.get(one.id) ?? one), heading: titled(held, { now, lang }, READING, 'task-lamp', 'clerk-lamp') }
}
/** Somebody gave two lamps the same title for searches. */
const READING: Both = ['Reading lamp', 'Đèn đọc sách'], TABLE_LAMP: Both = ['Table lamp', 'Đèn bàn']
const titled = (held: Held, { now, lang }: { now: number; lang: Lang }, title: Both, ...starts: string[]): Heading[] => starts.flatMap((start) => { const row = (held.row ?? []).find((one) => one.table === TABLE && !one.bin && one.values.online === true && one.id.startsWith(start)); return row ? [{ id: `p:${row.id}`, title: { [lang]: say(lang, title) }, by: 'suki', at: midnight(now, -20) }] : [] })
/** Where nothing on top of the shop is sold out just now, two more lamps have one title: three pages wait, whatever the day. Asked last of all, because what is made meanwhile fills a shelf again. */
export const thirdOf = (held: Held, when: { now: number; lang: Lang }): Pick<Held, 'heading'> => (pagesIn(worldOf(held)).filter((one) => one.wrong.length).length < 3 ? { heading: [...(held.heading ?? []), ...titled(held, when, TABLE_LAMP, 'glass-lamp', 'ceramic-lamp')] } : {})
