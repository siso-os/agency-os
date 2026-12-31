// Every way one customer can be written: nothing of the name, the phone, the address or the account may be left over, whatever characters it is written in.
// And ordinary shop text has to stay readable. Everybody and everything here is made up; a failure names the way of writing.
import { describe, expect, it } from 'vitest'
import { knownIn } from '../workspace/src/masks/book.ts'
import { Masks } from '../workspace/src/masks/mask.ts'

type Loose = Record<string, unknown>
const F = (id: string, name: string, type = 'text') => ({ id, name, type }), c = (id: string, values: Loose, table = 'folk') => ({ id, table, values })
const TABLES = [
  { id: 'folk', fields: [F('name', 'Họ tên'), F('phone', 'Điện thoại', 'phone'), F('home', 'Địa chỉ'), F('stk', 'Số tài khoản')] },
  { id: 'split', fields: [F('last', 'Họ'), F('mid', 'Tên đệm'), F('ten', 'Tên'), F('mail', 'E-mail', 'email')] },
  { id: 'wares', sell: { price: 'p' }, fields: [F('name', 'Tên'), F('code', 'Mã vạch')] }]
const boxOf = (row: unknown[]) => { const all: Record<string, unknown[]> = { row, table: TABLES }; return { all: (of: string) => all[of] ??= [], one: (of: string, id: string) => (all[of] ?? []).find((x) => (x as { id: string }).id === id) } as unknown as Parameters<typeof knownIn>[0] }
const NAME = 'Đinh Bảo Khuê', TEL = '0911222333', HOME = '12 Lê Lợi, Phường 3', STK = '0071001234567', CODE = '0903555019'
const KNOWN = () => knownIn(boxOf([c('1', { name: NAME, phone: TEL, home: HOME, stk: STK }), c('2', { last: 'Mạc', mid: 'Tú', ten: 'Uyên', mail: 'x@example.com' }, 'split'), c('3', { name: 'Khăn', code: CODE }, 'wares'), c('4', { name: 'Lý Hân', phone: CODE })]))
const wide = (x: string) => x.replace(/\d/g, (d) => String.fromCharCode(0xff10 + Number(d))), bald = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
const STAND = /\[(?:NAME|PHONE|EMAIL|PLACE|NUMBER|ADDRESS)_\w{4}(?:\.\d+)?\]/g
/** What is still there once the stand-ins are taken out: letters and digits only, the same in every script. */
const left = (text: string) => bald(text.replace(STAND, ' ').normalize('NFKC')).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const hidden = (form: string, known = KNOWN(), how = {}) => left(String(new Masks().hide(`Ghi: ${form} nhé`, known, how)))

const NAMES: Record<string, string> = {
  'as written': NAME, 'no accents': bald(NAME), upper: NAME.toUpperCase(), 'upper, no accents': bald(NAME).toUpperCase(), lower: NAME.toLowerCase(), 'lower, no accents': bald(NAME).toLowerCase(), 'taken apart': NAME.normalize('NFD'),
  'two spaces': NAME.replace(/ /g, '  '), 'a line break': 'Đinh Bảo\nKhuê', 'a hard space': NAME.replace(/ /g, '\u00a0'), 'cells of a table': '| Đinh Bảo | Khuê |', 'given and middle': 'Bảo Khuê', 'nothing wide inside': 'Đinh\u200b Bảo Khuê', underscores: 'Đinh_Bảo_Khuê',
  'three fields joined': 'Mạc Tú Uyên', 'three fields, no accents': 'Mac Tu Uyen', 'last first': 'Uyên Mạc' }
const ALONE: Record<string, [form: string, name: string]> = { 'given name': ['chị Khuê', 'khue'], 'given name, lower': ['chị khuê', 'khue'], 'given name, no accents': ['chị Khue', 'khue'], 'given name, neither': ['chi khue', 'khue'], 'after a slash': ['khach/Khuê', 'khue'] }
const PHONES: Record<string, string> = {
  plain: TEL, spaces: '0911 222 333', dots: '0911.222.333', dashes: '0911-222-333', pairs: '09.11.22.23.33', '+84': '+84911222333', '+84 spaced': '+84 911 222 333', '(+84)': '(+84) 911.222.333', '0084': '0084 911 222 333', '84': '84911222333',
  wide: wide(TEL), 'wide, spaced': wide('0911 222 333'), 'wide +84': `＋${wide('84911222333')}`, 'an en dash': '0911–222–333', 'a hard space': '0911\u00a0222\u00a0333', 'a thin space': '0911\u2009222\u2009333', 'nothing wide inside': '0911\u200b222\u200b333', 'a phone that is also a barcode': CODE }
