// origin: siso build. Which letters of a name were asked for. "ngu" finds "Nguyễn" and marks "Ngu"; "dong" marks "Đông". Pure.
import { fold } from '../format/format.ts'

export interface Piece { text: string; hit: boolean }

/** The name cut into what was asked for and the rest. The start of a word goes before the middle of one, and a letter keeps its accents. */
export function marked(name: string, asked: string): Piece[] {
  const words = [...new Set(fold(asked).split(/[^\p{L}\p{N}]+/u).filter(Boolean))].sort((a, z) => z.length - a.length)
  if (!words.length || !name) return name ? [{ text: name, hit: false }] : []
  // One entry for each folded letter, with the place in the name it came from. A loose accent belongs to the letter before it.
  let plain = ''
  const from: number[] = []
  let at = 0
  for (const letter of name) {
    const folded = fold(letter)
    for (let n = 0; n < folded.length; n++) from.push(at)
    plain += folded
    at += letter.length
  }
  from.push(name.length)
  const hit = new Uint8Array(plain.length)
  for (const word of words) {
    const starts: number[] = [], inside: number[] = []
    for (let n = plain.indexOf(word); n >= 0; n = plain.indexOf(word, n + 1)) (n === 0 || !/[\p{L}\p{N}]/u.test(plain[n - 1]!) ? starts : inside).push(n)
    for (const n of starts.length ? starts : word.length > 1 ? inside : []) hit.fill(1, n, n + word.length)
  }
  const out: Piece[] = []
  for (let n = 0; n < plain.length;) {
    let end = n + 1
    while (end < plain.length && hit[end] === hit[n]) end++
    const text = name.slice(out.length ? from[n] : 0, from[end])
    if (text) out.push({ text, hit: hit[n] === 1 })
    n = end
  }
  return out.length ? out : [{ text: name, hit: false }]
}
