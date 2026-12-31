// uihub: easyui:ai-response
// The answer reader: what a model types by habit is drawn as text, lists and tables; nothing it types becomes HTML,
// a link or an image, and the record tags it was told to cite are taken out of the sentence.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { answerBlocks, isFigure, plainAnswer } from '../src/ai-answer/answer-blocks.ts'
import { AnswerText } from '../src/ai-answer/ai-answer.tsx'

const html = (text: string) => renderToStaticMarkup(createElement(AnswerText, { text }))

describe('AnswerText', () => {
  it('a real answer: bold figures, no stars, no record tag', () => {
    const out = html('Hôm nay bán được **12.450.000 ₫** từ 7 đơn [report:summary].\n\nTiền mặt: **3.200.000 ₫** [cash:summary, debt:summary]')
    expect(out).toBe('<p><span>Hôm nay bán được <strong>12.450.000 ₫</strong> từ 7 đơn.</span></p><p><span>Tiền mặt: <strong>3.200.000 ₫</strong></span></p>')
  })

  it('a list straight after its lead-in line, with no blank line between', () => {
    expect(html('Ba việc cần làm:\n- Gọi **NCC An Phát**\n* Duyệt đơn\n• Kiểm kho')).toBe(
      '<p><span>Ba việc cần làm:</span></p><ul><li>Gọi <strong>NCC An Phát</strong></li><li>Duyệt đơn</li><li>Kiểm kho</li></ul>')
  })

  it('a numbered list keeps the number it starts at; a heading is a line of bold text, not a page heading', () => {
    expect(html('### Kết quả\n3. Ba\n4) Bốn')).toBe('<p class="aa-heading">Kết quả</p><ol start="3"><li>Ba</li><li>Bốn</li></ol>')
  })

  it('a table: header row, figures right-aligned, the rule row gone', () => {
    const out = html('| SKU | Tồn | Ghi chú |\n|---|---:|:--|\n| A-01 | 1.200 | còn **đủ** |\n| B-02 | 0 | hết |')
    expect(out).toContain('<thead><tr><th scope="col">SKU</th><th scope="col">Tồn</th><th scope="col">Ghi chú</th></tr></thead>')
    expect(out).toContain('<tr><td>A-01</td><td data-figure="true">1.200</td><td>còn <strong>đủ</strong></td></tr>')
    expect(out).not.toContain('---')
    expect(answerBlocks('| a | b |\n| c | d |')[0]).toMatchObject({ kind: 'table', head: null })
  })

  it('never HTML, never a link, never an image from the model', () => {
    const out = html('<img src=x onerror=alert(1)> xem [báo cáo](https://evil.example/a_(b)) ![x](https://evil.example/p.png) <script>1</script>')
    expect(out).not.toMatch(/<img|<a |<script|href|evil\.example/)
    expect(out).toContain('&lt;img src=x onerror=alert(1)&gt; xem báo cáo x &lt;script&gt;1&lt;/script&gt;')
  })

  it('only a record id is hidden: ordinary brackets stay', () => {
    expect(plainAnswer('Giá [đã gồm VAT] là 5 [price:A-01] và [ghi chú: xem lại] 【inv:B-02】.')).toBe('Giá [đã gồm VAT] là 5 và [ghi chú: xem lại].')
    expect(plainAnswer('Mảng [1, 2] và [a:b; c:d] hết')).toBe('Mảng [1, 2] và hết')
    // what the live model typed on 10 Nov: the id behind the word "nguồn"
    expect(plainAnswer('Hôm nay doanh thu thuần đạt 8.365.540 VNĐ. [nguồn: cash:summary]')).toBe('Hôm nay doanh thu thuần đạt 8.365.540 VNĐ.')
    expect(plainAnswer('Nợ quá hạn 8,4 tr (Source: debt:summary, cust:KH001) và (xem bảng: dưới) (a:b)')).toBe('Nợ quá hạn 8,4 tr và (xem bảng: dưới) (a:b)')
  })

  it('marks still being typed stay as typed; stars in arithmetic are not bold; a rule line draws nothing', () => {
    expect(html('Đang tính **12.4')).toBe('<p><span>Đang tính **12.4</span></p>')
    expect(html('2 ** 3 ** 4 và 5 * 6')).toBe('<p><span>2 ** 3 ** 4 và 5 * 6</span></p>')
    expect(html('Trên\n\n---\n\nDưới `mã` __đậm__')).toBe('<p><span>Trên</span></p><p><span>Dưới <code>mã</code> <strong>đậm</strong></span></p>')
    expect(html('')).toBe('')
  })

  it('one star hugging words is italic (a model wrote "*Oak side table (demo)*" and the stars showed); arithmetic and snake_case stay as typed', () => {
    expect(html('- **OAK-0002** – *Oak side table, 2 drawers (demo)*')).toBe(
      '<ul><li><strong>OAK-0002</strong> – <em>Oak side table, 2 drawers (demo)</em></li></ul>')
    expect(html('Giá 28*1.5 và 2 * 3, công cụ sales_today, *chưa đóng')).toBe('<p><span>Giá 28*1.5 và 2 * 3, công cụ sales_today, *chưa đóng</span></p>')
    expect(html('**Đậm và *nghiêng* trong**')).toBe('<p><span><strong>Đậm và <em>nghiêng</em> trong</strong></span></p>')
  })

  it('a figure is a number or an amount, not a code', () => {
    const cell = (text: string) => isFigure([text])
    expect([cell('1.200'), cell('-12,5%'), cell('3.200.000 ₫'), cell('45 tr')]).toEqual([true, true, true, true])
    expect([cell('A-01'), cell('hết'), cell('—'), cell('2026-11-10 x')]).toEqual([false, false, false, false])
  })
})
