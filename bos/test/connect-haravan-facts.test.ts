// What a Haravan shop says of its products, read and never written. A stand-in answers; no shop is asked.
import { expect, it } from 'vitest'
import { Unsure } from '../workspace/src/goods-stalls/stalls.ts'
import { factsIn, factsOf, readFacts } from '../workspace/connect/haravan/facts.ts'

it('reads tables and lists of a text, and leaves comparisons, questions and prose', () => {
  expect(factsIn('<p>Một chiếc đèn đẹp.</p><table><tr><th>Thông số</th><th>A</th><th>B</th></tr><tr><td>Chất liệu:</td><td><b>Gỗ&nbsp;sồi</b></td></tr><tr><td>Cao</td><td>1</td><td>2</td></tr></table><ul><li>Bảo hành: 12 tháng</li><li>Có bền không? Có: rất bền</li></ul>')).toEqual([['Chất liệu', 'Gỗ sồi'], ['Bảo hành', '12 tháng']])
})
it('gives every variant its own code, number and choice, and what they share only when they cannot differ in it', () => {
  const body_html = '<table><tr><td>Màu sắc</td><td>Đỏ</td></tr><tr><td>Bảo hành</td><td>12 tháng</td></tr></table>'
  expect(factsOf([{ body_html, tags: 'đèn, mới', options: [{ name: 'Màu sắc' }], variants: [{ sku: 'L1', barcode: '8934567890120', option1: 'Đỏ', price: '900' }, { sku: 'L2', option1: 'Xanh' }, { sku: '' }] }, null, { variants: 'x' }])).toEqual([
    { code: 'L1', says: [['barcode', '8934567890120'], ['tags', 'đèn, mới'], ['Màu sắc', 'Đỏ'], ['Bảo hành', '12 tháng']] },
    { code: 'L2', says: [['tags', 'đèn, mới'], ['Màu sắc', 'Xanh'], ['Bảo hành', '12 tháng']] },
  ])
  expect(factsOf([{ body_html, options: [{ name: 'Title' }], variants: [{ sku: 'L3', option1: 'Default Title' }] }])).toEqual([{ code: 'L3', says: [['Màu sắc', 'Đỏ'], ['Bảo hành', '12 tháng']] }])
})
it('reads every page, waits when it is asked to, only ever reads, and gives all or nothing', async () => {
  const asked: string[] = []; let held = true
  const ask = async (path: string, { method }: { method?: string }) => {
    asked.push(`${method} ${new URLSearchParams(path.split('?')[1]).get('page')}`); const page = Number(new URLSearchParams(path.split('?')[1]).get('page'))
    if (page === 2 && held) { held = false; throw new Unsure('Haravan: 429', 1) }
    return { products: Array.from({ length: page === 1 ? 50 : 3 }, (_, n) => ({ variants: [{ sku: `${page}-${n}` }] })) }
  }
  expect(await readFacts(ask, new AbortController().signal)).toHaveLength(53); expect(asked).toEqual(['GET 1', 'GET 2', 'GET 2'])
  await expect(readFacts(async () => { throw new Unsure('Haravan: 500') }, new AbortController().signal)).rejects.toThrow('500')
})