const REST: Record<string, string> = { address: HOME, 'address, no accents': bald(HOME), 'address, wide': wide(HOME), 'address, upper': HOME.toUpperCase(), 'address, taken apart': HOME.normalize('NFD'), account: STK, 'account, spaced': '0071 0012 34567', 'account, wide': wide(STK) }

describe('a customer the workspace knows', () => {
  it.each(Object.entries({ ...NAMES, ...PHONES, ...REST }))('is hidden: %s', (_, form) => { expect(hidden(form)).toBe('ghi nhe') })
  it.each(Object.entries(ALONE))('is hidden by one word: %s', (_, [form, name]) => { expect(hidden(form).split(' ').includes(name)).toBe(false) })
  it('is hidden in a link and glued to a word', () => { for (const form of [`tel/${TEL}`, `https://zalo.me/${TEL}`, `sdt${TEL}`, `{"phone":"${TEL}"}`]) expect(hidden(form)).not.toContain('911222333') })
  it('is hidden in their own columns, joined or not', () => { expect(hidden('Mạc Tú Uyên nhé')).not.toMatch(/mac|tu|uyen/); expect(hidden('chị Uyên')).not.toContain('uyen') })
  it('and when somebody writes it', () => { let through = 0; for (const form of Object.values({ ...NAMES, ...PHONES })) through += Number(hidden(form, KNOWN(), { free: true }) !== 'ghi nhe'); expect(through).toBe(0) })
})

describe('what is nobody', () => {
  const GOODS = ['Ghế sofa da bò màu nâu', 'Đèn trần pha lê 6 bóng', 'Tủ giày thông minh 4 tầng', 'Bàn ăn mặt đá trắng 6 ghế', 'Kệ sách trung bình 5 tầng', 'Bàn làm việc nâng hạ', 'Tranh hoa sen treo tường', 'Hộp đựng trà gỗ hương', 'Gương trang điểm viền vàng', 'Nệm cao su thiên nhiên']
  const FOLK = ['Trần Thị Hoa', 'Lê Ngọc Mai', 'Phạm Bình An', 'Nguyễn Minh Trung', 'Võ Thanh Trà', 'Đỗ Kim Vàng', 'Hoàng Thu Hương', 'Bùi Xuân Sen', 'Vũ Hồng Quân', 'Lê Xuân Trường', 'Ngô Quốc Trọng', 'Lý Hữu Cao'].map((name, n) => c(`f${n}`, { name, phone: `09880011${20 + n}` }))
  const known = () => knownIn(boxOf([...FOLK, ...GOODS.map((name, n) => c(`g${n}`, { name, code: `89350${10_000_000 + n}` }, 'wares'))]))
  it('stays: the goods, though customers are called Hoa, Trà, Vàng and Bình', () => { const all = known(); for (const name of GOODS) { const line = `row/g1 | ${name} | 12.500.000 ₫ | còn 4 cái`; expect(new Masks().hide(line, all)).toBe(line) } })
  it('stays: the words of an ordinary day', () => {
    const all = known()
    for (const line of ['Khách thanh toán chuyển khoản, bảo hành 24 tháng, giao trong tuần.', 'Tổng doanh thu đạt 1.250.000.000 ₫, tăng 12% so với tháng trước.', 'Khách muốn thêm màu xanh và màu vàng, giao ngày mai.', 'hang con it, dat them truoc tet, uu tien mau trang', 'Order 1042 is ready to ship; stock is low for two items.']) expect(new Masks().hide(line, all)).toBe(line)
  })
  it('and yet each of them is hidden once it is a person', () => { let through = 0; for (const { values } of FOLK) through += Number(String(new Masks().hide(`Đơn của chị ${String(values.name).split(' ').at(-1)}, giao chiều nay`, known())).includes(` ${String(values.name).split(' ').at(-1)},`)); expect(through).toBe(0) })
  it('stays: the address of a record, but not a word behind any slash', () => { const all = known(); expect(new Masks().hide('row/f1 task/hoa', all)).toBe('row/f1 task/hoa'); expect(new Masks().hide('khach/Hoa', all)).not.toContain('Hoa') })
})
