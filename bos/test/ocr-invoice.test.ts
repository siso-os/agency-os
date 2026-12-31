// @vitest-environment jsdom
// A photo or a PDF of an invoice, read by a reader on this machine. The reader here is played: it hands back the words a real one finds, with the mistakes a
// real one makes. What matters is that a figure read wrong never becomes a purchase, and that a paper nobody can read is kept, as it was.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { InvoiceRead } from '../workspace/src/base/model.ts'
import { readFile, readSeen } from '../workspace/src/buying-papers/invoice-read.ts'
import { isTaxNumber, readPaper } from '../workspace/src/buying-papers/invoice-text.ts'
import { ocrHere, setOcr, wordsOn, type LocalOcr } from '../workspace/src/buying-papers/ocr.ts'
import { bringPaper, readAgain, stopsOf, sumsOf } from '../workspace/src/buying-papers/papers.ts'

const VIET = `HOÁ ĐƠN GIÁ TRỊ GIA TĂNG (VAT INVOICE)
Ngày (Date) 01 tháng (month) 03 năm (year) 2027
Ký hiệu (Serial): 1C27TAA   Số (No.): 00000017
Đơn vị bán hàng (Seller): Xưởng Gốm Mẫu
Mã số thuế (Tax code): 0000000218
Địa chỉ (Address): 12 Đường Hoa Sứ
Họ tên người mua hàng (Buyer): Cửa hàng Thử
Mã số thuế (Tax code): 0000000199
STT   Tên hàng hoá, dịch vụ   ĐVT   Số lượng   Đơn giá   Thành tiền
1   2   3   4   5   6
1   Nồi inox 24 cm   Cái   2   150.000   300.000
2   Ly thuỷ tinh   Hộp   3   33.333,33   100.000
3   Khay gỗ sồi   Cái   1.000   100   100.000
Cộng tiền hàng (Total amount): 500.000
Thuế suất GTGT (VAT rate): 10%   Tiền thuế GTGT (VAT amount): 50.000
Tổng cộng tiền thanh toán (Total payment): 550.000
Số tiền viết bằng chữ: Năm trăm năm mươi nghìn đồng`
/** As a reader gives it that keeps no columns apart. */
const ENGLISH = `Quay Ceramics Ltd
Tax Invoice
Invoice No: QC-2041 Invoice Date: 28/02/2027
VAT No: GB000000000
Bill to: The Sample Shop
Item Code Description Qty Unit Price Amount
BW-01 Blue bowl 5 £2.10 £10.50
PL-07 Dinner plate 12 £4.25 £51.00
Subtotal £61.50
Discount -£1.50
Shipping £4.00
VAT 20% £12.80
Total £76.80`
const read = (text: string, house = 'VND') => readSeen(text, house) as InvoiceRead, whys = (text: string, house = 'VND') => { const box = new Box(memorySource(), bare({ name: 'Shop', currency: house })); return stopsOf(box, box.put('invoice', { id: 'p', name: 'a.jpg', read: read(text, house), by: 'me', at: 1 })).map((one) => one.why) }
const photo = (text = 'x', type = 'image/jpeg') => new Blob([text], { type }), says = (text: string): LocalOcr => ({ execution: 'on-box', extract: () => text })

beforeEach(() => { setLocale('en') })
afterEach(() => { setOcr(undefined); vi.useRealTimers(); vi.unstubAllGlobals() })

