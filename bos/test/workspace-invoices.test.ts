// @vitest-environment jsdom
// A supplier's invoice into lines: what each kind of paper says, whose thing each line is, and everything that keeps one from being written: a second
// time, sums that do not come out, a line nobody knows. What is written is a draft, once, to the cent on the paper.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Invoice, InvoiceRead, Row, Table } from '../workspace/src/base/model.ts'
import { cancel, receive } from '../workspace/src/buying/acts.ts'
import { readFile, readWords, sound, treeOf } from '../workspace/src/buying-papers/invoice-read.ts'
import { COST, bringPaper, matchOf, readAgain, sameNumber, sayLine, stopsOf, sumsOf, twinOf, writePaper } from '../workspace/src/buying-papers/papers.ts'
import { costs, lineSum, sumOf } from '../workspace/src/buying/sums.ts'
import { asThem } from '../workspace/src/roles/open.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { pairId, refuse, standsAt } from '../workspace/src/supply/pairs.ts'
import { levelOf } from '../workspace/src/stock/stock.ts'

const NOW = new Date('2027-03-03T10:00:00').getTime()
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW, toFake: ['Date'] }) })
const base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency: 'VND' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'VND' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'pack', name: 'In a box', type: 'number' }, { id: 'from', name: 'From', type: 'link', to: 'sellers' }], stock: { field: 'here', cost: 'cost', pack: 'pack', from: 'from', moves: [] }, sell: { price: 'price', code: 'code' } } as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'me', at: 1, made: 1 })
const open = () => new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'VND' }), table: [GOODS, SELLERS], row: [row('pot', 'goods', { name: 'Nồi inox', code: 'POT-1, 4006381333931' }), row('cup', 'goods', { name: 'Ly thuỷ tinh', code: 'CUP-1', pack: 12 }), row('tray', 'goods', { name: 'Khay gỗ' }), row('lan', 'sellers', { name: 'Xưởng Lan' }), row('quay', 'sellers', { name: 'Quay Ceramics' })] })
const READ: InvoiceRead = { kind: 'bill', who: 'xuong  LAN', number: 'HD 0017', day: '2027-03-01', currency: 'VND', priced: true, lines: [{ id: '1', code: 'pot-1', name: 'Noi', count: 2, sum: 300_000 }, { id: '2', name: 'Ly thuy tinh', count: 10, sum: 100_000 }], vat: 40_000, all: 440_000 }
let last = 0
const paper = (box: Box, more: Partial<InvoiceRead> = {}, own: Partial<Invoice> = {}) => box.put('invoice', { id: `p${++last}`, name: 'a.xml', read: { ...READ, ...more }, by: box.me, at: NOW + last, ...own })
const whys = (box: Box, one: Invoice, money = true) => stopsOf(box, box.one('invoice', one.id)!, undefined, money).map((each) => each.why)

const line = (more: string) => `<HHDVu>${more}</HHDVu>`, VIET = (end = '<TgTCThue>390000</TgTCThue><TgTThue>39000</TgTThue><TgTTTBSo>429000</TgTTTBSo>') => `<?xml version="1.0" encoding="UTF-8"?><HDon><DLHDon Id="x"><TTChung><KHMSHDon>1</KHMSHDon><KHHDon>C27TAA</KHHDon><SHDon>17</SHDon><NLap>2027-03-01</NLap><DVTTe>VND</DVTTe></TTChung><NDHDon><NBan><Ten>Xưởng Lan &amp; Con</Ten><MST>0100000001</MST></NBan><NMua><Ten>Shop</Ten><MST>9</MST></NMua><DSHHDVu>${line('<TChat>1</TChat><MHHDVu>P9</MHHDVu><THHDVu>Nồi inox</THHDVu><DVTinh>Cái</DVTinh><SLuong>2.000</SLuong><DGia>150000</DGia><ThTien>300000</ThTien>')}${line('<TChat>1</TChat><THHDVu><![CDATA[Ly <to>]]></THHDVu><SLuong>3</SLuong><DGia>33333.33</DGia><ThTien>100000</ThTien>')}${line('<TChat>2</TChat><THHDVu>Khay gỗ</THHDVu><SLuong>1</SLuong>')}${line('<TChat>3</TChat><THHDVu>Chiết khấu</THHDVu><ThTien>10000</ThTien>')}${line('<TChat>4</TChat><THHDVu>Giao trong ngày</THHDVu>')}</DSHHDVu><TToan>${end}</TToan></NDHDon></DLHDon></HDon>`
const UBL = `<Invoice xmlns:cac="a" xmlns:cbc="b"><cbc:ID>Q-88</cbc:ID><cbc:IssueDate>2027-02-28</cbc:IssueDate><cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode><cac:AccountingSupplierParty><cac:Party><cac:PartyName><cbc:Name>Quay Ceramics</cbc:Name></cac:PartyName></cac:Party></cac:AccountingSupplierParty><cac:TaxTotal><cbc:TaxAmount currencyID="EUR">2.10</cbc:TaxAmount></cac:TaxTotal><cac:LegalMonetaryTotal><cbc:ChargeTotalAmount>1.00</cbc:ChargeTotalAmount><cbc:TaxInclusiveAmount>13.60</cbc:TaxInclusiveAmount></cac:LegalMonetaryTotal><cac:InvoiceLine><cbc:ID>1</cbc:ID><cbc:InvoicedQuantity unitCode="C62">5</cbc:InvoicedQuantity><cbc:LineExtensionAmount>10.50</cbc:LineExtensionAmount><cac:Item><cbc:Name>Bowl</cbc:Name><cac:StandardItemIdentification><cbc:ID>4006381333931</cbc:ID></cac:StandardItemIdentification></cac:Item></cac:InvoiceLine></Invoice>`

