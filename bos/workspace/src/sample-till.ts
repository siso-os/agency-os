// origin: siso build. The counter of the made-up company: a small shop with coffee, bread and things to take home. Two days that are closed, and one
// that is open with somebody's sale on hold. The figures are worked out from the sales, so they are right.
import { ean13Check, minorDigits } from '@siso-blocks/bos'
import type { Drawer, DrawerMove, Held, Lang, Order, OrderLine, OrderState, Payment, Row, Table } from './base/model.ts'
import { dayStart } from './base/words.ts'
import { sumOf } from './order-rules/order.ts'
import { quickNotes } from './till/cash.ts'
import { inDrawer } from './till/pay.ts'
import { dayKey } from './fields/values.ts'
import { COUNTER_META, COMMON_STORES, counterStock } from './sample/common/stock.ts'
import { picturesAt } from './sample/common/pictures.ts'

type Goods = [id: string, name: string, kind: string, price: number | undefined, weighed?: true]
const GOODS: Goods[] = [
  ['espresso', 'Espresso', 'hot', 2.4], ['flat', 'Flat white', 'hot', 3.4], ['latte', 'Latte', 'hot', 3.6], ['filter', 'Filter coffee', 'hot', 2.8], ['tea', 'Pot of tea', 'hot', 3], ['choc', 'Hot chocolate', 'hot', 3.8],
  ['lemonade', 'Lemonade', 'cold', 3.2], ['iced', 'Iced latte', 'cold', 4], ['apple', 'Apple juice', 'cold', 2.9], ['water', 'Water, still', 'cold', 1.8],
  ['croissant', 'Croissant', 'oven', 2.6], ['bun', 'Cinnamon bun', 'oven', 3.1], ['sour', 'Sourdough loaf', 'oven', 4.8], ['cookie', 'Oat cookie', 'oven', 2.2], ['banana', 'Banana bread', 'oven', 3.3],
  ['soup', 'Soup of the day', 'lunch', 6.5], ['toastie', 'Cheese toastie', 'lunch', 7.2], ['salad', 'Garden salad', 'lunch', 8.4], ['quiche', 'Quiche, one slice', 'lunch', 5.9],
  ['beans', 'House beans, loose', 'home', 32, true], ['granola', 'Granola, 500 g', 'home', 7.5], ['mug', 'Harbour mug', 'home', 12], ['tote', 'Cotton bag', 'home', 9.5], ['card', 'Gift card', 'home', undefined],
]
const LOOSE = new Set(['beans']), KINDS = [['hot', 'Hot drinks', 'warn'], ['cold', 'Cold drinks', 'info'], ['oven', 'From the oven', 'action'], ['lunch', 'Lunch', 'ok'], ['home', 'To take home', 'neutral']] as const
type Sale = [lines: string, way: 'card' | 'cash' | 'transfer', who?: string]
const DAYS: Sale[][] = [
  [['flat croissant', 'card'], ['espresso*2', 'cash'], ['latte bun', 'card'], ['sour', 'cash'], ['soup toastie water*2', 'card'], ['mug beans*0.25', 'card'], ['tea cookie*2', 'cash'], ['iced', 'card']],
  [['filter*2 banana', 'cash'], ['flat', 'card'], ['latte*2 croissant*2', 'card'], ['quiche apple', 'cash'], ['salad lemonade', 'card'], ['choc*3 cookie*3', 'card'], ['tote granola', 'transfer', 'Lantern Foods'], ['espresso', 'cash'], ['sour*2', 'card']],
  [['flat*2', 'card'], ['espresso croissant', 'cash'], ['filter bun', 'card'], ['latte', 'card'], ['tea*2 banana*2', 'cash'], ['sour', 'cash'], ['soup*2 water', 'card'], ['flat cookie', 'card'], ['beans*0.4', 'card'], ['iced*2 salad', 'card'], ['mug*2', 'cash'], ['choc croissant', 'card']],
]