describe('the words of a printed invoice', () => {
  it('a Vietnamese one: whose, its number, day and tax number, the lines, the tax and the total', () => {
    const paper = read(VIET); expect(paper).toMatchObject({ kind: 'bill', who: 'Xưởng Gốm Mẫu', tax: '0000000218', number: '1C27TAA 00000017', day: '2027-03-01', currency: 'VND', vat: 50_000, all: 550_000, lines: [{ name: 'Nồi inox 24 cm', unit: 'Cái', count: 2, sum: 300_000 }, { name: 'Ly thuỷ tinh', unit: 'Hộp', count: 3, sum: 100_000 }, { name: 'Khay gỗ sồi', count: 1000, sum: 100_000 }] }); expect(sumsOf(paper).apart).toBe(0)
  })
  it('an English one without columns: codes, a discount, the van, and cents', () => {
    const paper = read(ENGLISH, 'GBP'); expect(paper).toMatchObject({ who: 'Quay Ceramics Ltd', tax: 'GB000000000', number: 'QC-2041', day: '2027-02-28', currency: 'GBP', off: 150, extra: 400, vat: 1280, all: 7680, lines: [{ code: 'BW-01', name: 'Blue bowl', count: 5, sum: 1050 }, { code: 'PL-07', name: 'Dinner plate', count: 12, sum: 5100 }] }); expect(sumsOf(paper).apart).toBe(0)
  })
  it('is reckoned in whole cents, however large', () => {
    const big = readPaper('Item Qty Price Amount\nSteel 3 3.002.399.751.580.331 9.007.199.254.740.993\nTotal 9.007.199.254.740.993', 'VND')!; expect(big.cents.net).toBe(9_007_199_254_740_993n); expect(big.cents.whole).toBe(big.cents.all)
    // More than can be kept to the cent is not kept.
    expect(big.raw.lines[0]!.sum).toBeUndefined(); expect(big.doubts).toContain('line')
  })
  it('reads through what a reader mixes up, where the sums say it was right', () => { expect(read(VIET.replace('150.000   300.000', '15O.0O0   3OO.000')).lines[0]).toMatchObject({ count: 2, sum: 300_000 }) })
  it('takes a discount on the line, half a kilo, the unit behind how many, and a long name on two lines', () => {
    expect(read('Tên hàng Số lượng Đơn giá CK Thành tiền\nTrà sen 2 100.000 10% 180.000\nHạt điều loại một 0,5 kg 200.000 100.000\nrang muối\nTổng cộng 280.000').lines).toMatchObject([{ name: 'Trà sen', count: 2, sum: 180_000 }, { name: 'Hạt điều loại một rang muối', unit: 'kg', count: .5, sum: 100_000 }])
  })
  it('a packing list has no sums to come out, and is still a list', () => { expect(read('Packing list\nCode   Name   Quantity\nB1   Bowl   4\nB2   Plate   6')).toMatchObject({ kind: 'list', lines: [{ count: 4 }, { count: 6 }] }) })
  it('leaves what is no invoice to a person', () => { for (const text of ['', 'Dear all, see you on Monday', 'Item Qty Price', 'Total 500.000', '<Invoice><ID>1</ID></Invoice>']) expect(readSeen(text, 'VND'), text).toBe('layout') })
  it('knows a Vietnamese tax number that was misread, and says none', () => {
    expect([isTaxNumber('0000000218'), isTaxNumber('0000000218-001'), isTaxNumber('0000000213'), isTaxNumber('12')]).toEqual([true, true, false, false]); expect(read(VIET.replace('0000000218', '0000000127')).tax).toBeUndefined()
  })
})