describe('what a paper says', () => {
  it('the file of a Vietnamese invoice: goods, a gift, a discount on its own line, and words that are no line', () => {
    const read = readWords(VIET(), 'VND') as InvoiceRead
    expect(read).toMatchObject({ kind: 'bill', who: 'Xưởng Lan & Con', tax: '0100000001', number: 'C27TAA 17', day: '2027-03-01', currency: 'VND', off: 10_000, vat: 39_000, all: 429_000, lines: [{ code: 'P9', count: 2, sum: 300_000, unit: 'Cái' }, { name: 'Ly <to>', count: 3, sum: 100_000 }, { name: 'Khay gỗ', sum: 0 }] }); expect(sumsOf(read).apart).toBe(0)
  })
  it('a UBL invoice in cents, with what came on top', () => { const read = readWords(UBL, 'VND') as InvoiceRead; expect(read).toMatchObject({ who: 'Quay Ceramics', number: 'Q-88', currency: 'EUR', extra: 100, vat: 210, all: 1360, lines: [{ name: 'Bowl', bars: '4006381333931', count: 5, sum: 1050 }] }); expect(sumsOf(read).apart).toBe(0) })
  it('a sheet as somebody typed it: what is above the lines, and the sums under them', () => {
    const read = readWords('HOÁ ĐƠN BÁN HÀNG\nNhà cung cấp: Xưởng Lan;;;;\nSố hoá đơn;HD 0017;;;\nNgày;01/03/2027;;;\nSTT;Tên hàng;Số lượng;Đơn giá;Thành tiền\n1;Nồi inox;2;150.000;300.000\n2;Ly thuỷ tinh;1.000;100;100.000\n;Cộng tiền hàng;;;400.000\n;Thuế GTGT 10%;;;40.000\n;Phí vận chuyển;;;20.000\n;Tổng cộng;;;460.000', 'VND') as InvoiceRead
    expect(read).toMatchObject({ kind: 'bill', who: 'Xưởng Lan', number: 'HD 0017', day: '2027-03-01', extra: 20_000, vat: 40_000, all: 460_000, lines: [{ name: 'Nồi inox', count: 2, sum: 300_000 }, { count: 1000, sum: 100_000 }] }); expect(sumsOf(read).apart).toBe(0)
  })
  it('words copied out of a mail, their columns apart by blanks', () => { expect(readWords('Supplier: Quay Ceramics\nInvoice no: Q-9\nItem        Qty   Unit price   Amount\nBowl blue   4     2.50         10.00\nTotal                          10.00', 'EUR')).toMatchObject({ who: 'Quay Ceramics', number: 'Q-9', all: 1000, lines: [{ name: 'Bowl blue', count: 4, sum: 1000 }] }) })
  it('how many and no price is a packing list', () => { const read = readWords('Packing list\nSupplier: Quay Ceramics\nCode,Name,Quantity\nB1,Bowl,4\nB2,Plate,6', 'EUR') as InvoiceRead; expect(read.kind).toBe('list'); expect(read.priced).toBeUndefined(); expect(read.lines.map((one) => one.count)).toEqual([4, 6]) })
  it('a figure nobody can read, no line at all, or an XML file that brings its own words, is left for a person', () => {
    expect(readWords('Name,Quantity,Price\nBowl,4,2.50\nPlate,some,1', 'EUR')).toBe('layout'); expect(readWords('Dear all, see you on Monday', 'EUR')).toBe('layout'); expect(readWords('<!DOCTYPE a [<!ENTITY b "c">]><Invoice><ID>1</ID></Invoice>', 'EUR')).toBe('layout'); expect(readWords('<html><body>Sign in</body></html>', 'EUR')).toBe('layout'); expect([treeOf('<a><b></a>'), treeOf('<a>')]).toEqual([undefined, undefined])
  })
  it('a picture and a PDF wait for somebody who can read them', async () => { expect(await readFile(new Blob(['%PDF-1.7']), 'VND')).toBe('unread'); expect(await readFile(new Blob(['x'], { type: 'image/jpeg' }), 'VND')).toBe('unread'); expect(await readFile(new Blob([]), 'VND')).toBe('layout'); expect(await readFile(new Blob([VIET()]), 'VND')).toMatchObject({ number: 'C27TAA 17' }) })
  it('any reader is looked at before it counts', () => {
    const good = { kind: 'bill' as const, who: 'A', number: '1', day: '2027-03-01', currency: 'EUR', lines: [{ name: 'Bowl', count: 1, sum: 100 }], all: 100 }; expect(sound(good)?.lines[0]).toEqual({ id: '1', name: 'Bowl', count: 1, sum: 100 })
    for (const bad of [{ lines: [] }, { lines: [{ name: 'Bowl', count: 0 }] }, { lines: [{ name: 'Bowl', count: 1, sum: -5 }] }, { lines: [{ name: '', count: 1 }] }, { all: 1.5 }, { currency: '' }, { lines: Array(501).fill(good.lines[0]) }]) expect(sound({ ...good, ...bad })).toBeUndefined()
  })
})

