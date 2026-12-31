// The files carriers and marketplaces send, where they go wrong: a number that lost its end, a parcel twice in one file, a day before the sale, money that differs,
// the same file again, an older one after a newer one, and a word nobody knows. All of it with made-up names.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { make, move } from '../workspace/src/deliver/acts.ts'
import { daysIn, headsIn, markOf, moneyIn, nameIn, plain, readSheets } from '../workspace/src/deliver/cells.ts'
import { backOf } from '../workspace/src/deliver/day.ts'
import { heldBy } from '../workspace/src/deliver/held.ts'
import { moneyOf, payoutOf, plan, readOrders, saveOrders, type Orders } from '../workspace/src/deliver/market.ts'
import { stateOf } from '../workspace/src/deliver/market-words.ts'
import { hold, readPayout, savePayout } from '../workspace/src/deliver/payout.ts'
import { isOpen, tally, wrongReport } from '../workspace/src/deliver/report.ts'
import { pay } from '../workspace/src/order-rules/acts.ts'
import { newLine } from '../workspace/src/order-rules/new.ts'
import { judge } from '../workspace/src/server/sight.ts'
import { review, roleOf } from '../workspace/src/deliver/review.ts'
import { wrongStatement } from '../workspace/src/deliver/posting.ts'
import { close, settle, submitReady } from '../workspace/src/deliver/settle.ts'
import { readFile, stateIn, study, type Read } from '../workspace/src/deliver/statement.ts'
import { billSum } from '../workspace/src/money/sums.ts'
import { tillOf } from '../workspace/src/order-rules/pay.ts'
import { isParcel, left, shop, sold } from './workspace-deliver-kit.ts'

const TODAY = '2027-03-10'
const on = (day: string) => vi.setSystemTime(new Date(`${day}T10:00:00`))
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date(`${TODAY}T10:00:00`) }) })
const sheet = (...cells: string[][]) => [{ name: 'A', cells }]
const read = (cells: string[][], currency = 'GBP', chosen = {}): Read => { const got = readFile(sheet(...cells), currency, TODAY, chosen); if ('headings' in got) throw new Error(got.headings.join()); return got }

describe('the cells', () => {
  it('a heading is one name however it is written', () => expect(['Mã vận đơn', 'MA VAN DON', 'orderNumber', 'Order_Number'].map(plain)).toEqual(['ma van don', 'ma van don', 'order number', 'order number']))
  it('a long number that lost its end is refused, a short one with a zero is kept', () => expect(['576461234567890123', '5.76461E+17', '576461234567890000', '0071', '-', 'SW 1'].map(nameIn)).toEqual(['576461234567890123', 'broken', 'broken', '0071', '', 'SW 1']))
  it('money by its column: points and commas, whole đồng, and nothing for a word', () => { expect(moneyIn(['1.250.000', '1,250,000 đ', 'abc', ''], 'VND')).toEqual([1_250_000, 1_250_000, undefined, undefined]); expect(moneyIn(['1,250.40', '18.00', '7'], 'GBP')).toEqual([125_040, 1800, 700]) })
  it('days as they are written, and as a spreadsheet keeps them', () => { expect(daysIn(['05/03/2027 14:05', '2027-03-05', '46451.5', 'gone'], 'VND', TODAY)).toEqual(['2027-03-05', '2027-03-05', '2027-03-05', undefined]) })
  it('takes one heading for one column, below title rows', () => { const found = headsIn(sheet(['Statement'], [], ['Order', 'Order', 'Net']), { a: ['order'], b: ['net'] }, (at) => at.a !== undefined && at.b !== undefined); expect([found!.row, found!.at]).toEqual([2, { a: 0, b: 2 }]) })
  it('the same bytes have the same mark under another name', async () => { const a = new File(['x,y'], 'a.csv'), b = new File(['x,y'], 'b.csv'); expect(await markOf(a)).toBe(await markOf(b)); expect(await markOf(new File(['x,z'], 'a.csv'))).not.toBe(await markOf(a)) })
  it('a CSV with a mark in front and semicolons', async () => { const [one] = await readSheets(new File(['\ufeffTracking number;COD\r\nSW-1001;"24,00"\r\n'], 'a.csv')); expect(one!.cells.slice(0, 2)).toEqual([['Tracking number', 'COD'], ['SW-1001', '24,00']]) })
})

