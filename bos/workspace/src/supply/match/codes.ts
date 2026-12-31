// origin: a partner's matching engine, taken over as code. Codes on a line: the number under the bars, the maker's own, and how near two names are.
import { fold } from '../../base/fold.ts'
import { COLOUR_TAIL, COLOUR_WORDS, COMMON, FILL, KIND_WORDS } from './known.ts'

/** A code without its spaces, dots, dashes and slashes. */
export const plain = (code: string | null | undefined) => (code ?? '').toUpperCase().replace(/[\s.\-_/]/g, '')

/** The number under the bars, 14 long, or nothing when its last figure is wrong or a shop printed it for itself. */
export function gtin(said: string | null | undefined): string | undefined {
  const code = (said ?? '').replace(/[\s-]/g, '')
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return undefined
  const full = code.padStart(14, '0'), sum = [...full.slice(0, 13)].reduce((all, one, n) => all + Number(one) * (n % 2 ? 1 : 3), 0)
  // 02, 04 and 20 to 29 are a shop's own labels, weighed goods most of all.
  return (10 - (sum % 10)) % 10 === Number(full[13]) && !/^0*$/.test(full) && !(code.length !== 8 && /^0(2|02|04)/.test(full)) ? full : undefined
}
/** The first good one a line carries: under its own heading, in a cell nobody named, as the supplier's code, or in the name. Outside its own column it is 12
 *  figures or more, for eight in a free cell are a price as often. */
export function findGtin(line: { barcode?: string; code?: string; name?: string; cells?: readonly string[] }): string | undefined {
  const long = (said: string | undefined) => (said && said.replace(/\D/g, '').length >= 12 && gtin(said) ? said.replace(/[\s-]/g, '') : undefined)
  if (gtin(line.barcode)) return line.barcode!.replace(/[\s-]/g, '')
  for (const cell of line.cells ?? []) if (long(cell)) return long(cell)
  return long(line.code) ?? (line.name?.match(/(?<!\d)\d{12,14}(?!\d)/g) ?? []).find((one) => gtin(one))
}

const MEASURED = /^(BTU|MAH|AH|WH?|KW|ML|CL|L|LIT|LITRES?|LITERS?|CM|MM|M|G|KG|MG|LBS?|OZ|VND|USD|EUR|GBP|D|K|V|HZ|MHZ|GHZ|RPM|INCH|IN|PCS?|CAI|CHIEC|GB|TB|MB|LM|LUMEN)$/
/** A model written as a plain number: five to nine figures standing alone, no measure behind them, no phone, no price. */
export function numbersIn(name: string): string[] {
  const text = fold(name).toUpperCase(), out: string[] = []
  for (const found of text.matchAll(/(?<![\p{L}\p{N}.,/-])(\d{5,9})(?![\p{L}\p{N}]|[.,]\d|-\d|\/\d)/gu)) {
    const [, said = ''] = found, after = /^\s*(\p{L}+)/u.exec(text.slice(found.index + said.length))?.[1] ?? ''
    if (!MEASURED.test(after) && !(said.length >= 8 && said.startsWith('0')) && !(said.length === 8 && gtin(said)) && !out.includes(said)) out.push(said)
  }
  return out
}
const known = (word: string) => FILL.has(word) || COMMON.has(word) || COLOUR_WORDS.has(word) || KIND_WORDS.has(word) || [...KIND_WORDS.keys()].some((one) => one.includes(' ') && one.split(' ').includes(word))
/** A code in letters alone, from a column that is for codes: in groups ("H-AA-BBEC") or in capitals, and no word anybody knows. */
export function lettersOnly(said: string | null | undefined): string | undefined {
  const text = (said ?? '').trim(), code = plain(text)
  if (code.length < 5 || !/^[A-Z]+$/.test(code) || !(/[A-Za-z][\s.\-_/]+[A-Za-z]/.test(text) || text === text.toUpperCase())) return undefined
  return fold(text).split(/[^a-z]+/).filter(Boolean).every(known) ? undefined : code
}
/** Those of one brand's own codes in letters that a name spells out, in up to four words. */
export function lettersIn(words: readonly string[], list: ReadonlySet<string> | undefined): string[] {
  const out = new Set<string>()
  if (list?.size) words.forEach((_, from) => { let joined = ''; for (let n = 0; n < 4 && from + n < words.length; n++) { joined += words[from + n]; if (joined.length >= 5 && list.has(joined)) out.add(joined) } })
  return [...out]
}
/** The colour a maker's code ends in: "CH3011BK" is black. */
export const tailColour = (code: string): string | undefined => (code.length >= 6 ? COLOUR_TAIL[/^[A-Z0-9]*\d([A-Z]{2})$/.exec(code)?.[1] ?? ''] : undefined)

function common(a: string, b: string): number {
  let was = new Uint16Array(b.length + 1), now = new Uint16Array(b.length + 1)
  for (let i = 1; i <= a.length; i++) { for (let j = 1; j <= b.length; j++) now[j] = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? was[j - 1]! + 1 : Math.max(was[j]!, now[j - 1]!); [was, now] = [now, was] }
  return a.length ? was[b.length]! : 0
}
const near = (off: number, long: number) => (long ? 100 * (1 - off / long) : 100), apart = (a: string, b: string) => a.length + b.length - 2 * common(a, b)
const words = (text: string) => text.split(' ').filter(Boolean)
/** How alike two names are, whatever the order of their words, 0 to 100. */
export const alikeWhole = (a: string, b: string): number => { const x = words(a).sort().join(' '), y = words(b).sort().join(' '); return near(apart(x, y), x.length + y.length) }
/** The same, where one name may say more than the other: "Kettle Z4" and "Kettle Z4 steel 1.7 l" are 100. */
export function alike(a: string, b: string): number {
  const x = new Set(words(a)), y = new Set(words(b))
  if (!x.size || !y.size) return 0
  const both = [...x].filter((one) => y.has(one)), left = [...x].filter((one) => !y.has(one)).sort().join(' '), right = [...y].filter((one) => !x.has(one)).sort().join(' ')
  if (both.length && (!left || !right)) return 100
  const base = both.join(' ').length, gap = base ? 1 : 0, withLeft = base + gap + left.length, withRight = base + gap + right.length, all = near(apart(left, right), withLeft + withRight)
  return base ? Math.max(all, near(gap + left.length, base + withLeft), near(gap + right.length, base + withRight)) : all
}