describe('whose it is, and what is on it', () => {
  it('the supplier by the name, a line by the code or the bars, and by the name alone it is looked at', () => {
    const box = open(), found = matchOf(box, paper(box, { lines: [...READ.lines, { id: '3', bars: '4006381333931', name: 'x', count: 1, sum: 0 }, { id: '4', name: 'Something else', count: 1, sum: 0 }] }))
    expect(found.from).toMatchObject({ id: 'lan', name: 'Xưởng Lan' }); expect(found.lines.map(({ row, how }) => [row, how])).toEqual([['pot', 'code'], ['cup', 'name'], ['pot', 'code'], [undefined, undefined]])
  })
  it('two of one name is nobody', () => { const box = open(); box.put('row', row('lan2', 'sellers', { name: 'Xuong Lan' })); box.put('row', row('cup2', 'goods', { name: 'Ly thuỷ tinh' })); const found = matchOf(box, paper(box)); expect(found.from).toBeUndefined(); expect(found.lines[1]!.row).toBeUndefined() })
  it('what somebody said is known the next time, by the code or by the words', () => {
    const box = open(), one = paper(box, { who: 'Lan Co', tax: '77', number: '1', lines: [{ id: '1', code: 'X9', name: 'Tray', count: 1, sum: 400_000 }, { id: '2', name: 'Odd bowl', count: 1, sum: 0 }] }); expect(whys(box, one)).toEqual(['seller', 'things'])
    box.patch('invoice', one.id, { from: 'lan' }); sayLine(box, box.one('invoice', one.id)!, '1', 'tray'); sayLine(box, box.one('invoice', one.id)!, '2', 'cup'); expect(writePaper(box, one.id)).toBeDefined(); expect(standsAt(box.one('pair', pairId('lan', 'X9'))).held).toMatchObject({ row: 'tray', how: 'hand' })
    const next = matchOf(box, paper(box, { who: 'LAN & sons', tax: '77', number: '2', lines: [{ id: '1', name: 'odd  Bowl', count: 1, sum: 0 }, { id: '2', code: 'X9', name: 'Something', count: 1, sum: 0 }] })); expect(next.from).toMatchObject({ id: 'lan', how: 'before' }); expect(next.lines.map(({ row, how }) => [row, how])).toEqual([['cup', 'before'], ['tray', 'before']])
  })
  it('what was said not to be it is not offered again', () => { const box = open(); refuse(box, { seller: 'lan', code: 'pot-1' }, 'pot'); expect(matchOf(box, paper(box)).lines[0]!.row).toBeUndefined() })
})

