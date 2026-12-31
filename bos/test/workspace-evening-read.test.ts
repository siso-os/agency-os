// Comments of an evening live: which are a claim, of what and how many, which are not, and how a pasted page falls into comments.
import { describe, expect, it } from 'vitest'
import { codeOf, linesIn, nextCode, phoneIn, readWord } from '../workspace/src/evening/read.ts'

const SHOWN = ['A12', 'B3', 'NF7', 'C1', 'A3'], read = (said: string, more = {}) => readWord(said, SHOWN, { most: 10, ...more }), says = (said: string, more = {}) => { const one = read(said, more); return [one.is, one.parts.map(({ code, n }) => `${code} ${n}`).join(', '), one.phone].filter(Boolean).join(' | ') }

describe('one comment', () => {
  it.each([
    ['A12', 'A12 1'], ['a12', 'A12 1'], ['A12 x2', 'A12 2'], ['A12x2', 'A12 2'], ['A12 X 3', 'A12 3'], ['A12*2', 'A12 2'], ['A12 × 2', 'A12 2'], ['A12 2', 'A12 2'], ['A12 - 2', 'A12 2'], ['2 A12', 'A12 2'], ['A 12', 'A12 1'], ['A12 + B3', 'A12 1, B3 1'],
    ['A12 x2, B3 x1', 'A12 2, B3 1'], ['A12 x2 B3', 'A12 2, B3 1'], ['A12, A12', 'A12 2'], ['2 x A12, 3 x B3', 'A12 2, B3 3'], ['2 cái A12, 3 cái B3', 'A12 2, B3 3'], ['chốt A12 2 cái', 'A12 2'], ['Chốt đơn A12 sl 3', 'A12 3'], ['chot a12 sl2', 'A12 2'], ['A12 số lượng 4', 'A12 4'], ['lấy A12 2c', 'A12 2'],
    ['2 cái A12', 'A12 2'], ['mình lấy 1 A12 nhé', 'A12 1'], ['A12 hai cái', 'A12 2'], ['A12 hai', 'A12 2'], ['đặt NF7 3 bộ', 'NF7 3'], ['em lấy c1 ạ', 'C1 1'], ['chốt A12 nha shop 😍', 'A12 1'], ['chốt A12 sau nhé', 'A12 1'], ['chốt A12 size 38', 'A12 1'],
    ["I'll take two A12", 'A12 2'], ['lấy hai A12', 'A12 2'], ['two pcs A12 please', 'A12 2'], ['A12 two', 'A12 2'], ['mine! A3', 'A3 1'], ['A3 and B3 for me', 'A3 1, B3 1'], ['sold B3 x 2 pcs', 'B3 2'], ['Ａ１２ x２', 'A12 2'],
  ])('claims %s', (said, want) => expect(says(said)).toBe(`claim | ${want}`))
  it.each([
    ['A12 0912345678', 'claim | A12 1 | 0912345678'], ['A12 x2 sdt 0912.345.678', 'claim | A12 2 | 0912.345.678'], ['+84 912 345 678 chốt A12', 'claim | A12 1 | +84 912 345 678'], ['0912345678 A12', 'claim | A12 1 | 0912345678'], ['A12 84912345678', 'claim | A12 1 | 84912345678'],
    ['A3 2 0912345678', 'claim | A3 2 | 0912345678'], ['0912345678 2 A3', 'claim | A3 2 | 0912345678'], ['A3 x2 (415) 555-0134', 'claim | A3 2 | (415) 555-0134'], ['0912345678', 'phone | 0912345678'],
  ])('never counts a telephone: %s', (said, want) => expect(says(said)).toBe(want))
  it.each([
    ['A12 giá bao nhiêu?', 'asks'], ['A12 còn không shop', 'asks'], ['A12 ib', 'asks'], ['A12 tư vấn giúp em', 'asks'], ['how much is A12', 'asks'], ['A3?', 'asks'], ['is A3 still available', 'asks'], ['hủy A12', 'cancel'], ['không lấy B3 nữa', 'cancel'], ['cancel A3 please', 'cancel'], ["I don't want A3", 'cancel'], ['cancel A3 and B3', 'cancel'],
    ['cancel A3, I take B3', 'asks'], ['thôi lấy A12', 'asks'], ['A12 x100', 'much'], ['đẹp quá shop ơi', 'other'], ['Z99 x2', 'other'], ['give me a 3', 'other'], ['A3.', 'claim'], ['A3 50%?', 'asks'], ['ABA12', 'other'], ['A123', 'other'], ['A12 x0', 'other'], ['', 'other'],
  ])('%s is %s', (said, want) => expect(read(said).is).toBe(want))
  it('asks for more than a code where the house wants it', () => { expect(read('A12', { strict: true }).is).toBe('asks'); expect(says('chốt A12', { strict: true })).toBe('claim | A12 1'); expect(says('A12 x2', { strict: true })).toBe('claim | A12 2') })
  it('takes as many as the house lets', () => { expect(says('A12 x12', { most: 20 })).toBe('claim | A12 12'); expect(read('A12 x12').is).toBe('much') })
  it('stays quick with a wall of text', () => { const at = performance.now(); read('0 12 34 '.repeat(4000)); read('A12 x '.repeat(4000)); linesIn('a '.repeat(20_000)); expect(performance.now() - at).toBeLessThan(1500) })
})
describe('codes and numbers', () => {
  it('reads a code however it is typed', () => { expect(codeOf(' a 12 ')).toBe('A12'); expect(codeOf('12A')).toBeUndefined(); expect(codeOf('ABCD1')).toBeUndefined() })
  it('gives the next one', () => { expect(nextCode([])).toBe('A1'); expect(nextCode(['A1', 'A2'])).toBe('A3'); expect(nextCode(['A2', 'B9', 'A1'])).toBe('A3'); expect(nextCode(['NF7'])).toBe('NF8') })
  it('takes the first number out', () => expect(phoneIn('gọi 0987 654 321 nhé')).toEqual({ phone: '0987 654 321', rest: 'gọi  ;  nhé' }))
})
describe('a pasted page', () => {
  it('reads names before a colon, behind a tab, and on a line of their own', () => {
    expect(linesIn('Kim: A3 x2\n[20:14] Lan Vu: B3\n20:15 Minh: hủy A3').comes.map(({ who, words }) => [who, words])).toEqual([['Kim', 'A3 x2'], ['Lan Vu', 'B3'], ['Minh', 'hủy A3']])
    expect(linesIn('Kim\tA3\nLan\tB3 2').comes.map(({ who, words }) => [who, words])).toEqual([['Kim', 'A3'], ['Lan', 'B3 2']])
    expect(linesIn('Kim\nA3 x2\nLike\nReply\n2m\nLan Vu\nB3\nThích\nTrả lời\n3 phút').comes.map(({ who, words }) => [who, words])).toEqual([['Kim', 'A3 x2'], ['Lan Vu', 'B3']])
  })
  it('says which it could not place', () => expect(linesIn('Kim: A3\nA3: x2\nhttps://a.example/x').left).toEqual(['A3: x2', 'https://a.example/x']))
  it('knows a comment again, and tells two of the same apart', () => {
    const first = linesIn('Kim: A3\nLan: B3'), more = linesIn('Kim: A3\nLan: B3\nKim: A3\nMinh: A3'), ids = (all: typeof first) => all.comes.map((one) => one.id)
    expect(ids(more).slice(0, 2)).toEqual(ids(first)); expect(new Set(ids(more)).size).toBe(4)
  })
})