describe('a figure read wrong', () => {
  /** One figure of the paper changed, as a reader changes it. */
  const WRONG: [what: string, from: string, to: string, why: string][] = [
    ['how many', 'Cái   2   150.000', 'Cái   3   150.000', 'sums'], ['a price', '2   150.000', '2   160.000', 'sums'], ['the sum of a line', '150.000   300.000', '150.000   800.000', 'sums'], ['the tax', 'amount): 50.000', 'amount): 60.000', 'sums'], ['the total', 'payment): 550.000', 'payment): 650.000', 'sums'],
    ['the sum of the lines', 'amount): 500.000', 'amount): 600.000', 'total'], ['a total that is gone', 'Tổng cộng tiền thanh toán (Total payment): 550.000', '', 'total'], ['a line that is gone', '2   Ly thuỷ tinh   Hộp   3   33.333,33   100.000\n', '', 'sums'], ['a figure nobody could make out', '150.000   300.000', '?   300.000', 'sums'],
  ]
  it('stands in the way of nothing when all is right', () => { expect(whys(VIET)).toEqual(['seller', 'things']); expect(readPaper(VIET, 'VND')!.doubts).toEqual([]) })
  it.each(WRONG)('%s is told, and is no purchase', (_, from, to, why) => { const spoilt = VIET.replace(from, to); expect(spoilt).not.toBe(VIET); expect(whys(spoilt)).toContain(why); expect(readPaper(spoilt, 'VND')!.doubts).not.toEqual([]) })
  it('every single figure that counts, one after another: it is told, or it changes nothing that is kept', () => {
    const from = VIET.indexOf('Nồi'), to = VIET.indexOf('Số tiền viết'), slipped: string[] = []
    for (let n = from; n < to; n++) {
      // "24 cm" is a name and "10%" is only said beside the tax; neither is reckoned with. The number before a line is no figure of it either.
      if (!/[1-9]/.test(VIET[n]!) || /^(?:24|4) cm|^10%/.test(VIET.slice(n)) || /^[23] {3}\p{L}/u.test(VIET.slice(n))) continue
      const spoilt = `${VIET.slice(0, n)}${VIET[n] === '9' ? '4' : Number(VIET[n]) + 1}${VIET.slice(n + 1)}`; if (!whys(spoilt).some((why) => why === 'sums' || why === 'total') && JSON.stringify(read(spoilt)) !== JSON.stringify(read(VIET))) slipped.push(VIET.slice(n - 12, n + 8))
    }
    expect(slipped).toEqual([])
  })
  it('a paper that gives money back is not taken for one that asks for it', () => { expect(whys('Item Qty Price Amount\nBowl 2 -5.00 -10.00\nTotal -10.00', 'USD')).toEqual(expect.arrayContaining(['sums'])) })
})

describe('the reader on this machine', () => {
  it('none: a picture and a PDF wait, as before', async () => { expect(ocrHere()).toBeUndefined(); expect([await readFile(photo(), 'VND'), await readFile(new Blob(['%PDF-1.7']), 'VND')]).toEqual(['unread', 'unread']) })
  it('one: it gets the document and what it is, and the paper is read without the internet', async () => {
    const out = vi.fn(() => { throw new Error('No reading goes outside') }), extract = vi.fn(async () => VIET); vi.stubGlobal('fetch', out); setOcr({ execution: 'on-box', extract })
    expect(await readFile(photo('jpg'), 'VND')).toMatchObject({ number: '1C27TAA 00000017', all: 550_000 }); expect(await readFile(new Blob(['%PDF-1.7']), 'VND')).toMatchObject({ all: 550_000 })
    expect(extract.mock.calls.map((one) => (one as unknown[])[1])).toEqual(['image/jpeg', 'application/pdf']); expect(out).not.toHaveBeenCalled()
  })
  it('never one that works elsewhere, whoever hands it in', async () => {
    const extract = vi.fn(() => VIET), cloud = { execution: 'cloud', extract } as unknown as LocalOcr; expect(() => setOcr(cloud)).toThrow(); expect(await readFile(photo(), 'VND', cloud)).toBe('unread'); expect(extract).not.toHaveBeenCalled()
  })
  it('one that falls over, says nothing or never ends leaves the paper unread', async () => {
    for (const extract of [() => { throw new Error('no') }, () => '  ', () => 7 as unknown as string, () => Promise.reject(new Error('no'))]) expect(await readFile(photo(), 'VND', { execution: 'on-box', extract })).toBe('unread')
    vi.useFakeTimers(); const slow = wordsOn(new Uint8Array([1]), 'image/png', { execution: 'on-box', extract: () => new Promise(() => {}) }); await vi.advanceTimersByTimeAsync(60_000); expect(await slow).toBeUndefined()
  })
  it('a photo kept from before is read once there is a reader', async () => {
    const box = new Box(memorySource(), bare({ name: 'Shop', currency: 'VND' })), { paper } = await bringPaper(box, photo('a kept one'), 'a.jpg'); expect(paper.wrong).toBe('unread')
    setOcr(says(VIET)); expect(await readAgain(box, paper.id)).toBeUndefined(); expect(box.one('invoice', paper.id)).toMatchObject({ read: { number: '1C27TAA 00000017' } }); expect(box.one('invoice', paper.id)!.wrong).toBeUndefined()
  })
})
