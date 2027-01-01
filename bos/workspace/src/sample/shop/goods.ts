// origin: siso build. What the made-up shop sells, as rows of one table: each colour of a thing is a row of its own, and those of one family say so.
import { minorDigits } from '@siso-blocks/bos'
import type { Field, Lang, Row, Table } from '../../base/model.ts'
import { KINDS, kindOf } from './kinds.ts'
import views from './views.json'
import { COLOURS, GROUPS, LINES, MADE, say, type Both } from './words.ts'

/** One thing as `goods.json` holds it. Price in whole dollars, size in centimetres, weight in kilos. */
export interface Family { id: string; /** Stands in front on its shelf. */ first?: true; name: Both; line: string; group: string; price: number; /** What it was, where that was said by hand. */ was?: number; made: string[]; say: Both; colours: string[]; cm?: [number, number, number]; kg?: number; /** What stands in place of each of its colours, for goods that are not of this shop: things by themselves, with nothing to choose between them. */ each?: Own[] }
export interface Own { name: string; price: number; brand: string; say: string; made: string[] }
/** One thing in one colour, with what the year needs to know of it. Money in the smallest coin. */
export interface Item { id: string; family: Family; own?: Own; colour: string; name: string; price: number; /** On the marketplace, a little less. */ market: number; was?: number; cost: number; code: string; pack: number; low: number; from: string }
/** Where pictures lie: `<at>/<name>-<size>.webp`, in the sizes 320, 800 and 1400. */
export const pictureOf = (at: string, id: string, size: 320 | 800 | 1400 = 800): string => (at ? `${at}/${id}-${size}.webp` : '')

/** What further photos there are of a thing: in a room, another side of it, near. `views.json` has the first letters in the order they are shown, and whose they are. */
const WHAT = { r: 'room', v: 'view', n: 'near' } as const, MORE = new Map(Object.entries(views).flatMap(([what, ids]) => ids.split(' ').map((id) => [id, what] as const)))
export const viewsOf = (id: string): string[] => [...(MORE.get(id) ?? '')].map((one, at, all) => { const n = all.slice(0, at).filter((each) => each === one).length; return `${id}-${WHAT[one as keyof typeof WHAT]}${n ? `-${n + 1}` : ''}` })

/** The tax on what is sold: it goes with the money, not with the words, so the shop comes to the same sums in every language. */
export const taxOf = (currency: string): string => (currency === 'VND' ? '10' : '20')
/** Dollars as the smallest coin of the house's money. Money without cents counts in thousands. */
export const coins = (dollars: number, currency: string): number => (minorDigits(currency) === 0 ? Math.max(1, Math.round(dollars * 25)) * 1000 : Math.round(dollars * 10 ** minorDigits(currency)))
/** A price somebody would write down: whole coins, or whole thousands. */
export const even = (cents: number, currency: string): number => (minorDigits(currency) === 0 ? Math.max(1, Math.round(cents / 1000)) * 1000 : Math.round(cents))
/** The smallest coin as a table shows it. */
export const shown = (cents: number, currency: string): number => cents / 10 ** minorDigits(currency)
const ean = (first: string) => { const sum = [...first].reduce((n, one, at) => n + Number(one) * (at % 2 ? 3 : 1), 0); return first + ((10 - (sum % 10)) % 10) }

