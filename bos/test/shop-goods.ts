// A made-up shop for the tests: things for a home, some of them in more than one colour or size, a few of them on offer or gone.
import type { Field, Held, House, Row, Site, Table } from '../workspace/src/base/model.ts'
import { bare } from '../workspace/src/bare.ts'
import type { Shopfront } from '../workspace/src/shop/settings.ts'

const text = (id: string, name: string): Field => ({ id, name, type: 'text' })
export const KINDS_: [string, string][] = [['cook', 'Cooking'], ['table', 'On the table'], ['light', 'Lamps'], ['sit', 'Chairs and stools'], ['keep', 'Baskets and boxes']]
export const HOME_GOODS: Table = { id: 'goods', name: 'Goods', one: 'thing', icon: 'Package', order: 1, by: 'me', at: 1, views: [], stock: { field: 'left', moves: [] },
  sell: { price: 'price', group: 'kind', code: 'code', tax: 'tax', picture: 'photo', was: 'was', brand: 'maker', words: 'words', facts: ['size', 'made', 'care'], family: 'family', options: ['colour', 'big'], online: 'web' },
  fields: [text('name', 'Name'), text('family', 'Family'), { id: 'kind', name: 'Kind', type: 'choice', options: KINDS_.map(([id, label]) => ({ id, label, tone: 'neutral' })) }, { id: 'price', name: 'Price', type: 'money' }, { id: 'was', name: 'Before', type: 'money' }, text('code', 'Code'), { id: 'tax', name: 'Tax', type: 'percent' }, { id: 'photo', name: 'Photo', type: 'picture' }, text('maker', 'Maker'), { id: 'words', name: 'About it', type: 'long' }, text('size', 'Size'), text('made', 'Made of'), text('care', 'Care'), text('colour', 'Colour'), text('big', 'Holds'), { id: 'web', name: 'On the web', type: 'check' }, { id: 'left', name: 'Left', type: 'number' }] }
