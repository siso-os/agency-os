// The amount field edits the digits, not the text on the screen. This walks the pure rule key by key:
// a keystroke is "which digits are selected, what replaces them", and the caret is a count of digits, never a position
// in text that has dots in it. vi-VN: "." groups, "," is the decimal mark (a whole-đồng field drops it).
import { describe, expect, it } from 'vitest'
import { applyEdit, editOfInput, positionAfter, significantBefore, type AmountEdit } from '../src/arc/money-input/amount-edit.ts'

const D = ',' // vi-VN decimal mark

/** The screen text of a digit string, as the field draws it in vi-VN (groups of three with a dot). */
const shown = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
/** What the field keeps of `raw` for whole đồng: the digits, no leading zeros. */
const keep = (raw: string) => raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '')

/** One key on a field showing `digits`, caret after `at` digits (a range when `to` is given); returns the digits and the caret in digits. */
function press(digits: string, at: number, edit: AmountEdit, to = at) {
  const text = shown(digits)
  const place = (count: number) => positionAfter(text, count, D)
  const { raw, caret } = applyEdit(text, place(at), place(to), edit, D)
  const next = keep(raw)
  // the caret counts digits before it in the raw, then in what was kept (a dropped "." takes none)
  const dropped = raw.slice(0, caret).replace(/\d/g, '').length
  return { digits: next, caret: Math.min(next.length, caret - dropped) }
}
const type = (text: string, start = { digits: '', caret: 0 }) => [...text].reduce((s, ch) => press(s.digits, s.caret, { kind: 'insert', text: ch }), start)

describe('the digits of a screen position', () => {
  it('counts only digits before a position, whatever dots stand between', () => {
    expect(significantBefore('1.250.000', 0, D)).toBe(0)
    expect(significantBefore('1.250.000', 2, D)).toBe(1) // 1.|250.000
    expect(significantBefore('1.250.000', 5, D)).toBe(4) // 1.250|.000
    expect(significantBefore('1.250.000', 99, D)).toBe(7)
  })

  it('puts a caret behind the count-th digit, not on a dot', () => {
    expect(positionAfter('570.000', 3, D)).toBe(3) // 570|.000
    expect(positionAfter('570.000', 4, D)).toBe(5) // 570.0|00
    expect(positionAfter('570.000', 0, D)).toBe(0)
    expect(positionAfter('570.000', 9, D)).toBe(7)
  })
})

describe('typing key by key', () => {
  it.each(['570.000', '570000', '570,000', '570 000', '570.000 ₫', '₫ 570.000'])('%j reads 570000, one key at a time', (typed) => {
    expect(type(typed).digits).toBe('570000')
  })

  it('never makes a decimal of a dot in a whole-đồng field', () => {
    expect(type('1.5').digits).toBe('15')
    expect(type('0,5').digits).toBe('5')
  })

  it('a digit typed in the middle lands where the caret is, the caret stays after it', () => {
    expect(press('570000', 0, { kind: 'insert', text: '1' })).toEqual({ digits: '1570000', caret: 1 })
    expect(press('570000', 2, { kind: 'insert', text: '9' })).toEqual({ digits: '5790000', caret: 3 })
  })

  it('a "." typed in the middle changes nothing and keeps the caret, so the next digit goes where the person is', () => {
    const afterDot = press('570000', 3, { kind: 'insert', text: '.' })
    expect(afterDot).toEqual({ digits: '570000', caret: 3 })
    expect(press(afterDot.digits, afterDot.caret, { kind: 'insert', text: '9' }).digits).toBe('5709000') // not 5700009
  })

  it('typing over a selection replaces just the selected digits', () => {
    expect(press('570000', 0, { kind: 'insert', text: '9' }, 2)).toEqual({ digits: '90000', caret: 1 })
    expect(press('570000', 0, { kind: 'insert', text: '4' }, 6)).toEqual({ digits: '4', caret: 1 })
  })
})

describe('Backspace and Delete', () => {
  it('Backspace right after a dot takes the digit before it', () => {
    expect(press('570000', 3, { kind: 'backspace' })).toEqual({ digits: '57000', caret: 2 })
  })

  it('Backspace in the middle of a number keeps the caret in place', () => {
    expect(press('570000', 2, { kind: 'backspace' })).toEqual({ digits: '50000', caret: 1 })
    expect(press('570000', 0, { kind: 'backspace' })).toEqual({ digits: '570000', caret: 0 })
  })

  it('Delete takes the digit after the caret, over a dot too', () => {
    expect(press('570000', 3, { kind: 'delete' })).toEqual({ digits: '57000', caret: 3 })
    expect(press('570000', 6, { kind: 'delete' })).toEqual({ digits: '570000', caret: 6 })
  })

  it('either key on a selection removes the selection and nothing else', () => {
    expect(press('570000', 1, { kind: 'backspace' }, 4)).toEqual({ digits: '500', caret: 1 })
    expect(press('570000', 1, { kind: 'delete' }, 4)).toEqual({ digits: '500', caret: 1 })
  })

  it('rubbing a price out from the end leaves the field empty after six keys', () => {
    let s = { digits: '570000', caret: 6 }
    for (let i = 0; i < 6; i++) s = press(s.digits, s.caret, { kind: 'backspace' })
    expect(s.digits).toBe('')
  })
})

describe('which browser edits the field takes over', () => {
  it('takes a typed character and the delete keys, leaves a composition, a drop and a replacement to the box', () => {
    expect(editOfInput('insertText', '5')).toEqual({ kind: 'insert', text: '5' })
    expect(editOfInput('deleteContentBackward', null)).toEqual({ kind: 'backspace' })
    expect(editOfInput('deleteContentForward', null)).toEqual({ kind: 'delete' })
    expect(editOfInput('deleteByCut', null)).toEqual({ kind: 'delete' })
    expect(editOfInput('insertCompositionText', '57')).toBeNull()
    expect(editOfInput('insertFromDrop', '57')).toBeNull()
    expect(editOfInput('insertReplacementText', '57')).toBeNull()
    expect(editOfInput('insertText', null)).toBeNull()
  })
})
