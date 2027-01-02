// origin: siso build. One line of a supplier that says several colours: "Đen, đỏ, xanh" in its colour column, "(đen/đỏ/xanh)" in its name. Each colour is a
// product of its own. This only reads what stands there and says what it is not sure of. It never decides: "black/red" can be one thing in two colours.
import { fold } from '../../base/fold.ts'
import { COLOUR_PLAIN, COLOUR_WORDS } from './known.ts'
import { coloursIn, setOf } from './side.ts'

/** Why somebody has to look first. `mixed`: it may be one thing in two colours. `set`: as many pieces as colours, so perhaps one of each. `unknown`: a word
 *  between them that is no colour we know. `loose`: they stand in the name with nothing around them. */
export type ColourDoubt = 'mixed' | 'set' | 'unknown' | 'loose'
export interface ColourList { /** As they wrote them, in their order. */ colours: string[]; from: 'cell' | 'name'; /** The words it was read from. */ said: string; doubt?: ColourDoubt }
/** As many as one product can have (`MOST` in `goods/kinds.ts`). */
const MOST = 50
const HARD = /[,;/|\n、，]|\s[-–]\s/u, SEP = /\s*(?:[,;/|&+\n、，]|\s[-–]\s|\s(?:và|va|and|und)\s)\s*/iu
const WORD = '(?<![\\p{L}\\p{N}])(?:màu\\s+sắc|mau\\s+sac|màu|mầu|mau|colou?rs?)\\s*[:\\-]?\\s*'
const LEAD = new RegExp(`^${WORD}`, 'iu'), LEFT_OVER = new RegExp(`${WORD}$`, 'iu'), AFTER = new RegExp(`${WORD}([^()\\[\\]{}]+)`, 'giu')
const read = (text: string) => { const plainly = coloursIn(text, false); return plainly.size ? plainly : coloursIn(text, true) }
const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()
const label = (said: string) => { const word = tidy(said.replace(LEAD, '')), low = word === word.toUpperCase() ? word.toLowerCase() : word; return low.charAt(0).toLocaleUpperCase('vi') + low.slice(1) }

function listIn(said: string, from: ColourList['from']): ColourList | undefined {
  const parts = said.split(SEP).map(label).filter(Boolean); if (parts.length < 2) return
  const colours = new Map<string, string>(); let known = 0, doubt: ColourDoubt | undefined = HARD.test(said) ? undefined : 'mixed'
  for (const part of parts) {
    // "Kem" alone is ice cream as well; among colours it is cream.
    const n = read(part).size || Number(/^kem$/iu.test(part))
    if (n) known++; else if (/\d/.test(part) && from === 'name') continue
    if (n > 1) doubt = 'mixed'; else if (!n) doubt ??= 'unknown'
    if (n || (from === 'cell' && !/\d/.test(part))) colours.set(fold(part), colours.get(fold(part)) ?? part)
  }
  if (colours.size < 2 || colours.size > MOST || known < (from === 'cell' ? 1 : 2)) return
  return { colours: [...colours.values()], from, said, ...(doubt ? { doubt } : {}) }
}
/** Its own column says one colour, and only that one. */
export const oneColour = (cell = ''): boolean => !!cell.trim() && !listIn(cell.trim(), 'cell') && read(cell).size === 1
const isColour = (word: string, bare: boolean) => COLOUR_WORDS.has(word) || (bare && COLOUR_PLAIN.has(word))
/** "Kettle black/red": colours with a mark between them and nothing around. */
function looseIn(name: string): ColourList | undefined {
  const all = [...name.normalize('NFC').matchAll(/[\p{L}\p{M}]+|[,;/|&+]/gu)].map((one) => ({ word: one[0].toLowerCase(), at: one.index, end: one.index + one[0].length })), bare = !/[^\x00-\x7f]/.test(name)
  const colourAt = (n: number) => { const one = all[n], next = all[n + 1]; if (!one) return 0; return next && isColour(`${one.word} ${next.word}`, bare) ? 2 : isColour(one.word, bare) ? 1 : 0 }
  for (let from = 0; from < all.length; from++) {
    let size = colourAt(from), last = from + size - 1, many = 1; if (!size) continue
    while (/^[,;/|&+]$/.test(all[last + 1]?.word ?? '') && (size = colourAt(last + 2))) { last += 1 + size; many++ }
    if (many > 1) { const found = listIn(name.normalize('NFC').slice(all[from]!.at, all[last]!.end), 'name'); return found && { ...found, doubt: found.doubt ?? 'loose' } }
    from = last
  }
  return
}
/** The colours a line says, or nothing where it says one or none. Its own column counts before its name. */
export function coloursOf(name: string, cell = ''): ColourList | undefined {
  const inName = [...name.matchAll(/[([{]([^)\]}]*)[)\]}]/gu), ...name.matchAll(AFTER)].map((one) => one[1] ?? '')
  let found = cell.trim() ? listIn(cell.trim(), 'cell') : undefined
  // Its column says one colour: that is the one it is, and the name lists what the others come in.
  if (!found && read(cell).size) return
  for (const said of inName) found ??= listIn(said, 'name')
  found ??= looseIn(name)
  return found && !found.doubt && setOf(name).includes(found.colours.length) ? { ...found, doubt: 'set' } : found
}
/** Its name without any of those colours: what they all have in common. */
export function nameWithout(name: string, { from, said, colours }: ColourList): string {
  const whole = tidy(name.normalize('NFC')); let left = whole
  if (from === 'name') { const at = left.indexOf(tidy(said.normalize('NFC'))); if (at >= 0) left = `${left.slice(0, at).replace(LEFT_OVER, '')} ${left.slice(at + tidy(said).length)}` }
  // "Black kettle" beside a column that says black, red and blue.
  else for (const colour of colours) left = left.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:màu\\s+)?${colour.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu'), ' ')
  return tidy(left.replace(/[([{]\s*[)\]}]/g, ' ')).replace(/[\s,;/|:–-]+$/u, '').replace(/^[\s,;/|:–-]+/u, '') || whole
}
/** "Kettle" in red. A name that ends in that colour already stays as it is. */
export const nameIn = (name: string, colour: string) => `${name}, ${colour}`