let order = 0
const row = (id: string, values: Record<string, unknown>): Row => ({ id, table: 'goods', order: (order += 1), values: { web: true, tax: 20, ...values }, by: 'me', at: 1, made: 1 })
const KETTLE = '- Boils a litre in three minutes\n- Pours without a drip\n- Switches itself off\n\nA kettle for the hob and for the table. The lid sits tight, the handle stays cool, and the spout is cut so that the last drop stays in it.\n\n## What is in the box\nThe kettle, a spare seal and a card that says how to look after it.'
export const ROWS = (scale = 1): Row[] => { order = 0; const p = (n: number) => Math.round(n * scale * 100) / 100; return [
  row('kettle-red', { name: 'Brook kettle, red', family: 'Brook kettle', kind: 'cook', price: p(49), was: p(65), code: 'BK-101', maker: 'Brook', colour: 'Red', big: '1 l', left: 6, words: KETTLE, size: '22 × 18 × 24 cm', made: 'Enamelled steel', care: 'Wipe with a damp cloth' }),
  row('kettle-green', { name: 'Brook kettle, green', family: 'Brook kettle', kind: 'cook', price: p(49), was: p(65), code: 'BK-102', maker: 'Brook', colour: 'Green', big: '1 l', left: 2, words: KETTLE, size: '22 × 18 × 24 cm', made: 'Enamelled steel' }),
  row('kettle-big', { name: 'Brook kettle, large', family: 'Brook kettle', kind: 'cook', price: p(59), code: 'BK-103', maker: 'Brook', colour: 'Green', big: '1.7 l', left: 0, words: KETTLE, size: '26 × 21 × 27 cm', made: 'Enamelled steel' }),
  row('pan', { name: 'Alder frying pan', kind: 'cook', price: p(38), was: p(45), code: 'AL-20', maker: 'Alder', left: 12, words: 'One pan for eggs, fish and everything in between.', size: '26 cm', made: 'Cast iron', care: 'Dry it well' }),
  row('pot', { name: 'Alder stock pot with lid', kind: 'cook', price: p(72), code: 'AL-31', maker: 'Alder', left: 4, words: 'Five litres, for soup that lasts the week.', size: '24 cm', made: 'Steel' }),
  row('board', { name: 'Chopping board, oak', kind: 'cook', price: p(24), code: 'OK-7', maker: 'Alder', left: 20, words: 'Oak from one tree, oiled by hand.', size: '40 × 28 cm', made: 'Oak' }),
  row('mug', { name: 'Morning mug', kind: 'table', price: p(9), code: 'MG-1', maker: 'Tide', left: 80, words: 'Holds a proper cup.', made: 'Stoneware' }),
  row('bowl', { name: 'Wide bowl', kind: 'table', price: p(14), was: p(18), code: 'BW-2', maker: 'Tide', left: 33, words: 'For soup, salad and rice.', made: 'Stoneware' }),
  row('plates', { name: 'Four dinner plates', kind: 'table', price: p(42), code: 'PL-4', maker: 'Tide', left: 9, words: 'Four of them, each a little different.', made: 'Stoneware' }),
  row('jug', { name: 'Water jug', kind: 'table', price: p(19), code: 'JG-1', maker: 'Tide', left: 0, words: 'A litre and a half, and a lip that pours.', made: 'Glass' }),
  row('lamp', { name: 'Reading lamp', kind: 'light', price: p(85), code: 'LM-1', maker: 'Fenn', left: 7, words: 'Bends to wherever the page is.', size: '48 cm', made: 'Brass and linen' }),
  row('globe', { name: 'Globe lamp', kind: 'light', price: p(64), was: p(80), code: 'LM-2', maker: 'Fenn', left: 3, words: 'A round, quiet light for the corner of a room.', made: 'Glass' }),
  row('chair', { name: 'Kitchen chair', kind: 'sit', price: p(110), code: 'CH-1', maker: 'Alder', left: 16, words: 'Light enough to lift with one hand.', size: '45 × 48 × 82 cm', made: 'Beech' }),
  row('stool', { name: 'Step stool', kind: 'sit', price: p(46), code: 'ST-1', maker: 'Alder', left: 5, words: 'To sit on, and to reach the top shelf.', made: 'Beech' }),
  row('basket', { name: 'Round basket', kind: 'keep', price: p(28), code: 'BS-1', maker: 'Fenn', left: 11, words: 'Woven tight enough for onions and loose enough for air.', made: 'Willow' }),
  row('crate', { name: 'Folding crate', kind: 'keep', price: p(16), code: 'CR-1', maker: 'Fenn', left: 40, words: 'Flat when you do not need it.' }),
  row('secret', { name: 'Not for the web', kind: 'keep', price: p(5), web: false, left: 4 }),
  row('asked', { name: 'Dining table, made to measure', kind: 'table', code: 'DT-1', maker: 'Alder', words: 'Tell us how long.', left: 1 }),
] }
export const FRONT = (cents = 100): Shopfront => ({
  tagline: { en: 'Good things for the kitchen and the table', vi: 'Đồ tốt cho gian bếp và bàn ăn' }, langs: ['en', 'vi'],
  areas: [{ id: 'north', name: { en: 'North', vi: 'Miền Bắc' }, phone: '020 7946 0101', place: 'quay' }, { id: 'south', name: { en: 'South', vi: 'Miền Nam' }, phone: '020 7946 0102', place: 'mill' }],
  places: [{ id: 'quay', name: { en: 'Quay Street', vi: 'Phố Quay' }, address: '12 Quay Street' }, { id: 'mill', name: { en: 'Mill Lane', vi: 'Ngõ Mill' }, address: '4 Mill Lane' }],
  hours: '8:00–20:00', chats: [{ id: 'chat', name: 'Chat', href: 'https://chat.example.com/shop' }],
  promises: [{ id: 'real', mark: 'shield', title: { en: 'Two years of guarantee', vi: 'Bảo hành hai năm' }, text: { en: 'We mend it or send another.', vi: 'Chúng tôi sửa hoặc đổi cái khác.' } }, { id: 'back', mark: 'back', title: { en: 'Send it back within 30 days', vi: 'Đổi trả trong 30 ngày' } }],
  ways: [{ id: 'home', name: { en: 'Brought to your door', vi: 'Giao tận nhà' }, price: 5 * cents, free: 100 * cents, days: [2, 4] }, { id: 'fetch', name: { en: 'Fetch it at the shop', vi: 'Nhận tại cửa hàng' }, pickup: true }],
  pays: ['delivery', 'transfer', 'card'], bank: 'Harbour Bank\nAlder and Row\n00 11 22 33', seller: 'Alder and Row, 12 Quay Street', links: [{ id: 'about', label: { en: 'Who we are', vi: 'Về chúng tôi' }, href: 'https://example.com/about' }],
})
export const SHOP: Site = { id: 'shop', kind: 'shop', key: 'shopshopshopshopshopshop', on: true, by: 'me', at: 1, shop: FRONT() }
/** `scale`: what one pound of a price is in the money of the house, `cents`: the same in its smallest coin. */
export const shopHeld = (house: Partial<House> = {}, scale = 1, cents = 100): Held => ({ ...bare({ name: 'Alder and Row', currency: 'GBP', lang: 'en', ...house }), table: [HOME_GOODS], row: ROWS(scale), site: [{ ...SHOP, shop: FRONT(cents) }] })
