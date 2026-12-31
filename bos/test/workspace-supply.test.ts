// origin: a partner's reader of supplier lists, with its tests written again on made-up lists. What a file says is read as it was meant or told as odd,
// never guessed; and what became of a list since the last time.
import { describe, expect, it } from 'vitest'
import { byHeadings, centsOf, codeFrom, countOf, headingRow, readList, readSheet, type List } from '../workspace/src/supply/read.ts'
import { cellsOf } from '../workspace/src/sheets-in/bring.ts'

const EAN = ['9520000000011', '9520000000028', '9520000000035', '9520000000042'].map((one) => { const body = one.slice(0, 12), sum = [...body].reduce((n, each, at) => n + Number(each) * (at % 2 ? 3 : 1), 0); return `${body}${(10 - (sum % 10)) % 10}` })
const list = (text: string, asks: Partial<Parameters<typeof readSheet>[1]> = {}): List => { const out = readSheet({ cells: cellsOf(text) }, { currency: 'GBP', ...asks }); if ('wrong' in out) throw new Error(out.wrong); return out }

describe('which column is what', () => {
  it('reads the headings of many languages', () => {
    expect(byHeadings(['Item code', 'Description', 'EAN', 'Qty', 'Trade price', 'RRP'])).toEqual({ code: 'Item code', name: 'Description', bars: 'EAN', left: 'Qty', price: 'Trade price', sell: 'RRP' })
    expect(byHeadings(['Mã hàng', 'Tên hàng', 'Tồn kho', 'Giá bán lẻ', 'Giá đại lý', 'Ngày về'])).toEqual({ code: 'Mã hàng', name: 'Tên hàng', left: 'Tồn kho', sell: 'Giá bán lẻ', price: 'Giá đại lý', due: 'Ngày về' })
    expect(byHeadings(['Artikel-Nr.', 'Bezeichnung', 'Bestand', 'Preis', 'Farbe'])).toEqual({ code: 'Artikel-Nr.', name: 'Bezeichnung', left: 'Bestand', price: 'Preis', colour: 'Farbe' })
    expect(byHeadings(['编号', '品名', '库存', '单价'])).toEqual({ code: '编号', name: '品名', left: '库存', price: '单价' })
  })
  it('gives the price in the shop away before the price to us, and a lone price is ours', () => {
    expect(byHeadings(['SKU', 'Name', 'Retail price', 'Price'])).toMatchObject({ sell: 'Retail price', price: 'Price' })
    expect(byHeadings(['SKU', 'Name', 'Price'])).toEqual({ code: 'SKU', name: 'Name', price: 'Price' })
  })
  it('leaves a heading alone that only holds a common word', () => { expect(byHeadings(['SKU', 'Name', 'Stock photo link'])).toEqual({ code: 'SKU', name: 'Name' }) })
  it('finds the headings under a title and a warning', () => {
    expect(headingRow([['Price list for the trade', '', ''], ['Prices change without notice'], ['Code', 'Name', 'Price'], ['A1', 'Mug', '4']])).toBe(2)
    expect(headingRow([['Hello'], ['A1', 'Mug', '4']])).toBeUndefined()
  })
  it('sees that a column called the code holds bars', () => {
    const one = list(`Code,Name,Qty\n${EAN.map((bars, n) => `${bars},Thing ${n},${n}`).join('\n')}`)
    expect(one.map.bars).toBe('Code'); expect(one.lines[1]).toMatchObject({ code: EAN[1], bars: EAN[1], left: 1 }); expect(one.sure).toContain('bars')
  })
  it('takes what somebody said the last time before any guess, while its headings are still there', () => {
    const text = 'Ref,Label,Other\nA1,Mug,5\nA2,Bowl,6'
    expect(list(text, { map: { code: 'Ref', name: 'Label', left: 'Other' } }).lines[0]).toEqual({ code: 'A1', name: 'Mug', left: 5 })
    expect(list('Code,Name,Qty\nA1,Mug,5', { map: { code: 'Ref', name: 'Label', left: 'Other' } }).map).toEqual({ code: 'Code', name: 'Name', left: 'Qty' })
  })
  it('tells two columns of one name apart', () => { expect(list('Code,Name,Price,Price\nA1,Mug,4,5').headings).toEqual(['Code', 'Name', 'Price', 'Price 2']) })
})

describe('how many they have', () => {
  it.each([['12', { left: 12 }], ['1.250', { left: 1250 }], ['1,250 pcs', { left: 1250 }], ['-3', { left: 0 }], ['HẾT', { left: 0, said: 'HẾT' }], ['Sold out', { left: 0, said: 'Sold out' }], ['Còn 3', { left: 3, said: 'Còn 3' }], ['còn hàng', { has: true, said: 'còn hàng' }], ['In stock', { has: true, said: 'In stock' }], ['>50', { left: 50, has: true, said: '>50' }], ['100+', { left: 100, has: true, said: '100+' }], ['On order', { said: 'On order' }], ['đặt hàng', { said: 'đặt hàng' }], ['', {}], ['ausverkauft', { left: 0, said: 'ausverkauft' }]])('%s', (said, is) => { expect(countOf(said)).toEqual(is) })
  it('does not make a number of what is none', () => { for (const said of ['ask Tom', 'see page 4', 'outdoor', 'norway']) expect(countOf(said), said).toBeUndefined() })
  it('nothing written is not nought', () => { const one = list('Code,Name,Qty\nA1,Mug,\nA2,Bowl,0'); expect(one.lines[0]!.left).toBeUndefined(); expect(one.lines[1]!.left).toBe(0) })
  it('sold out beside an old number is none', () => { expect(list('Code,Name,Stock,Status\nA1,Mug,7,Sold out\nA2,Bowl,7,Available').lines.map((one) => one.left)).toEqual([0, 7]) })
})