describe('what stands in the way', () => {
  it('nothing, when it all comes out', () => { const box = open(); expect(whys(box, paper(box))).toEqual([]) })
  it('sums that do not come out, a total that is missing, other money, no number and no day', () => {
    const box = open(); expect(whys(box, paper(box, { all: 1 }))).toEqual(['sums']); const none = paper(box, { number: '', day: '', all: undefined }); expect(whys(box, none)).toEqual(['total', 'number', 'day'])
    box.patch('invoice', none.id, { total: 440_000, number: 'A9', day: '2027-03-02' }); expect(whys(box, none)).toEqual([]); expect(whys(box, paper(box, { currency: 'USD', number: 'U' }))).toEqual(['money'])
  })
  it('the same invoice twice: from another file, on a purchase somebody typed, and not once the first is put aside', () => {
    const box = open(), one = paper(box), two = paper(box, { number: '17' }); expect([whys(box, one), whys(box, two)]).toEqual([[], ['twice']]); expect(twinOf(box, two, 'lan')?.paper?.id).toBe(one.id); expect(writePaper(box, two.id)).toBeUndefined()
    box.patch('invoice', one.id, { off: true }); expect([whys(box, one), whys(box, two)]).toEqual([['off'], []]); expect(writePaper(box, two.id)).toBeDefined(); expect(whys(box, paper(box, { who: 'Quay Ceramics' }))).toEqual([])
    const typed = open(); typed.put('buy', { id: 'b', number: 'P000001', from: 'lan', who: 'x', state: 'in', day: '2027-03-01', bill: '0017', currency: 'VND', lines: [], steps: [], by: 'me', at: 1 }); expect(whys(typed, paper(typed))).toEqual(['twice'])
  })
  it('numbers people write short are the same', () => { expect([sameNumber('1C27TAA 00000123', '123'), sameNumber('HD-12', 'hd 12'), sameNumber('A12', 'B12'), sameNumber('', ''), sameNumber('A', '0')]).toEqual([true, true, false, false, false]) })
})

describe('the purchase', () => {
  it('is a draft to the cent, with the tax owed and in no cost, and nothing on a shelf', () => {
    const box = open(), one = paper(box), buy = writePaper(box, one.id)!; expect(buy).toMatchObject({ state: 'draft', from: 'lan', bill: 'HD 0017', day: '2027-03-01', vat: 40_000, lines: [{ stock: 'pot', count: 2, price: 150_000 }, { stock: 'cup', count: 10, price: 10_000 }] })
    expect(sumOf(buy).all).toBe(440_000); expect(costs(buy)).toEqual([150_000, 10_000]); expect([levelOf(box, GOODS, box.one('row', 'pot')!), box.all('batch'), box.all('bill')]).toEqual([undefined, [], []]); expect(receive(box, buy.id)).toBeUndefined(); expect(levelOf(box, GOODS, box.one('row', 'pot')!)).toBe(2)
  })
  it('is written once; cancelled, it may be written again; and undone, both are as they were', () => {
    const box = open(), one = paper(box), buy = writePaper(box, one.id)!; expect(writePaper(box, one.id)).toBeUndefined(); expect(whys(box, one)).toEqual(['done']); cancel(box, buy.id); expect(whys(box, one)).toEqual([]); expect(writePaper(box, one.id)).toBeDefined(); expect(box.all('buy')).toHaveLength(2)
  })
  it('a price that does not divide keeps the sum of the line', () => { const box = open(), buy = writePaper(box, paper(box, { lines: [{ id: '1', code: 'POT-1', name: 'x', count: 3, sum: 100_000 }], vat: 0, all: 100_000 }).id)!; expect(lineSum(buy.lines[0]!)).toBe(100_000); expect(buy.lines[0]).toMatchObject({ price: 33_334, off: 2 }) })
  it('boxes are so many pieces, where the thing says how many are in one', () => {
    const box = open(), buy = writePaper(box, paper(box, { lines: [{ id: '1', code: 'CUP-1', name: 'x', unit: 'Thùng', count: 2, sum: 240_000 }, { id: '2', code: 'POT-1', name: 'x', unit: 'Thùng', count: 2, sum: 10_000 }], vat: 0, all: 250_000 }).id)!; expect(buy.lines).toMatchObject([{ count: 24, by: 12, price: 10_000 }, { count: 2, price: 5000 }]); expect(buy.lines[1]!.by).toBeUndefined()
  })
  it('the van is no goods and goes on top; the tax too, where it cannot be claimed back', () => {
    const box = open(), one = paper(box, {}, { took: { 2: COST }, taxed: true }), buy = writePaper(box, one.id)!; expect(buy.lines).toHaveLength(1); expect(buy.extra).toBe(140_000); expect(buy.vat).toBeUndefined(); expect(sumOf(buy).all).toBe(440_000); expect(costs(buy)).toEqual([220_000])
  })
  it('a list of how many becomes a draft without a price', () => { const box = open(), one = paper(box, { kind: 'list', priced: undefined, vat: undefined, all: undefined, lines: READ.lines.map(({ sum: _sum, ...rest }) => rest) }); expect(whys(box, one)).toEqual([]); const buy = writePaper(box, one.id)!; expect(buy.lines.map((each) => each.price)).toEqual([undefined, undefined]) })
})