describe("a carrier's file", () => {
  it('its own number under the bare heading, ours beside it, and the fees added up', () => {
    const got = read([['Statement of March'], ['Mã đơn hàng', 'Mã đơn KH', 'Trạng thái', 'Ngày giao', 'Tiền thu hộ', 'Phí ship', 'Phí hoàn', 'Mã phiên', 'Ngày đối soát'], ['S1.A1.17', '1001-1', 'Đã giao hàng', '05/03/2027', '1.000.000', '25.000', '0', 'PH-9', '07/03/2027']], 'VND')
    expect(got.used).toMatchObject({ code: 'Mã đơn hàng', number: 'Mã đơn KH', fee: 'Phí ship + Phí hoàn' }); expect(got).toMatchObject({ bill: 'PH-9', paid: '2027-03-07', pays: true, rows: [{ row: 3, code: 'S1.A1.17', number: '1001-1', to: 'over', on: '2027-03-05', cod: 1_000_000, fee: 25_000 }] })
  })
  it('a total of the fees wins, and the bare heading is ours when theirs has its own', () => { const got = read([['Mã vận đơn', 'Mã đơn hàng', 'Phí ship', 'Phí COD', 'Tổng phí'], ['1500123456', '1002', '30.000', '5.000', '35.000']], 'VND'); expect(got.rows[0]).toMatchObject({ code: '1500123456', number: '1002', fee: 35_000 }) })
  it('without a heading we know it names them, and takes the one somebody points at', () => { const cells = [['Ref X', 'Money'], ['SW-1001', '24.00']]; expect(readFile(sheet(...cells), 'GBP', TODAY)).toEqual({ headings: ['Ref X', 'Money'] }); expect(read(cells, 'GBP', { code: 'Ref X', cod: 'Money' })).toMatchObject({ pays: true, rows: [{ code: 'SW-1001', cod: 2400 }] }) })
  it('their word in ours; "cancelled" and a word nobody knows move nothing', () => {
    const cases: [string, string | undefined][] = [['Giao hàng thành công', 'over'], ['Phát thành công', 'over'], ['Đã ký nhận', 'over'], ['Delivered', 'over'], ['Đang chuyển hoàn', 'back'], ['Hoàn hàng', 'back'], ['Returned to sender', 'back'], ['Đang giao hàng', 'out'], ['Giao hàng thất bại', 'out'], ['Delivery failed', 'out'], ['Not delivered yet', undefined], ['Đang vận chuyển', 'taken'], ['In transit', 'taken'], ['Đã hủy', undefined], ['Cancelled', undefined], ['Pending', undefined], ['', undefined]]
    for (const [word, is] of cases) expect(stateIn(word), word).toBe(is)
  })

  const HEAD = ['Tracking number', 'Reference', 'Status', 'Delivered on', 'COD', 'Fee', 'Payment date']
  /** Three parcels with the carrier: SW-1, SW-2, SW-3, each to collect 24.00. */
  const kit = () => { const all = shop(), { box } = all; on('2027-03-01'); const parcels = [1, 2, 3].map((n) => { const one = isParcel(make(box, sold(box).id, { carrier: 'swift', cod: 2400 })); move(box, one.id, 'taken', { code: `SW-100${n}` }); return one }); on(TODAY); return { ...all, parcels } }
  const see = (box: ReturnType<typeof shop>['box'], rows: string[][], pays = true) => { const got = read([HEAD, ...rows]); return study(box, 'swift', got, TODAY, pays) }
  const save = (box: ReturnType<typeof shop>['box'], rows: string[][], mark = 'one') => settle(box, { carrier: 'swift', from: 'Swift Post', file: 'march.csv', mark, words: 'Delivery fees', steps: see(box, rows), bill: 'ST-9', paid: '2027-03-08' })

  it('finds a parcel by their number, by ours, and by the order when it can be only one; the rest it says by name', () => {
    const { box, parcels } = kit(), order = box.one('order', parcels[2]!.order)!.number
    expect(see(box, [['sw 1001', '', 'Delivered', '2027-03-05', '24.00', '3.00', ''], ['ZZ-1', parcels[1]!.number, 'Delivered', '2027-03-05', '24.00', '3.00', ''], ['', order, 'Delivered', '2027-03-05', '24.00', '', ''], ['XX-404', '', 'Delivered', '2027-03-05', '9.99', '', '']]).map(({ line }) => [line.is, line.parcel, line.name])).toEqual([['right', parcels[0]!.id, 'sw 1001'], ['right', parcels[1]!.id, 'ZZ-1'], ['right', parcels[2]!.id, order], ['unknown', undefined, 'XX-404']])
  })
  it('an amount that differs moves no money; one before the parcel, or still to come, is refused', () => {
    const { box } = kit(), all = see(box, [['SW-1001', '', 'Delivered', '2027-03-05', '20.00', '', ''], ['SW-1002', '', 'Delivered', '2027-02-20', '24.00', '', ''], ['SW-1003', '', 'Delivered', '2027-03-11', '24.00', '', '']])
    expect(all.map(({ line, cents }) => [line.is, line.why, line.should, cents])).toEqual([['differs', undefined, 2400, undefined], ['refused', 'before', undefined, undefined], ['refused', 'ahead', undefined, undefined]])
  })
  it('a parcel twice in a file: the furthest word counts, wherever it stands, and the money once', () => {
    const { box, parcels } = kit(), all = see(box, [['SW-1001', '', 'Delivered', '2027-03-05', '24.00', '', ''], ['SW-1001', '', 'In transit', '2027-03-02', '', '', ''], ['SW-1001', '', '', '', '24.00', '', ''], ['SW-1002', '', 'Out for delivery', '2027-03-03', '', '', ''], ['SW-1002', '', 'Returned', '2027-03-06', '', '', '']])
    expect(all.map(({ line, to }) => [line.is, line.why, to])).toEqual([['right', undefined, 'over'], ['known', undefined, undefined], ['refused', 'twice', undefined], ['known', undefined, undefined], ['moved', undefined, 'back']]); expect(parcels[0]!.state).toBe('made')
  })
  it('saved: parcels go on, money is here, the fees are one bill, and the same file again writes nothing', async () => {
    const { box, no, parcels } = kit(), report = save(box, [['SW-1001', '', 'Delivered', '2027-03-05', '24.00', '3.00', ''], ['SW-1002', '', 'Delivered', '2027-03-05', '20.00', '3.00', ''], ['SW-1003', '', 'Returned', '2027-03-06', '', '', '']])!
    expect(tally(report.lines)).toMatchObject({ right: 1, differs: 1, moved: 1, came: 2400, fees: 300 }); expect(parcels.map((one) => box.one('parcel', one.id)!.state)).toEqual(['over', 'over', 'back']); expect(box.all('payment')).toMatchObject([{ amount: 2100, way: 'transfer', on: '2027-03-08', order: parcels[0]!.order }, { amount: 300, way: 'transfer' }])
    const bill = box.one('bill', report.bill!)!; expect(bill).toMatchObject({ way: 'out', who: 'Swift Post', number: 'ST-9' }); expect(billSum(bill).all).toBe(300); expect(box.one('parcel', parcels[0]!.id)!.fee).toBe(300); expect(heldBy(box, TODAY).map((one) => one.left)).toEqual([2400]); expect(backOf(box)).toHaveLength(1)
    const before = [box.all('payment').length, box.all('bill').length, box.all('report').length]; expect(save(box, [['SW-1002', '', 'Delivered', '2027-03-05', '24.00', '', '']])).toBeUndefined(); expect([box.all('payment').length, box.all('bill').length, box.all('report').length]).toEqual(before)
    await box.settled(); expect(no).toEqual([])
  })
  it('the next file knows what was paid already, and a parcel never goes back a step', () => { const { box, parcels } = kit(); save(box, [['SW-1001', '', 'Delivered', '2027-03-05', '24.00', '', '']]); const all = see(box, [['SW-1001', '', 'Out for delivery', '2027-03-04', '24.00', '', '']]); expect(all[0]!.line).toMatchObject({ is: 'known', why: 'paid' }); save(box, [['SW-1001', '', 'Out for delivery', '2027-03-04', '24.00', '', '']], 'two'); expect(box.one('parcel', parcels[0]!.id)!.state).toBe('over'); expect(box.all('payment')).toHaveLength(1) })
  it('a list without the money only says how far each one is', () => { const { box } = kit(), all = see(box, [['SW-1001', '', 'Delivered', '2027-03-05', '24.00', '', '']], false); expect(all[0]).toMatchObject({ to: 'over', line: { is: 'moved' } }); expect(all[0]).not.toHaveProperty('cents') })
  it('their number is written down on a parcel that had none', () => { const { box } = shop(), one = isParcel(make(box, sold(box).id, { carrier: 'swift', cod: 2400 })); settle(box, { carrier: 'swift', from: 'Swift Post', file: 'a', mark: 'a', words: 'Fees', steps: study(box, 'swift', read([HEAD, ['SW-5555', one.number, 'In transit', TODAY, '', '', '']]), TODAY, false) }); expect(box.one('parcel', one.id)).toMatchObject({ code: 'SW-5555', state: 'taken' }) })

  it('distinguishes the courier order code from the shop order code and refuses an unreadable fee', () => {
    const file = read([['Order code', 'Shop order code', 'Fee', 'COD'], ['SW-1001', 'R-2', '?', '24']])
    expect(file.rows[0]).toMatchObject({ code: 'SW-1001', number: 'R-2', odd: 'money' })
  })
  const web = (buyerFee = 500, method: 'delivery' | 'card' = 'delivery', deposit = 2000) => {
    const { box, no } = shop()
    const order = sold(box, { lines: [newLine({ words: 'Goods', count: 1, price: 11000 }), newLine({ words: 'Delivery', count: 1, price: 500 })], off: { cents: 1000 },
      placed: { buyerFee, way: 'van', phone: '', thread: '', pay: method, lang: 'en' } })
    pay(box, { order: order.id, amount: deposit, way: 'card' })
    return { box, no, order, wanted: { carrier: 'swift', code: 'SW-1001' } }
  }
  it('freezes the web fee once, pays net goods, shipping and the retained charge, and offsets the expense', async () => {
    const { box, order, no, wanted } = web(), one = isParcel(make(box, order.id, wanted))
    expect(one).toMatchObject({ cod: 8500, buyerFee: 500 })
    expect(judge(box, box.me, { of: 'parcel', was: null, now: { ...one, buyerFee: 1 } })).toBe('fixed')
    expect(judge(box, box.me, { of: 'parcel', was: one, now: { ...one, cod: 1 } })).toBe('fixed')
    move(box, one.id, 'taken')
    const file = [['SW-1001', '', 'Delivered', TODAY, '85', '3', '']]
    const steps = see(box, file)
    expect(steps[0]!.line).toMatchObject({ is: 'right', buyerFee: 500, fee: 300, goodsNet: 7700 })
    expect(see(box, [['SW-1001', '', 'Delivered', TODAY, '85', '80', '']])[0]!.line.is).toBe('differs')
    const before = box.changes.length
    const report = settle(box, { carrier: 'swift', from: 'Carrier', file: 'web.csv', mark: 'web', words: 'Fee', steps })!
    expect(box.all('payment').map(p => p.amount)).toEqual([2000, 7700, 500, 300])
    expect(box.one('bill', report.bill)).toMatchObject({ state: 'paid', paid: TODAY })
    const edits = box.changes.slice(before)
    expect(wrongStatement(box, edits)).toBe(true) // The same report cannot be posted against the settled order.
    expect(tillOf(box).order(box.one('order', order.id)!).owes).toBe(0)
    await box.settled(); expect(no).toEqual([])
  })
  it('refuses a damaged web fee, a deposit covering the goods, or COD on a card order', () => {
    for (const fee of [-1, 0.5, 'bad' as never, null as never]) {
      const { box, order, wanted } = web(fee)
      expect(make(box, order.id, wanted)).toBe('shipping')
    }
    const paid = web(500, 'delivery', 10000)
    expect(make(paid.box, paid.order.id, paid.wanted)).toBe('shipping')
    const { box, order, wanted } = web(500, 'card')
    expect(make(box, order.id, { ...wanted, cod: 500 })).toBe('shipping')
    expect(make(box, order.id, wanted)).toMatchObject({ cod: 0, buyerFee: 0 })
  })
  it('keeps the bank settlement day on every payment and fee and refuses impossible or future dates', () => {
    const { box } = kit(), steps = see(box, [['SW-1001', '', 'Delivered', '2027-03-05', '24', '2', '']])
    const run = (paid: string) => settle(box, { carrier: 'swift', from: 'Carrier', file: 'r.csv', mark: 'date', words: 'Fee', steps, paid })
    expect(run('2027-02-30')).toBeUndefined()
    expect(run('2027-03-11')).toBeUndefined()
    const paid = '2027-03-08', report = run(paid)!
    expect(report.on).toBe(paid)
    expect(box.all('payment').map(p => p.on)).toEqual([paid, paid])
    expect(box.one('bill', report.bill)?.paid).toBe(paid)
  })
  it('rejects a whole stale payout before a parcel or payment changes', () => {
    const { box, parcels } = kit(), steps = see(box, ['SW-1001', 'SW-1002'].map(code => [code, '', 'Delivered', TODAY, '24', '2', '']))
    pay(box, { order: parcels[1]!.order, amount: 100, way: 'card' })
    expect(settle(box, { carrier: 'swift', from: 'Carrier', file: 'r.csv', mark: 's', words: 'Fee', steps })).toBeUndefined()
    expect(box.all('payment')).toHaveLength(1)
    expect(box.one('parcel', parcels[0]!.id)!.state).toBe('taken')
    expect(box.all('report')).toHaveLength(0)
    expect(see(box, [['SW-1002', '', 'Delivered', TODAY, '23', '', '']])[0]!.line.is).toBe('differs')
  })
  it('reserves posting for an owner or named chief with books access', () => {
    const { box } = kit(), owner = box.one('person', box.me)!
    box.put('role', { id: 'books', by: box.me, name: 'Books', at: 1, order: 1, icon: 'Book', tables: {}, opens: ['deliver'], parts: { bills: { sees: 'all' } } })
    const book = box.put('person', { ...owner, id: 'book', access: 'member', roles: ['books'] })
    box.me = book.id
    expect(roleOf(box, book)).toBe('accountant')
    const report = save(box, [['SW-1002', '', 'Delivered', '2027-03-05', '24', '2', '']])!
    expect(report.lines[0]!.is).toBe('ready'); expect(box.all('payment')).toHaveLength(0)
    expect(submitReady(box, report.id, 'Carrier', 'Fees')).toBe(false)
    box.me = owner.id; box.patch('house', 'house', { courierChief: book.id }); box.me = book.id
    expect(roleOf(box, book)).toBe('chief')
    expect(submitReady(box, report.id, 'Carrier', 'Fees')).toBe(true)
    expect(submitReady(box, report.id, 'Carrier', 'Fees')).toBe(false)
    expect(box.all('payment').map(p => p.amount)).toEqual([2200, 200])
  })
  it('keeps proposals and returns, never lets the proposer close or changes money on approval', () => {
    const { box, parcels } = kit(), report = save(box, [['SW-1002', '', 'Delivered', '2027-03-05', '20.00', '', '']])!
    const row = report.lines[0]!.row, owner = box.one('person', box.me)!, other = box.put('person', { ...owner, id: 'second' })
    const readBack = () => box.one('report', report.id)!
    expect(close(box, report.id, row, 'theirs', 'Short by four')).toBe('name')
    expect(review(box, report.id, row, 'claim', '  abc  ')).toBe('why')
    expect(review(box, report.id, row, 'claim', 'Short by four')).toBeUndefined()
    const proposed = readBack()
    expect(wrongReport(null, proposed, owner, 'owner')).toBe('fixed')
    expect(review(box, report.id, row, 'approve', 'Confirmed')).toBe('name')
    box.me = other.id
    expect(review(box, report.id, row, 'return', 'Check receipt')).toBeUndefined()
    box.me = owner.id
    expect(review(box, report.id, row, 'claim', 'Receipt checked')).toBeUndefined()
    const before = readBack()
    box.me = other.id
    expect(review(box, report.id, row, 'approve', 'Confirmed')).toBeUndefined()
    const after = readBack(), line = after.lines[0]!
    expect(judge(box, other.id, { of: 'report', was: before, now: after })).toBe(true)
    expect(judge(box, owner.id, { of: 'report', was: before, now: after })).toBe('name')
    expect(wrongReport(before, after, other, 'accountant')).toBe('name')
    const self = { ...after, lines: [{ ...line, closed: { ...line.closed!, by: owner.id }, reviews: line.reviews!.map(step => step.action === 'approve' ? { ...step, by: owner.id } : step) }] }
    expect(judge(box, owner.id, { of: 'report', was: before, now: self })).toBe('name')
    expect(wrongReport(before, { ...after, lines: [{ ...line, reviews: line.reviews!.slice(2) }] }, other, 'owner')).toBe('fixed')
    expect(wrongStatement(box, [{ of: 'report', by: other.id, was: before, now: after }, { of: 'payment' }] as never)).toBe(true)
    expect(line.reviews?.map(step => step.action)).toEqual(['claim', 'return', 'claim', 'approve'])
    expect(isOpen(line)).toBe(false); expect(box.all('payment')).toHaveLength(0)
    expect(heldBy(box, TODAY)).toMatchObject([{ left: 2400, parcel: { id: parcels[1]!.id } }])
    expect(review(box, report.id, row, 'claim', 'Again')).toBe('gone')
  })
})