export function counter(currency: string, lang: Lang = 'en', pictureOf = picturesAt('')): Pick<Held, 'table' | 'row' | 'order' | 'payment' | 'drawer' | 'batch' | 'trip' | 'slip'> & { till: { names: string[]; foot: string } } {
  // Money without cents counts in thousands, so a coffee is not three of the smallest coin.
  const vi = lang === 'vi', t = (en: string, viet: string) => (vi ? viet : en)
  const small = minorDigits(currency) === 0, worth = (n: number) => (small ? Math.round(n * 10) * 1000 : n), cents = (n: number) => (small ? worth(n) : Math.round(n * 100)), now = Date.now(), today = dayStart(now), names = COMMON_STORES(lang).map((one) => one.name), by = 'marcus'
  const table: Table = {
    id: 'counter', name: t('Shop', 'Cửa hàng'), one: t('Thing', 'Món'), icon: 'Coffee:warn', order: 7, by, at: today - 20 * 86_400_000,
    fields: [
      { id: 'name', name: t('Thing', 'Món'), type: 'text' },
      { id: 'picture', name: t('Picture', 'Hình'), type: 'picture' },
      { id: 'kind', name: t('Kind', 'Nhóm'), type: 'choice', options: KINDS.map(([id, label, tone]) => ({ id, label, tone })) },
      { id: 'price', name: t('Price', 'Giá bán'), type: 'money', currency },
      { id: 'cost', name: t('Cost', 'Giá vốn'), type: 'money', currency },
      { id: 'here', name: t('In stock', 'Tồn kho'), type: 'number' },
      { id: 'low', name: t('Order at', 'Đặt khi còn'), type: 'number' },
      { id: 'unit', name: t('Unit', 'Đơn vị'), type: 'text' },
      { id: 'from', name: t('From', 'Nhà cung cấp'), type: 'link', to: 'sellers' },
      { id: 'code', name: t('Code', 'Mã'), type: 'text' },
      { id: 'loose', name: t('By weight', 'Bán theo cân'), type: 'check' },
      { id: 'words', name: t('Description', 'Mô tả'), type: 'long' },
      { id: 'stuff', name: t('Made of', 'Thành phần'), type: 'text' },
      { id: 'size', name: t('Size', 'Kích cỡ'), type: 'text' },
      { id: 'online', name: t('Online', 'Bán trên web'), type: 'check' },
    ],
    views: [{ id: 'all', name: t('Everything', 'Tất cả'), kind: 'grid', tests: [], sort: [], hidden: ['words', 'stuff', 'size'] }],
    sell: { price: 'price', group: 'kind', code: 'code', weighed: 'loose', picture: 'picture', words: 'words', facts: ['stuff', 'size'], online: 'online' },
    stock: { field: 'here', low: 'low', unit: 'unit', cost: 'cost', from: 'from', moves: [] },
  }
  const order: Order[] = [], payment: Payment[] = [], drawer: Drawer[] = []
  const line = (said: string, n: number): OrderLine => { const [id, many = '1'] = said.split('*'), [, name, , price = 0] = GOODS.find((one) => one[0] === id)!; return { id: `l${n}`, words: name, count: Number(many), price: cents(price), tax: '20', stock: `shop-${id}` } }
  let last = 0, float = cents(60)
  DAYS.forEach((sales, n) => {
    const back = DAYS.length - 1 - n, open = !back, start = open ? Math.min(today + 8.4 * 3_600_000, now - 90 * 60_000) : today - back * 86_400_000 + 8.4 * 3_600_000, end = open ? now - 4 * 60_000 : start + 8 * 3_600_000, id = `day-${n}`, at = (part: number) => Math.round(start + (end - start) * part), who = n % 2 ? 'hana' : 'linh', drawers: Payment[] = []
    sales.forEach(([said, way, whom], k) => {
      const sale = `sale-${++last}`, when = at((k + 1) / (sales.length + 1)), lines = said.split(' ').map(line), all = sumOf({ lines, taxIn: true }).all, given = quickNotes(all, currency).find((one) => one > all) ?? all
      order.push({ id: sale, number: `1-${String(last).padStart(4, '0')}`, who: whom ?? '', lines, currency, taxIn: true, state: 'over', steps: (['confirmed', 'ready', 'over'] satisfies OrderState[]).map((to, step) => ({ id: `${sale}-${step}`, to, by: who, at: when })), by: who, at: when, drawer: id })
      drawers.push({ id: `${sale}-paid`, order: sale, dir: 'in', way, for: 'rest', amount: all, currency, by: who, at: when, drawer: id, ...(way === 'cash' ? { given } : {}) })
    })
    if (n === 1) { const [first] = order.slice(-sales.length), [one] = first!.lines.slice(-1), sum = sumOf({ lines: [one!], taxIn: true }).all; first!.back = [{ id: 'sale-back', by: who, at: at(.5), why: 'It was burnt', lines: [{ line: one!.id, count: 1 }] }]; drawers.push({ id: 'sale-back-paid', order: first!.id, dir: 'back', way: 'cash', for: 'part', amount: sum, currency, by: who, at: at(.5), drawer: id }) }
    const moves: DrawerMove[] = n === 1 ? [{ id: 'move-milk', dir: 'out', amount: cents(4.6), why: 'Milk', by: who, at: at(.3) }] : open ? [{ id: 'move-coins', dir: 'in', amount: cents(20), why: 'Change from the bank', by: who, at: at(.1) }] : []
    const expected = float + moves.reduce((sum, one) => sum + (one.dir === 'in' ? one.amount : -one.amount), 0) + drawers.reduce((sum, one) => sum + inDrawer(one), 0), count = n === 1 ? expected - cents(.2) : expected
    drawer.push({ id, till: names[0]!, currency, by: who, at: start, float, moves, ...(open ? {} : { closed: { by: who, at: end + 600_000, expected, count, ...(count === expected ? {} : { why: 'A coin fell behind the drawer' }) } }) })
    payment.push(...drawers); float = count
  })
  order.push({ id: 'sale-held', number: `1-${String(last + 1).padStart(4, '0')}`, who: 'Blue scarf', lines: ['flat', 'bun*2'].map(line), currency, taxIn: true, state: 'draft', steps: [], by: 'linh', at: now - 6 * 60_000, drawer: `day-${DAYS.length - 1}` })
  const stock = counterStock(currency, lang, order, by)
  const row: Row[] = GOODS.map(([id, name, kind, price], n) => {
    const digits = `952000000${String(n + 1).padStart(3, '0')}`, meta = COUNTER_META[id]!
    const cameOn = dayKey(today - meta.age * 86_400_000)
    return {
      id: `shop-${id}`, table: 'counter', order: n + 1, by, at: table.at, made: table.at,
      lots: { by: 'first', at: today - meta.age * 86_400_000 - 3_600_000, on: cameOn },
      values: {
        name, picture: pictureOf(`shop-${id}`), kind,
        ...(price === undefined ? {} : { price: worth(price) }),
        cost: worth(meta.cost), here: { n: meta.came, on: cameOn, at: today - meta.age * 86_400_000, by },
        low: meta.low, unit: t(meta.unit[0], meta.unit[1]), from: [meta.from],
        ...(LOOSE.has(id) ? { code: '00020', loose: true } : { code: `${digits}${ean13Check(digits)}` }),
        ...(meta.words ? { words: t(meta.words[0], meta.words[1]) } : {}),
        ...(meta.stuff ? { stuff: t(meta.stuff[0], meta.stuff[1]) } : {}),
        ...(meta.size ? { size: t(meta.size[0], meta.size[1]) } : {}),
        ...(meta.online ? { online: true } : {}),
      },
    }
  })
  return { table: [table], row, order, payment, drawer, batch: stock.batch, trip: stock.trip, slip: stock.slip, till: { names, foot: t('Thank you, and see you soon', 'Cảm ơn quý khách, hẹn gặp lại') } }
}
