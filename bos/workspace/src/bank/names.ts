// origin: siso build. Is this name, or this number, in the words of a bank? Banks write without marks, in capitals, cut short and stuck
// together: "NGUYENTHILINH CK", "FASTERPAYMENTINV1042REF".
import { fold } from '../base/fold.ts'

/** Every line is held against every paper of the year, so what a text comes to is worked out once. */
function once<T>(of: (text: string) => T): (text: string) => T { const had = new Map<string, T>(); return (text) => { let one = had.get(text); if (one === undefined) { if (had.size > 4000) had.clear(); had.set(text, one = of(text)) } return one } }
const folded = once(fold), split = once((text) => folded(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean))
export const words = (text: string): string[] => [...split(text)]
/** What a firm is, and how a person is spoken to: not what they are called. */
const TAILS = new Set('ltd limited plc llc llp inc incorporated corp corporation co company gmbh ag kg ug ohg gbr mbh bv nv sa sas sarl sl srl spa ab as oy aps the and und et cong ty tnhh cp mtv dntn ho kinh doanh mr mrs ms miss dr hr mw fa anh chi ong ba'.split(' '))
/** Family names so many people have that one alone says nothing. */
const COMMON = new Set('nguyen tran le pham hoang huynh phan vu vo dang bui do ho ngo duong ly smith jones williams brown taylor davies wilson muller mueller schmidt schneider garcia martinez lopez wang li zhang chen liu kim lee park singh khan patel silva santos'.split(' '))
export const nameWords = (name: string): string[] => { const all = words(name), own = all.filter((one) => one.length > 1 && !TAILS.has(one)); return own.length ? own : all }

/** `whole`: all of the name stands there. `part`: enough of it to think of them. */
export function nameIn(name: string, text: string): 'whole' | 'part' | undefined {
  const own = nameWords(name), there = words(text), set = new Set(there)
  if (!own.length || !there.length) return undefined
  const hits = own.filter((one) => set.has(one)), long = own.join('')
  // One short word can be anybody's first name.
  if (hits.length === own.length) return own.length > 1 || long.length > 4 ? 'whole' : 'part'
  if (long.length > 7 && there.join('').includes(long)) return 'whole'
  const rare = hits.filter((one) => one.length > 2 && !COMMON.has(one)), first = own.some((one) => !set.has(one) && there.some((each) => each.length === 1 && each === one[0]))
  return (rare.length && hits.length * 2 >= own.length) || (hits.length && first) ? 'part' : undefined
}

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** `whole`: the number as it stands on the paper, whatever marks are between. `digits`: its last figures, by themselves. */
export function numberIn(number: string, text: string): 'whole' | 'digits' | undefined {
  const runs = folded(number).match(/\p{L}+|\d+/gu), there = folded(text)
  if (!runs?.some((one) => /\d/.test(one))) return undefined
  const last = runs.findLast((one) => /\d/.test(one))!, plain = last.replace(/^0+(?=\d)/, '')
  if (!there.includes(plain)) return undefined
  const full = runs.map((one) => (/\d/.test(one) ? `0*${one.replace(/^0+(?=\d)/, '')}` : literal(one))).join('[\\W_]*')
  if (runs.length > 1 && new RegExp(`${/\d/.test(runs[0]!) ? '(?<!\\d)' : ''}${full}(?!\\d)`, 'u').test(there)) return 'whole'
  const alone = plain.length > 2 && new RegExp(`(?<![\\p{L}\\d*.,/:-]|\\d[ ])0*${plain}(?![\\d*/:]|[.,-]\\d|[ ]\\d{4})`, 'u').test(there)
  return alone ? (runs.length === 1 ? 'whole' : 'digits') : undefined
}
/** What stays the same from one month to the next: the name, else the words without a figure in them. */
export const signOf = (one: { words: string; who?: string }): string => { const own = nameWords(one.who ?? '').filter((each) => !/\d/.test(each)); return (own.length ? own : words(one.words).filter((each) => each.length > 1 && !/\d/.test(each))).slice(0, 3).join(' ') }
