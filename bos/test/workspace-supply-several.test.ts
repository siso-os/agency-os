// @vitest-environment jsdom
// One line of a supplier that says several colours. Made-up goods and made-up suppliers only.
import { describe, expect, it } from 'vitest'
import { coloursOf, nameWithout } from '../workspace/src/supply/match/colours.ts'

const said = (name: string, cell?: string) => { const one = coloursOf(name, cell); return one && [one.colours.join(' '), one.from, one.doubt ?? 'sure', nameWithout(name, one)] }
describe('the colours one line says', () => {
  it.each([
    ['Ấm siêu tốc Zorix Z10', 'Đen, đỏ, xanh', 'Đen Đỏ Xanh', 'cell', 'sure', 'Ấm siêu tốc Zorix Z10'],
    ['Ấm đen Zorix Z10', 'ĐEN / ĐỎ', 'Đen Đỏ', 'cell', 'sure', 'Ấm Zorix Z10'],
    ['Kelda mug', 'Red; navy blue; white', 'Red Navy blue White', 'cell', 'sure', 'Kelda mug'],
    ['Am sieu toc', 'den, trang, xam', 'Den Trang Xam', 'cell', 'sure', 'Am sieu toc'],
    ['Bình giữ nhiệt Zorix 500ml (đen/đỏ/xanh)', '', 'Đen Đỏ Xanh', 'name', 'sure', 'Bình giữ nhiệt Zorix 500ml'],
    ['Bình Zorix (đen/đỏ) 500ml', '', 'Đen Đỏ', 'name', 'sure', 'Bình Zorix 500ml'],
    ['Gối tựa Zorix (kem/nâu)', '', 'Kem Nâu', 'name', 'sure', 'Gối tựa Zorix'],
    ['Quạt mini Zorix màu trắng, hồng và vàng', '', 'Trắng Hồng Vàng', 'name', 'sure', 'Quạt mini Zorix'],
    ['Quạt Zorix - màu: xanh dương, xanh lá', '', 'Xanh dương Xanh lá', 'name', 'sure', 'Quạt Zorix'],
  ])('%s | %s', (name, cell, colours, from, doubt, rest) => expect(said(name, cell)).toEqual([colours, from, doubt, rest]))
  it.each([
    ['Túi Zorix', 'Xanh, đen đỏ', 'mixed'], ['Túi Zorix', 'Đen + trắng', 'mixed'], ['Túi Zorix', 'đen và trắng', 'mixed'],
    ['Bộ 3 ly (đen/đỏ/xanh)', '', 'set'], ['Kệ Zorix', 'Đen, Rêu khói', 'unknown'], ['Ấm Zorix đen/đỏ', '', 'loose'],
  ])('asks before it takes %s | %s', (name, cell, doubt) => expect(coloursOf(name, cell)?.doubt).toBe(doubt))
  it.each([
    ['Cào lá Zorix', ''], ['Ấm Zorix', 'Đen'], ['Ấm Zorix đen', ''], ['Bình Zorix đen vàng', ''], ['Nồi (20cm/24cm/28cm)', ''], ['Máy làm đá (kem/đá)', ''], ['Dao, kéo và thớt Zorix', ''], ['Ấm Zorix', 'Xanh dương'], ['Ấm Zorix', 'N/A'], ['', ''],
  ])('leaves %s | %s alone', (name, cell) => expect(coloursOf(name, cell)).toBeUndefined())
})
