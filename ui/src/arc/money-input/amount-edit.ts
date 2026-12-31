// uihub: arc:money-input (our edit rule; the field in money-input.tsx calls it, the tests walk it key by key)
// An amount is edited as DIGITS, not as the text on the screen. The screen text has separators the person never types
// (570.000), and the browser's own caret rule for an edit in the middle of it is what moved the caret and put a digit
// in the wrong place. So a keystroke is turned into "which digits are selected, what replaces them", worked out
// on the digits alone; the field then writes the new text and puts the caret after the same count of digits.

/** A digit, or the decimal mark: what an amount is made of. Group marks and spaces are only dressing. */
export const isSignificant = (char: string, decimal: string) => /\d/.test(char) || char === decimal

/** How many digits (and decimal marks) lie before `position` in the text on the screen. */
export function significantBefore(text: string, position: number, decimal: string) {
  let seen = 0
  for (let index = 0; index < Math.min(position, text.length); index++) if (isSignificant(text[index]!, decimal)) seen++
  return seen
}

/** Where the caret goes in `text` to stand after `count` digits: just behind the count-th digit, never on a separator. */
export function positionAfter(text: string, count: number, decimal: string) {
  if (count <= 0) return 0
  let seen = 0
  for (let index = 0; index < text.length; index++) if (isSignificant(text[index]!, decimal) && ++seen === count) return index + 1
  return text.length
}

export type AmountEdit = { kind: 'insert'; text: string } | { kind: 'backspace' } | { kind: 'delete' }

/** The browser's `beforeinput` kinds the field takes over. Anything else (a composition, a drop, an autocorrect) is read back from the box. */
export function editOfInput(inputType: string, data: string | null): AmountEdit | null {
  switch (inputType) {
    case 'insertText': return data === null ? null : { kind: 'insert', text: data }
    case 'deleteContentBackward': return { kind: 'backspace' }
    case 'deleteContentForward': return { kind: 'delete' }
    case 'deleteByCut': case 'deleteContent': return { kind: 'delete' }
    default: return null
  }
}

/**
 * The digits an edit leaves, and how many digits the caret stands behind. `text` is the box as shown, `start`/`end` its
 * selection. A key that adds no digit (a ".", a space, a "," in a whole-đồng field) leaves the text and the caret alone: the
 * field reads `raw` back through its own rules (the same as typing), so what is kept is decided in one place.
 */
export function applyEdit(text: string, start: number, end: number, edit: AmountEdit, decimal: string): { raw: string; caret: number } {
  const digits = [...text].filter((char) => isSignificant(char, decimal)).join('')
  const from = significantBefore(text, Math.min(start, end), decimal)
  const to = significantBefore(text, Math.max(start, end), decimal)
  if (edit.kind === 'insert') {
    const inserted = edit.text
    return { raw: digits.slice(0, from) + inserted + digits.slice(to), caret: from + inserted.length }
  }
  if (from < to) return { raw: digits.slice(0, from) + digits.slice(to), caret: from }
  if (edit.kind === 'backspace') return from === 0 ? { raw: digits, caret: 0 } : { raw: digits.slice(0, from - 1) + digits.slice(from), caret: from - 1 }
  return { raw: digits.slice(0, from) + digits.slice(from + 1), caret: from }
}
