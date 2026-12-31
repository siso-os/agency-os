// origin: siso build. How Common is found online: a web shop site for the harbour counter, six search phrases with twelve weeks of history, two old redirects, a bilingual brew guide, and one duplicate title to fix.
import type { Doc, Heading, Held, Lang, Leaf, Moved, Phrase, PhraseStand, Site } from '../../base/model.ts'
import { dayStart } from '../../base/words.ts'
import { write, type Block } from '../../docs/write.ts'
import { dayKey } from '../../fields/values.ts'
import { daysOn } from '../../time/hours.ts'
import { picturesAt } from './pictures.ts'

const say = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)
const KEY = (of: string) => `common-${of}-`.padEnd(26, 'c4k9m2w7q1')

const PHRASES: [en: string, vi: string, page: string, start: number, end: number][] = [
  ['sourdough loaf harbour street', 'bánh mì chua bến cảng', 'p:shop-sour', 22, 4.2],
  ['cinnamon buns near me', 'bánh quế gần đây', 'p:shop-bun', 18, 3.6],
  ['house coffee beans', 'cà phê hạt rang nhà làm', 'p:shop-beans', 31, 7.4],
  ['ceramic harbour mug', 'cốc gốm harbour', 'p:shop-mug', 16, 5.1],
  ['granola 500 g', 'ngũ cốc granola 500 g', 'p:shop-granola', 14, 6.2],
  ['how to brew coffee beans', 'cách pha cà phê hạt', 'r:brew', 29, 9.8],
]

const GUIDE_EN = `Good beans deserve two quiet minutes in the morning. Here is how we brew ours at Harbour Street.
## Pour-over
Use 15 g of medium-ground beans to 250 ml of water just off the boil (about 94 °C). Pour a small circle first and wait 30 seconds.
@[row:shop-beans]
## With milk
For a flat white or latte, pull a double shot (18 g in, 36 g out) and steam milk until shiny, never boiling.
@[row:shop-flat]
## Keep it fresh
Store beans in a sealed jar away from the window. Best within three weeks of roasting.`

const GUIDE_VI = `Hạt cà phê ngon xứng đáng có hai phút yên tĩnh mỗi sáng. Đây là cách tụi mình pha ở Harbour Street.
## Pha giấy lọc
Dùng 15 g cà phê xay vừa cho 250 ml nước khoảng 94 °C. Rót một vòng nhỏ trước, chờ 30 giây cho cà phê nở.
@[row:shop-beans]
## Pha cùng sữa
Với flat white hoặc latte, chiết xuất 18 g ra 36 g rồi đánh sữa mịn, không đun sôi.
@[row:shop-flat]
## Bảo quản
Để hạt trong hũ kín, tránh nắng trực tiếp. Ngon nhất trong ba tuần sau khi rang.`

export function foundOf(lang: Lang = 'en', pictureOf = picturesAt('')): Pick<Held, 'site' | 'phrase' | 'moved' | 'leaf' | 'doc' | 'heading'> {
  const now = Date.now()
  const base = dayStart(now)
  const at = (days: number, hour = 10) => Math.min(now - 60_000, daysOn(base, days) + hour * 3_600_000)
  const on = (days: number) => dayKey(daysOn(base, days) + 43_200_000)
  const by = 'leo'

  const cover = pictureOf('shop-sour'), front = cover ? { cover } : {}
  const shopSite: Site = {
    id: 'shop',
    kind: 'shop',
    key: KEY('shop'),
    on: true,
    by: 'ines',
    at: at(-90),
    title: say(lang, 'Common Harbour Shop', 'Cửa hàng Common Harbour'),
    line: say(lang, 'Coffee, sourdough and small things made by the water.', 'Cà phê, bánh mì chua và đồ dùng nhỏ làm bên bến cảng.'),
    ...front,
    shop: {
      langs: ['en', 'vi'],
      title: { en: 'Common Harbour Shop', vi: 'Cửa hàng Common Harbour' },
      line: { en: 'Coffee, sourdough and small things made by the water.', vi: 'Cà phê, bánh mì chua và đồ dùng nhỏ làm bên bến cảng.' },
      ...front,
    },
  }

  const phrase: Phrase[] = PHRASES.map(([en, vi, page, start, end], n) => {
    const stands: PhraseStand[] = Array.from({ length: 7 }, (_, i) => {
      const back = (6 - i) * 14
      const t = i / 6
      const pos = Math.round((start + (end - start) * t + ((n + i) % 3 - 1) * 0.4) * 10) / 10
      const shown = Math.round(140 / Math.sqrt(Math.max(1, pos)))
      return { day: on(-back), at: Math.max(1, pos), from: 'file', shown, taps: Math.round(shown * Math.min(0.28, 0.34 / Math.max(1, pos))), by }
    })
    return { id: `ph-c${n + 1}`, words: say(lang, en, vi), page, stands, by, at: at(-90) }
  })

  const uses = (seed: number) => Object.fromEntries(Array.from({ length: 14 }, (_, i) => [on(-13 + i), (seed + i * 3) % 5]).filter(([, v]) => (v as number) > 0))
  const moved: Moved[] = [
    { id: 'mv-c1', from: '/menu/sourdough', to: '/s/products/sourdough-loaf/shop-sour', uses: uses(2), by, at: at(-42) },
    { id: 'mv-c2', from: '/coffee-beans', to: '/s/products/house-beans-loose/shop-beans', uses: uses(1), by, at: at(-28) },
  ]

  const docAt = at(-21)
  const doc = (of: Lang): Doc => {
    const lines = write(of === 'vi' ? GUIDE_VI : GUIDE_EN)
    const shot = pictureOf('shop-beans'), body: Block[] = [lines[0]!, ...(!shot ? [] : [{ id: `brew-shot-${of}`, type: 'image', props: { url: shot, name: 'house-beans.webp', ...(of === lang ? {} : { caption: say(of, 'House roasted coffee beans', 'Cà phê hạt rang nhà làm') }) } } as Block]), ...lines.slice(1)]
    return { id: `common-brew-${of}`, parent: null, order: of === lang ? 40 : 41, title: say(of, 'How to brew our house beans', 'Cách pha cà phê hạt nhà rang'), icon: 'Coffee:warn', by: 'hana', at: docAt, made: docAt, body }
  }
  const leaf: Leaf[] = [{ id: 'brew', kind: 'guide', slug: say(lang, 'how-to-brew-house-beans', 'cach-pha-ca-phe-hat'), docs: { en: 'common-brew-en', vi: 'common-brew-vi' }, sign: 'hana', day: on(-21), on: true, foot: true, by: 'hana', at: docAt }]

  // Intentional duplicate search title on two milk coffees so Found flags something real to fix.
  const heading: Heading[] = [
    { id: 'p:shop-flat', title: { [lang]: say(lang, 'Milk coffee', 'Cà phê sữa') }, by: 'leo', at: at(-9) },
    { id: 'p:shop-latte', title: { [lang]: say(lang, 'Milk coffee', 'Cà phê sữa') }, by: 'leo', at: at(-9) },
  ]

  return { site: [shopSite], phrase, moved, leaf, doc: [doc('en'), doc('vi')], heading }
}