describe('a paper comes in', () => {
  it('once, however often; and one nobody can read is kept with its file, read again or read from its words', async () => {
    const box = open(), first = await bringPaper(box, new Blob([VIET()]), 'a.xml'), again = await bringPaper(box, new Blob([VIET()]), 'copy.xml'); expect([first.had, again.had, again.paper.id === first.paper.id, box.all('invoice').length]).toEqual([false, true, true, 1]); expect(box.one('file', first.paper.file)?.name).toBe('a.xml')
    const { paper: photo } = await bringPaper(box, new Blob(['zz'], { type: 'image/png' }), 'b.png'); expect(photo).toMatchObject({ wrong: 'unread', file: photo.id }); expect(whys(box, photo)).toEqual(['unread']); expect(await readAgain(box, photo.id)).toBe('unread'); expect(await readAgain(box, photo.id, 'hello')).toBe('layout'); expect(box.one('invoice', photo.id)!.wrong).toBe('unread')
    expect(await readAgain(box, photo.id, 'Supplier: Quay Ceramics\nInvoice no: 5\nDate: 2027-03-01\nCode\tName\tQuantity\tAmount\nPOT-1\tPot\t1\t5000\nTotal\t\t\t5000')).toBeUndefined(); expect(box.one('invoice', photo.id)!.wrong).toBeUndefined(); expect(writePaper(box, photo.id)).toBeDefined(); expect(await readAgain(box, photo.id)).toBe('done')
  })
})

describe('who sees and says it', () => {
  it('whoever does not see a cost sees what came and how many, matches it, and leaves the writing to somebody who does', () => {
    const box = open(), one = paper(box); box.put('file', { id: 'f', name: 'a.xml', folder: null, type: '', size: 1, by: 'other', at: 1 }); box.patch('invoice', one.id, { file: 'f' }); box.put('role', { ...draftOf(box, 'warehouse', false), id: 'w', order: 1, by: 'me', at: 1 })
    const theirs = asThem(box, { role: 'w' })!.box, seen = theirs.all('invoice')[0]!; expect(seen.read!.lines.map((each) => each.count)).toEqual([2, 10]); expect(JSON.stringify(seen)).not.toMatch(/300000|100000|440000|40000/); expect(theirs.one('file', 'f')).toBeUndefined(); expect(stopsOf(theirs, seen, undefined, false).map((each) => each.why)).toEqual(['prices']); expect(writePaper(theirs, one.id, false)).toBeUndefined()
  })
  it('a paper that is a purchase stays as it was read', () => {
    const box = open(), one = paper(box), buy = writePaper(box, one.id)!, was = box.one('invoice', one.id)!, here = { one: box.one.bind(box), all: box.all.bind(box) } as never, ask = (now: Invoice | null) => mayWrite(here, box.me, { of: 'invoice', item: one.id, was, now } as never)
    expect(ask({ ...was, off: true })).toBe(true); for (const bad of [{ ...was, buy: undefined }, { ...was, read: READ, took: {} }, { ...was, by: 'x' }, null]) expect(ask(bad)).not.toBe(true); cancel(box, buy.id); expect(ask({ ...was, buy: undefined })).toBe(true)
  })
})
