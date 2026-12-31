// origin: a partner's rules, taken over as code and set on our own tables.
// One code in every way a scanner or a hand gives it: with the scanner's own first letters, with spaces, as 8, 12, 13 or 14 digits. All of them are
// the same thing. A code two things have is never guessed, and one that was read wrongly is not looked for.
import { ean13Check } from '@siso-blocks/bos'

const right = (digits: string) => ean13Check(digits.slice(0, -1).padStart(12, '0').slice(-12)) === Number(digits.at(-1))
/** Said the shortest way it can be: what a till, a shelf and a file compare. */
export function plainCode(said: string): string {
  let code = said.trim().toUpperCase().replace(/^\][A-Z]\d/, ''); if (/^\d[\d\s-]+$/.test(code)) code = code.replace(/[\s-]/g, '')
  if (/^0\d{13}$/.test(code)) code = code.slice(1)
  if (/^00000\d{8}$/.test(code) && right(code)) return code.slice(5)
  return code.replace(/^0(?=\d{12}$)/, '')
}
/** Printed on goods it has twelve or thirteen digits, and the last one follows from the others. This one's does not. */
export const misread = (said: string): boolean => { const code = plainCode(said); return /^\d{12,13}$/.test(code) && !right(code) }
export interface Coded { id: string; codes: readonly string[] }
export type Heard<T> = { one: T } | { many: T[] } | { bad: true } | { none: true }
/** What a code means. `batches`: the code on a box means what is in it. */
export function whatIs<T extends Coded>(all: readonly T[], said: string, batches: readonly { row: string; code: string }[] = []): Heard<T> {
  const code = plainCode(said); if (!code) return { none: true }
  let some = all.filter((one) => one.codes.some((own) => plainCode(own) === code))
  if (!some.length) { const rows = new Set(batches.filter((one) => one.code && plainCode(one.code) === code).map((one) => one.row)); some = all.filter((one) => rows.has(one.id)) }
  return some.length === 1 ? { one: some[0]! } : some.length ? { many: some } : misread(code) ? { bad: true } : { none: true }
}