export function itemsOf(goods: Family[], { currency, lang, random }: { currency: string; lang: Lang; random: () => number }): Item[] {
  let n = 0
  return goods.flatMap((family) => {
    const share = .38 + random() * .16, off = random() < .12
    return family.colours.map((colour, at) => {
      n += 1
      const own = family.each?.[at], price = own?.price ?? family.price
      return { id: `${family.id}-${colour}`, family, ...(own ? { own } : {}), colour, name: own ? own.name : family.colours.length > 1 ? `${say(lang, family.name)}, ${say(lang, [COLOURS[colour]![0], COLOURS[colour]![1]]).toLowerCase()}` : say(lang, family.name), price: coins(price, currency), market: coins(Math.max(1, Math.round(price * .95)), currency), ...(family.was ? { was: coins(family.was, currency) } : off ? { was: coins(Math.round(price * 1.2), currency) } : {}), cost: coins(price * share, currency), code: ean(`952110${String(n).padStart(6, '0')}`), pack: price < 30 ? 12 : price < 100 ? 6 : price < 300 ? 2 : 1, low: price < 30 ? 6 : price < 100 ? 4 : price < 300 ? 2 : 1, from: '' }
    })
  })
}
export const TABLE = 'products'
/** Not in the shop online yet: one in twenty waits for somebody to put it there. */
const offline = (n: number) => n % 20 === 13
/** What else it is sold at, and for what. A price in that column was set by hand. */
const CHANNELS = (lang: Lang) => ({ channels: [{ id: 'market', name: say(lang, ['Marketplace', 'Sàn thương mại']), field: 'market', less: 5, on: 'listed', photos: 1 }] })
/** It stands in the marketplace: most of it does, one in seven not yet. */
/** What came in without a code, and one that got the code of the one before it. */
const codeFor = (items: readonly Item[], n: number): string | undefined => (n % 137 === 73 ? undefined : n === 215 ? items[n - 1]!.code : items[n]!.code)
const listed = (n: number) => n % 7 !== 4 && !offline(n)
/** `level` is what was counted on the first day; what came and went since is in the trips. */
export function tableOf(items: Item[], { lang, currency, pictures, by, start, place, levels, coming, lots }: { lang: Lang; currency: string; pictures: string; by: string; start: number; place: string; levels: Map<string, number>; coming: Map<string, { n: number; at: number }>; lots: { on: string; at: number } }): { table: Table; rows: Row[] } {
  const t = (en: string, vi: string) => say(lang, [en, vi]), field = (id: string, name: string, type: Field['type'], more: Partial<Field> = {}): Field => ({ id, name, type, ...more })
  const table: Table = {
    id: TABLE, name: t('Products', 'Sản phẩm'), one: t('Product', 'Sản phẩm'), icon: 'Package:action', order: 1, star: true, by, at: start,
    fields: [
      field('name', t('Product', 'Sản phẩm'), 'text'), field('picture', t('Picture', 'Hình'), 'picture'), field('group', t('Room', 'Nhóm'), 'choice', { options: Object.entries(GROUPS).map(([id, { say: both, tone }]) => ({ id, label: say(lang, both), tone })) }),
      field('kind', t('Kind', 'Loại'), 'choice', { options: Object.entries(KINDS).flatMap(([group, kinds]) => Object.entries(kinds).map(([id, [both]]) => ({ id, label: say(lang, both), tone: GROUPS[group]!.tone }))) }),
      field('price', t('Price', 'Giá bán'), 'money', { currency }), field('was', t('Price before', 'Giá cũ'), 'money', { currency }), field('market', t('Marketplace price', 'Giá trên sàn'), 'money', { currency }), field('cost', t('Cost', 'Giá vốn'), 'money', { currency }), field('here', t('In stock', 'Tồn kho'), 'number'), field('low', t('Order at', 'Đặt khi còn'), 'number'), field('pack', t('In a box', 'Số trong thùng'), 'number'),
      field('colour', t('Colour', 'Màu'), 'choice', { options: [...new Set(items.map((one) => one.colour))].sort().map((id) => ({ id, label: say(lang, [COLOURS[id]![0], COLOURS[id]![1]]), tone: 'neutral' as const })) }), field('made', t('Made of', 'Chất liệu'), 'text'), field('size', t('Size', 'Kích thước'), 'text'), field('weight', t('Weight', 'Nặng'), 'text'),
      field('brand', t('Line', 'Dòng hàng'), 'text'), field('family', t('Family', 'Cùng loại'), 'text'), field('code', t('Barcode', 'Mã vạch'), 'text'), field('from', t('Supplier', 'Nhà cung cấp'), 'link', { to: 'suppliers' }), field('place', t('Lies at', 'Để ở'), 'text'), field('about', t('About it', 'Mô tả'), 'long'), field('online', t('In the shop online', 'Bán trên web'), 'check'), field('listed', t('In the marketplace', 'Bán trên sàn'), 'check'),
    ],
    views: [
      { id: 'all', name: t('Everything', 'Tất cả'), kind: 'grid', tests: [], sort: [], hidden: ['picture', 'kind', 'market', 'family', 'about', 'place', 'pack', 'size', 'weight', 'made', 'listed'], frozen: 1 },
      { id: 'pictures', name: t('With pictures', 'Có hình'), kind: 'gallery', tests: [], sort: [], hidden: ['kind', 'market', 'family', 'about', 'code', 'place', 'pack', 'low', 'cost', 'was', 'from', 'online', 'listed', 'size', 'weight', 'made', 'brand'], cover: 'picture' },
      { id: 'order', name: t('To order', 'Cần đặt'), kind: 'shelf', tests: [{ field: 'here', is: 'short' }], sort: [], hidden: [] },
      { id: 'sale', name: t('On sale', 'Đang giảm'), kind: 'grid', tests: [{ field: 'was', is: 'filled' }], sort: [], hidden: ['picture', 'kind', 'market', 'family', 'about', 'place', 'pack', 'size', 'weight', 'made', 'code', 'listed'] },
    ],
    stock: { field: 'here', low: 'low', pack: 'pack', place: 'place', from: 'from', cost: 'cost', loads: { dovetail: { size: 'c20', every: 90 }, nightwell: { size: 'pallet', every: 30 } }, moves: [] },
    sell: { ...CHANNELS(lang), price: 'price', was: 'was', group: 'group', specs: { kind: 'kind', rules: [] }, picture: 'picture', code: 'code', brand: 'brand', words: 'about', facts: ['size', 'weight', 'made', 'colour'], family: 'family', options: ['colour', 'size'], online: 'online', needs: ['picture', 'words', ...(items.some((one) => one.family.cm) ? ['field:size' as const] : [])] },
  }
  const list = new Intl.ListFormat(lang, { type: 'conjunction' }), number = new Intl.NumberFormat(lang)
  const rows = items.map((one, n): Row => {
    const { family, own } = one, due = coming.get(one.id), made = list.format((own?.made ?? family.made).map((each) => say(lang, MADE[each]!)))
    return {
      id: one.id, table: TABLE, order: family.first ? (n + 1) / 1000 : n + 1, by, at: start, made: start, lots: { by: 'first', ...lots }, ...(due ? { coming: { ...due, by } } : {}),
      values: { name: one.name, picture: pictures ? [one.id, ...viewsOf(one.id)].map((each) => pictureOf(pictures, each)) : '', group: family.group, kind: kindOf(family.id), price: shown(one.price, currency), ...(one.was ? { was: shown(one.was, currency) } : {}), market: shown(one.market, currency), cost: shown(one.cost, currency), here: { n: levels.get(one.id) ?? 0, on: lots.on, at: lots.at, by }, low: one.low, pack: one.pack, ...(own ? {} : { colour: one.colour }), made: made[0]!.toUpperCase() + made.slice(1), ...(family.cm ? { size: `${family.cm.join(' × ')} cm` } : {}), ...(family.kg ? { weight: `${number.format(family.kg)} kg` } : {}), brand: own?.brand ?? LINES[family.line]!, family: own ? one.id : family.id, code: codeFor(items, n), from: [one.from], place, about: own?.say ?? say(lang, family.say), online: family.first || !offline(n), listed: listed(n) },
    }
  })
  return { table, rows }
}