describe("a marketplace's orders", () => {
  const SHOPEE = ['Mã đơn hàng', 'Trạng Thái Đơn Hàng', 'Trạng thái Trả hàng/Hoàn tiền', 'Ngày đặt hàng', 'SKU phân loại hàng', 'SKU sản phẩm', 'Tên sản phẩm', 'Số lượng', 'Số lượng sản phẩm được hoàn trả', 'Giá ưu đãi', 'Mã giảm giá của Shop', 'Mã giảm giá của Shopee', 'Phí cố định', 'Phí Dịch Vụ', 'Mã vận đơn', 'Người Mua', 'Số điện thoại']
  const line = (id: string, state: string, { sku = 'MUG-1', good = '', count = '1', back = '', price = '12.00', asked = '', day = '2027-03-05 09:12', off = '', gave = '', fee = '', service = '', code = '' } = {}) => [id, state, asked, day, sku, good, 'Mug from the file', count, back, price, off, gave, fee, service, code, 'Hidden Buyer', '0900000009']
  const parse = (rows: string[][], head = SHOPEE, currency = 'GBP'): Orders => { const got = readOrders(sheet(head, ...rows), currency, TODAY); if ('why' in got) throw new Error(JSON.stringify(got)); return got }
  const save = (box: ReturnType<typeof shop>['box'], rows: string[][], mark: string) => saveOrders(box, parse(rows), { file: `${mark}.xlsx`, mark })

  it('its words in ours; one that nobody knows is given back', () => {
    const cases: [Parameters<typeof stateOf>[0], Parameters<typeof stateOf>[1], unknown][] = [['shopee', { state: 'Chờ xác nhận' }, 'wait'], ['shopee', { state: 'Chờ lấy hàng' }, 'send'], ['shopee', { state: 'Đang giao' }, 'sent'], ['shopee', { state: 'Người mua xác nhận đã nhận được hàng, nhưng vẫn có thể trả đến 12-03' }, 'over'], ['shopee', { state: 'Đã giao', back: 'Đã Chấp Thuận Yêu Cầu' }, 'back'], ['shopee', { state: 'Đã giao', back: 'Từ chối' }, 'over'], ['shopee', { state: 'Đã giao', back: 'Hmm' }, { word: 'Hmm' }], ['shopee', { state: 'Bay lên' }, { word: 'Bay lên' }], ['tiktok', { state: 'Completed', kind: 'Return/Refund' }, 'back'], ['tiktok', { state: 'Completed', kind: 'Refund only' }, 'over'], ['tiktok', { state: 'Shipped', more: 'Delivery failed' }, 'back'], ['tiktok', { state: 'Completed', kind: 'Swap' }, { word: 'Swap' }], ['lazada', { state: 'ready_to_ship' }, 'send'], ['lazada', { state: 'canceled' }, 'off'], ['lazada', { state: 'Unpaid', returned: 1 }, 'wait']]
    for (const [market, cells, is] of cases) expect(stateOf(market, cells), JSON.stringify(cells)).toEqual(is)
  })
  it('puts the lines of an order together, takes the other number when one is empty, and never reads who bought', () => {
    const got = parse([line('A100', 'Đang giao', { code: 'SPX1' }), line('A100', 'Đang giao', { sku: '-', good: 'PAN-1', price: '35.00', count: '2' })]); expect(got).toMatchObject({ market: 'shopee', from: '2027-03-05', sales: [{ id: 'A100', state: 'sent', code: 'SPX1', lines: [{ sku: 'MUG-1', count: 1, price: 1200 }, { sku: 'PAN-1', count: 2, price: 3500 }] }] }); expect(JSON.stringify(got)).not.toMatch(/Hidden|0900000009/)
  })
  it('refuses a line by name: no number, a broken one, no day, no count, twice, two days, a word', () => {
    const got = parse([line('', 'Đang giao'), line('5.7E+17', 'Đang giao'), line('B1', 'Đang giao', { day: 'soon' }), line('B2', 'Đang giao', { count: '0' }), line('B3', 'Đang giao'), line('B3', 'Đang giao'), line('B3', 'Đang giao', { day: '2027-03-04 10:00' }), line('B4', 'Bay lên')])
    expect(got.refused.map((one) => [one.row, one.why, one.word])).toEqual([[2, 'number', undefined], [3, 'broken', undefined], [4, 'day', undefined], [5, 'count', undefined], [7, 'twice', undefined], [8, 'days', undefined], [9, 'word', 'Bay lên']]); expect(got.sales.map((one) => one.id)).toEqual(['B3'])
  })
  it('one that explains its headings, and one with a row for each piece', () => {
    const tiktok = parse([['Platform unique order ID.', 'Current status', 'Order created time.', 'Seller SKU', 'Quantity', 'Subtotal'], ['576461234567890123', 'Shipped', '05/03/2027 10:00:00', 'MUG-1', '2', '24.00']], ['Order ID', 'Order Status', 'Created Time', 'Seller SKU', 'Quantity', 'SKU Subtotal After Discount']); expect(tiktok).toMatchObject({ market: 'tiktok', refused: [], sales: [{ id: '576461234567890123', on: '2027-03-05', lines: [{ count: 2, price: 1200 }] }] })
    const lazada = parse([['L1', 'i1', 'delivered', '2027-03-05', 'MUG-1', '12.00'], ['L1', 'i2', 'delivered', '2027-03-05', 'MUG-1', '12.00'], ['L1', 'i3', 'canceled', '2027-03-05', 'PAN-1', '35.00'], ['L1', 'i2', 'delivered', '2027-03-05', 'MUG-1', '12.00']], ['orderNumber', 'orderItemId', 'status', 'createTime', 'sellerSku', 'paidPrice']); expect(lazada.sales[0]).toMatchObject({ state: 'over', lines: [{ sku: 'MUG-1', count: 2 }, { sku: 'PAN-1', count: 1 }] }); expect(lazada.refused).toMatchObject([{ why: 'twice', row: 5 }])
  })
  it('says which marketplace it looks like and what is missing, and takes only one sheet of one of them', () => {
    expect(readOrders(sheet(['Mã đơn hàng', 'Trạng Thái Đơn Hàng', 'Số lượng'], ['A', 'B', '1']), 'GBP', TODAY)).toMatchObject({ why: 'headings', market: 'shopee', lacks: ['Ngày đặt hàng', 'SKU phân loại hàng'] }); expect(readOrders(sheet(['Name', 'Town'], ['A', 'B']), 'GBP', TODAY)).toEqual({ why: 'headings', lacks: [], headings: ['Name', 'Town'] })
    const one = { name: 'A', cells: [SHOPEE, line('A1', 'Đang giao')] }; expect(readOrders([one, { ...one, name: 'B' }], 'GBP', TODAY)).toEqual({ why: 'sheets' }); expect(readOrders([one, { name: 'B', cells: [['Order ID', 'Order Status', 'Created Time', 'Seller SKU', 'Quantity']] }], 'GBP', TODAY)).toEqual({ why: 'mixed' })
  })

  it('becomes orders once: with our thing, off the shelf when it left, without an invoice; again it writes nothing', async () => {
    const { box, no } = shop(), rows = [line('A1', 'Đang giao', { count: '2' }), line('A2', 'Chờ lấy hàng'), line('A3', 'Chờ xác nhận'), line('A4', 'Đã hủy'), line('A5', 'Đang giao', { sku: 'NONE-9' })], report = save(box, rows, 'one')!
    expect(report.lines.map((one) => [one.name, one.is, one.why])).toEqual([['A1', 'right', undefined], ['A2', 'right', undefined], ['A3', 'right', undefined], ['A4', 'known', 'skip'], ['A5', 'right', undefined]]); expect(box.all('order').map((one) => [one.market!.id, one.state, one.from, one.lines[0]!.stock])).toEqual([['A1', 'over', 'market', 'mug'], ['A2', 'confirmed', 'market', 'mug'], ['A3', 'draft', 'market', 'mug'], ['A5', 'over', 'market', undefined]]); expect(left(box)).toBe(38); expect(box.all('bill')).toEqual([])
    expect(save(box, rows, 'one')).toBeUndefined(); expect(save(box, rows, 'renamed')!.lines.map((one) => one.why)).toEqual(['same', 'same', 'same', 'skip', 'same']); expect(box.all('order')).toHaveLength(4); await box.settled(); expect(no).toEqual([])
  })
  it('one that went further moves on; an older file never moves it back', () => {
    const { box } = shop(); save(box, [line('A1', 'Chờ lấy hàng')], 'one'); save(box, [line('A1', 'Đang giao', { code: 'SPX1' })], 'two'); expect(box.all('order')).toMatchObject([{ state: 'over', market: { state: 'sent', code: 'SPX1' } }]); expect(save(box, [line('A1', 'Chờ lấy hàng')], 'old')!.lines).toMatchObject([{ is: 'known', why: 'older' }]); expect(box.all('order')[0]!.market!.state).toBe('sent'); expect(left(box)).toBe(39)
  })
  it('goods that come back are one job for the store, also a part of them, and also when it was called off on the way', async () => {
    const { box, no } = shop(); save(box, [line('A1', 'Đang giao', { count: '3' }), line('A2', 'Đang giao')], 'one'); const back = [line('A1', 'Đã giao', { count: '3', back: '1', asked: 'Đã hoàn tiền' }), line('A2', 'Đã hủy')], got = plan(box, parse(back)); expect(got.map((one) => [one.does, one.back])).toEqual([['on', true], ['on', true]]); save(box, back, 'two'); expect(backOf(box)).toMatchObject([{ part: [{ count: 1 }] }, {}]); expect(backOf(box)[1]).not.toHaveProperty('part')
    save(box, [...back, line('A9', 'Đang giao')], 'three'); expect(backOf(box)).toHaveLength(2); await box.settled(); expect(no).toEqual([])
  })
  it('what they keep stands apart; their own voucher is two lines that end each other', () => {
    const { box } = shop(); save(box, [line('A1', 'Đang giao', { count: '2', off: '2.00', gave: '3.00', fee: '1.10', service: '0.40' }), line('A1', 'Đang giao', { sku: 'PAN-1', price: '35.00', off: '2.00', gave: '3.00', fee: '1.10', service: '0.40' })], 'one'); const [order] = box.all('order'), money = moneyOf(order!)
    expect(money).toEqual([{ what: 'goods', cents: 5900 }, { what: 'shopOff', cents: -200 }, { what: 'gave', cents: -300 }, { what: 'given', cents: 300 }, { what: 'fixed', cents: -110 }, { what: 'service', cents: -40 }]); expect(money.reduce((n, one) => n + one.cents, 0)).toBe(payoutOf(order!)); expect(payoutOf(order!)).toBe(5550); expect(tillOf(box).order(order!).owes).toBe(5700)
  })

  describe('and its payout', () => {
    const HEAD = ['Mã đơn hàng', 'Ngày hoàn thành thanh toán', 'Phí cố định', 'Phí Dịch Vụ', 'Tổng tiền đã thanh toán'], pays = (rows: string[][], head = HEAD) => { const got = readPayout(sheet(head, ...rows), 'GBP', TODAY); if ('headings' in got) throw new Error(got.headings.join()); return got }
    const kit = () => { const all = shop(); save(all.box, [line('A1', 'Đang giao', { count: '2' }), line('A2', 'Đang giao', { fee: '1.00' }), line('A3', 'Đang giao')], 'one'); return all }
    it('worth less what they keep is what has to come; the rest is said and moves nothing', async () => {
      const { box, no } = kit(), got = pays([['A1', '2027-03-09', '1.20', '0.30', '22.50'], ['A2', '2027-03-09', '', '', '10.50'], ['A3', '2027-03-01', '1.00', '', '11.00'], ['ZZ', '2027-03-09', '', '', '5.00']])
      expect(hold(box, got.rows, TODAY).map((one) => [one.name, one.is, one.why, one.should, one.fee])).toEqual([['A1', 'right', undefined, 2250, 150], ['A2', 'differs', undefined, 1200, 0], ['A3', 'refused', 'before', undefined, undefined], ['ZZ', 'unknown', undefined, undefined, undefined]])
      const report = savePayout(box, 'shopee', got, { file: 'pay.xlsx', mark: 'pay', words: 'Marketplace fees' })!; expect(box.all('payment')).toMatchObject([{ amount: 2400, on: '2027-03-09' }]); expect(billSum(box.one('bill', report.bill!)!).all).toBe(150); expect(savePayout(box, 'shopee', got, { file: 'pay.xlsx', mark: 'pay', words: '' })).toBeUndefined(); expect(hold(box, got.rows, TODAY)[0]).toMatchObject({ is: 'known', why: 'paid' }); await box.settled(); expect(no).toEqual([])
    })
    it('one with a row for each fee adds them up', () => expect(pays([['A1', '2027-03-08', 'Item price credit', '24.00'], ['A1', '2027-03-09', 'Commission', '-1.50'], ['A1', '2027-03-09', 'Payment fee', '-0.50']], ['Order No.', 'Transaction Date', 'Fee Name', 'Amount'])).toMatchObject({ on: '2027-03-09', rows: [{ id: 'A1', net: 2200, fees: 200 }] }))
    it('without fees in it, the ones of the order file count', () => { const { box } = kit(), got = pays([['A2', '2027-03-09', '11.00']], ['Mã đơn hàng', 'Ngày thanh toán', 'Số tiền thanh toán']); expect(hold(box, got.rows, TODAY)).toMatchObject([{ is: 'right', should: 1100, fee: 100 }]) })
  })
})
