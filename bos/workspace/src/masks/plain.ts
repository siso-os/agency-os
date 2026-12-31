// origin: siso build. A text as somebody reads it, for looking through: wide letters and digits are the usual ones, every space is a space and every dash a dash,
// and what nobody sees is not there. Two numbers that look the same are the same number then.
const SPACES = '\\u00a0\\u1680\\u2000-\\u200a\\u202f\\u205f\\u3000', DASHES = '\\u2010-\\u2015\\u2212\\ufe58\\ufe63', UNSEEN = '\\u00ad\\u034f\\u061c\\u180e\\u200b-\\u200f\\u202a-\\u202e\\u2060-\\u206f\\ufe00-\\ufe0f\\ufeff'
const ODD = new RegExp(`[${SPACES}${DASHES}${UNSEEN}\\uff01-\\uff5e]|(?![0-9])\\p{Nd}`, 'gu'), SPACE = new RegExp(`[${SPACES}]`), DASH = new RegExp(`[${DASHES}]`), NONE = new RegExp(`[${UNSEEN}]`), DIGIT = /^\p{Nd}$/u
function asRead(one: string): string {
  // One that does not break the line: that a sum was written with it is still to be seen.
  if (SPACE.test(one)) return '\u00a0'
  if (DASH.test(one)) return '-'
  if (NONE.test(one)) return ''
  const plain = one.normalize('NFKC'); if (/^[!-~]$/.test(plain)) return plain
  // A digit of another writing. Every writing has its ten in a row.
  const code = one.codePointAt(0)!; let n = 0; while (n < 9 && DIGIT.test(String.fromCodePoint(code - n - 1))) n += 1
  return String(n)
}
/** `at`: where each character of it stood, when it is not as long as it was. One more for the end. */
export function plainly(given: string): { text: string; at?: number[] } {
  let short = false
  const text = given.replace(ODD, (one) => { const now = one === '\u00a0' ? one : asRead(one); if (now.length !== one.length) short = true; return now })
  if (!short) return { text }
  const at: number[] = []; let from = 0
  for (const one of given.matchAll(ODD)) { for (let n = from; n < one.index; n += 1) at.push(n); from = one.index + one[0].length; if (asRead(one[0])) at.push(one.index) }
  for (let n = from; n <= given.length; n += 1) at.push(n)
  return { text, at }
}