describe('what they ask', () => {
  it.each([['12.50', 'GBP', 1250], ['£1,250.00', 'GBP', 125_000], ['1.250,50 €', 'EUR', 125_050], ['1.250', 'EUR', 125_000], ['0.125', 'EUR', 13], ['250.000', 'VND', 250_000], ['1,250,000 ₫', 'VND', 1_250_000], ['3.20 / kg', 'GBP', 320]] as const)('%s in %s', (said, currency, cents) => { expect(centsOf(said, currency)).toBe(cents) })
  it('says so when there is no price in it', () => { for (const said of ['call us', '5 to 7', '12%', '-4']) expect(centsOf(said, 'GBP'), said).toBeNull(); expect(centsOf('', 'GBP')).toBeUndefined() })
  it('settles the mark by the whole column, and the money by its sign', () => {
    const one = list('Code;Name;Preis\nA1;Mug;1.234,50 €\nA2;Bowl;12,5 €\nA3;Jug;2.000 €')
    expect(one.currency).toBe('EUR'); expect(one.lines.map((line) => line.price)).toEqual([123_450, 1250, 200_000])
  })
  it('keeps the money somebody chose', () => { expect(list('Code,Name,Price\nA1,Mug,$4', { fixed: true }).currency).toBe('GBP') })
  it('reads a figure of an Excel file with its dot', () => { const one = readSheet({ cells: [['Code', 'Name', 'Price', 'Qty'], ['A1', 'Mug', '4.125', '1.5'], ['A2', 'Bowl', '1234.5', '3']], exact: true }, { currency: 'GBP' }) as List; expect(one.lines.map((line) => [line.price, line.left])).toEqual([[413, 1.5], [123_450, 3]]) })
})

describe('the lines', () => {
  it('leaves out headings between them, and tells what it could not read by its row', () => {
    const one = list('Our spring list,,,\nCode,Name,Qty,Price\n,CUPS,,\nA1,Mug,5,4.20\nA2,Bowl,ask Tom,call\n\nA3,Jug,2,3.10')
    expect(one.lines.map((line) => line.code)).toEqual(['A1', 'A2', 'A3']); expect(one.odd).toEqual([{ row: 5, part: 'left', said: 'ask Tom' }]); expect(one.lines[1]!.price).toBeUndefined()
  })
  it('counts a code once, and one code on several colours as several things', () => {
    const one = list('Code,Name,Colour,Qty\nA1,Mug,red,5\nA1,Mug,blue,2\nA1,Mug,red,9\nA2,Bowl,,1\nA2,Bowl,,4')
    expect(one.lines.map((line) => [line.code, line.left])).toEqual([['A1', 5], ['A1 · blue', 2], ['A2', 1]]); expect(one.twice).toEqual(['A1', 'A2'])
  })
  it('makes a code out of the model or the name when there is none, the same in any order', () => {
    const one = list('Name,Model,Price\nBlue mug,BM-20,4\nGreen bowl,,5\nBOWLS,,'), again = list('Name,Model,Price\nGreen bowl,,5\nBlue mug,BM-20,4')
    expect(one.made).toBe(true); expect(one.lines.map((line) => line.code)).toEqual(['BM-20', 'GREEN-BOWL']); expect(again.lines.map((line) => line.code).sort()).toEqual(['BM-20', 'GREEN-BOWL'])
    expect(codeFrom('', 'Áo thun  nam (đỏ)')).toBe('AO-THUN-NAM-DO'); expect(codeFrom('', 'x'.repeat(200))!.length).toBeLessThan(70)
  })
  it('knows a list that only has prices', () => { expect(list('Code,Name,Price\nA1,Mug,4').prices).toBe(true); expect(list('Code,Name,Status\nA1,Mug,In stock').prices).toBe(false) })
  it('takes the sheet with the most lines', () => { const out = readList([{ name: 'About', cells: [['Hello']] }, { name: 'List', cells: [['Code', 'Name'], ['A1', 'Mug'], ['A2', 'Bowl']] }, { name: 'Old', cells: [['Code', 'Name'], ['A9', 'Jug']] }], { currency: 'GBP' }) as List; expect(out.lines).toHaveLength(2) })
  it('says what is wrong with a file', () => {
    const wrong = (cells: string[][]) => (readSheet({ cells }, { currency: 'GBP' }) as { wrong: string }).wrong
    expect(wrong([])).toBe('empty'); expect(wrong([['Hello', 'you']])).toBe('head'); expect(wrong([['Code', 'Name', 'Price']])).toBe('lines')
    expect(wrong([['Code', 'Name'], ...Array.from({ length: 5001 }, (_, n) => [`A${n}`, 'Mug'])])).toBe('long')
  })
})
