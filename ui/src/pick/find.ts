// origin: siso build. Which rows fit what was typed, the best first. Accents do not matter ("da nang" finds "Đà Nẵng"), every word must be there,
// and a row whose name starts with the words stands above one that only holds them.
import { fold } from '../format/format.ts'

export interface Findable { label: string; hint?: string; keywords?: readonly string[] }

const wordsOf = (said: string): string[] => fold(said).split(/\s+/).filter(Boolean)
function rank(one: Findable, said: string, words: readonly string[]): number {
  const name = fold(one.label)
  if (!words.every((word) => name.includes(word) || (!!one.hint && fold(one.hint).includes(word)) || !!one.keywords?.some((key) => fold(key).includes(word)))) return -1
  if (name === said) return 5
  if (name.startsWith(said)) return 4
  if (words.every((word) => name.startsWith(word) || name.includes(` ${word}`))) return 3
  return words.every((word) => name.includes(word)) ? 2 : 1
}
/** The rows that fit, best first; rows that fit equally well keep their order. Nothing typed: all of them. */
export function found<T extends Findable>(rows: readonly T[], typed: string): readonly T[] {
  const words = wordsOf(typed), said = words.join(' ')
  if (!words.length) return rows
  return rows.map((one) => ({ one, is: rank(one, said, words) })).filter((each) => each.is >= 0).sort((a, b) => b.is - a.is).map((each) => each.one)
}
/** The name cut where the typed words stand in it, to draw them stronger: [text, isTyped][]. */
export function lit(name: string, typed: string): [string, boolean][] {
  const words = wordsOf(typed)
  if (!words.length) return [[name, false]]
  const letters = [...name.normalize('NFC')], plain = letters.map((one) => fold(one) || one), on = letters.map(() => false)
  // One folded letter for one written: "Đ" is one place, "ß" may be two, so the places are counted and not guessed.
  const from: number[] = [], text = plain.map((one, n) => { for (let i = 0; i < one.length; i++) from.push(n); return one }).join('')
  for (const word of words) { const at = text.startsWith(word) ? 0 : text.indexOf(` ${word}`) >= 0 ? text.indexOf(` ${word}`) + 1 : text.indexOf(word); if (at >= 0) for (let i = at; i < at + word.length; i++) on[from[i]!] = true }
  const out: [string, boolean][] = []
  letters.forEach((one, n) => { const last = out.at(-1); if (last && last[1] === on[n]) last[0] += one; else out.push([one, on[n]!]) })
  return out
}
/** Typing with no field open: the next row that starts with the letters. The same letter again goes on to the next one. */
export function ahead(rows: readonly (Findable & { disabled?: boolean })[], letters: string, from: number): number {
  const said = fold(letters), same = said.length > 1 && [...said].every((one) => one === said[0]), word = same ? said[0]! : said
  const start = said.length === 1 || same ? from + 1 : Math.max(from, 0)
  for (let n = 0; n < rows.length; n++) { const at = (start + n) % rows.length, one = rows[at]!; if (!one.disabled && fold(one.label).startsWith(word)) return at }
  return -1
}
