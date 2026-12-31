// origin: a partner's rule, taken over as code. The words on a transfer that pays several bills at once: the numbers of all of them while a bank still
// takes that many letters, else the customer's own code. Whoever reads the line of the bank finds them either way.
import { stripDiacritics } from '../base/fold.ts'

export const MOST = 25
/** What every bank passes on: letters without marks, figures and a dash. */
export const plainly = (words: string) => stripDiacritics(words).replace(/[^A-Za-z0-9-]/g, '')
export function noteFor(code: string, numbers: readonly string[]): string {
  const all = numbers.map(plainly)
  // A number with nothing left of it, or two that became one, would name the wrong bill.
  if (all.length && all.every(Boolean) && new Set(all).size === all.length) { const joined = all.join('-'); if (joined.length <= MOST) return joined }
  return plainly(code).slice(0, MOST)
}
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
/** A name for a customer that is easy to type: no 0 and O, no 1 and I. */
export function newCode(taken: ReadonlySet<string>): string { for (;;) { const code = `C${[...crypto.getRandomValues(new Uint8Array(6))].map((one) => LETTERS[one % LETTERS.length]).join('')}`; if (!taken.has(code)) return code } }
