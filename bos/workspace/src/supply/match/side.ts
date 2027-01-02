// origin: a partner's matching engine, taken over as code. What a name and the cells beside it say, read the same way for a supplier's line and for one of our
// own things: who makes it, which model, what kind, how large, how many, which colour. Nothing is guessed: what is not said is not there.
import { fold } from '../../base/fold.ts'
import { findGtin, gtin, lettersIn, lettersOnly, numbersIn, plain, tailColour } from './codes.ts'
import { APART, APART_MARKED, COLOUR_PLAIN, COLOUR_WORDS, COMMON, FILL, KIND_WORDS, NOT_IN_VIET, ONLY_VIET, isViet, single, unitOf } from './known.ts'

export type Measure = 'length' | 'volume' | 'weight' | 'power' | 'storage' | 'charge'
/** What is known before a name is read: our brands and other people's, each by its letters alone; the codes in letters each of ours uses; our groups. */
export interface Known { brands: ReadonlyMap<string, string>; others: ReadonlyMap<string, string>; letters: ReadonlyMap<string, ReadonlySet<string>>; groups: ReadonlyMap<string, string>; /** The business writes Vietnamese, so a name without accents is read so too. */ viet: boolean }
export interface Brand { name: string; key: string; ours: boolean; /** Named by the line itself, or only by whose list it is. */ by: 'line' | 'seller' }
export interface Side { name: string; words: string; /** Its words in capitals, one to three of them joined: "MMB 6141 B" is MMB6141B. */ joined: Set<string>; codes: Set<string>; kinds: string[]; group?: string; brand?: Brand; colours: Set<string>; /** Those the name itself says. */ said: Set<string>
  measures: Map<Measure, Set<number>>; box?: number[]; pieces: Set<number>; set: boolean; apart: boolean; age: Set<number>; tails: Map<string, Set<string>>; numbers: Set<string>; own: Set<string>; gtin?: string; code?: string; unit?: string; pack?: number; other?: string }
/** What a row of either side has beside its name. */
export interface Cells { name: string; code?: string; barcode?: string; /** The maker's own code or model. */ models?: readonly (string | undefined)[]; brand?: string; group?: string; colour?: string; size?: string; unit?: string; pack?: number; /** The name in another language. */ other?: string; cells?: readonly string[] }

const HAN = /([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}])/gu
/** A name as words to be compared: plain letters, no filling, a language written without gaps cut into its signs. */
export const normal = (text: string): string => fold(text.normalize('NFKC')).replace(HAN, ' $1 ').replace(/[^\p{L}\p{N}.,/]+/gu, ' ').split(' ').map((one) => one.replace(/^[.,/]+|[.,/]+$/g, '')).filter((one) => one && !FILL.has(one)).join(' ')
export const letters = (text: string) => fold(text.normalize('NFKC')).replace(/[^\p{L}\p{N}]+/gu, '')
/** Every way a brand's name is joined up: "Lock & Lock" is "lock and lock" and "lockNlock" too. */
export const spellings = (brand: string): string[] => { const parts = fold(brand).split(/\s*(?:&|\+|\band\b|\bn\b)\s*/); return [...new Set(parts.length > 1 ? ['', 'and', 'n'].map((one) => letters(parts.join(one))) : [letters(brand)])].filter((one) => one.length > 1) }

/** The first brand a name says, the longer one where two begin at the same word. */
function brandIn(words: string[], list: ReadonlyMap<string, string>): { at: number; key: string } | undefined {
  for (let at = 0; at < words.length; at++) for (let n = Math.min(4, words.length - at); n > 0; n--) { const key = list.get(words.slice(at, at + n).join('')); if (key) return { at, key } }
  return undefined
}
function brandOf(known: Known, words: string[], said: string | undefined, seller: string | undefined): Brand | undefined {
  const own = said ? known.brands.get(letters(said)) : undefined, ours = brandIn(words, known.brands), theirs = brandIn(words, known.others)
  if (own) return { name: said!, key: own, ours: true, by: 'line' }
  if (ours && (!theirs || ours.at <= theirs.at)) return { name: ours.key, key: ours.key, ours: true, by: 'line' }
  const word = said?.trim() && /\p{L}{2}/u.test(said) ? said.trim() : theirs?.key
  if (word) return { name: word, key: letters(word), ours: false, by: 'line' }
  const list = seller ? brandIn(fold(seller).split(/[^\p{L}\p{N}]+/u).filter(Boolean), known.brands) : undefined
  return list && { name: list.key, key: list.key, ours: true, by: 'seller' }
}
const count = (n: string) => Number(n.replace(',', '.')), rounded = (n: number) => Math.round(n * 1000) / 1000
const UNIT: Readonly<Record<string, readonly [Measure, number]>> = { cm: ['length', 10], mm: ['length', 1], inch: ['length', 25.4], inches: ['length', 25.4], ml: ['volume', 1], cl: ['volume', 10], l: ['volume', 1000], lit: ['volume', 1000], litre: ['volume', 1000], liter: ['volume', 1000], litres: ['volume', 1000], liters: ['volume', 1000], g: ['weight', 1], gr: ['weight', 1], gram: ['weight', 1], kg: ['weight', 1000], lb: ['weight', 453.592], lbs: ['weight', 453.592], oz: ['weight', 28.3495], w: ['power', 1], watt: ['power', 1], kw: ['power', 1000], gb: ['storage', 1], tb: ['storage', 1024], mah: ['charge', 1] }
const MEASURED = /(?<![\p{L}\p{N}.,])(\d+(?:[.,]\d+)*)\s*(cm|mm|inch(?:es)?|ml|cl|lit(?:re|er)?s?|l|kg|gram|gr|g|lbs?|oz|kw|watt|w|gb|tb|mah)(?![\p{L}\p{N}])/gu, PIECES = /(?<![\p{L}\p{N}.,])(\d{1,2})[\s-]*(mon|pcs?|pces?|pieces?|chiec|cai|teilig|tlg|pzas?|pezzi)(?![\p{L}\p{N}])/gu
const thousands = (said: string, unit: string) => /^[1-9]\d{0,2}([.,]\d{3})+$/.test(said) && !['kg', 'l', 'kw', 'lit', 'litre', 'liter'].includes(unit)
/** A size with a word or a sign before it: Ø24, phi 24, size 20. A bare number is centimetres up to 60 and millimetres from 100. */
export function across(text: string): number[] {
  return [...new Set([...text.toLowerCase().normalize('NFC').matchAll(/(?<![\p{L}\p{N}])(?:ø|φ|ф|phi|đường kính|duong kinh|đk|size|cỡ|diameter|dia\.)\s*[:=]?\s*(\d{2,3}(?:[.,]\d)?)\s*(cm|mm)?(?![\p{L}\p{N}])/gu)].map(([, n = '', unit]) => Math.round(unit === 'mm' || (!unit && count(n) >= 100) ? count(n) : count(n) * 10)))]
}
/** 15 x 15 x 5.5 cm, in millimetres, the longest first. */
export function boxOf(text: string): number[] | undefined {
  const found = /(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)(?:\s*[x×*]\s*(\d+(?:[.,]\d+)?))?\s*(mm|cm)?(?![\p{L}\p{N}])/u.exec(text.toLowerCase())
  return found ? [found[1], found[2], found[3]].flatMap((one) => (one ? [Math.round(count(one) * (found[4] === 'mm' ? 1 : 10))] : [])).sort((a, z) => z - a) : undefined
}
const SOLD = 'noi|chao|ly|coc|chen|dia|dao|thia|dua|khay|hop|binh|am|pots?|pans?|mugs?|cups?|glasses|plates?|bowls?|knives|spoons?|forks?|bottles?|towels?'
/** How many make up the set: "set of 6", "3 mugs", "with 3 pots + 1 pan". */
export function setOf(text: string): number[] {
  let plainly = fold(text); const out = new Set<number>(), list = /(?<![a-z])(?:gom|includes?|including|contains?)\s*:?\s*\(?([^()]*)\)?/.exec(plainly), parts = list?.[1]?.split(/\s*(?:\+|,|&|;|\bva\b|\band\b)\s*/).map((one) => /^(\d{1,2})\s*[a-z]/.exec(one.trim())?.[1]) ?? []
  if (list && parts.length > 1 && parts.every(Boolean)) { out.add(parts.reduce((all, one) => all + Number(one), 0)); plainly = plainly.replace(list[0], ' ') }
  for (const [, n] of plainly.matchAll(/(?<![a-z0-9.,])(?:bo|set(?:\s+of)?|combo|pack\s+of)\s+(\d{1,2})(?![\d.,]|\s*(?:cm|mm|ml|l|lit|w|kg|g|v|inch)(?![a-z]))/g)) out.add(Number(n))
  for (const [, n] of plainly.matchAll(new RegExp(`(?<![a-z0-9.,])(\\d{1,2})\\s*(?:${SOLD})(?![a-z])`, 'g'))) out.add(Number(n))
  return [...out].filter((n) => n > 1)
}
const IS_SET = /(?<![a-z0-9])(?:(?:bo|set|combo)\s+(?:noi|chao|xoong|quanh|dao|keo|thia|dua|muong|nia|ly|coc|chen|bat|dia|khay|hop|binh|am|ban|ghe|khan|goi|dung|chai|tui|bep)|set of|(?:cookware|knife|cutlery|dinner|tea|coffee|pan|pot|glass|bowl|plate|tool|bedding|towel) set)(?![a-z0-9])/
export function coloursIn(text: string, viet: boolean): Set<string> {
  const low = text.toLowerCase().normalize('NFC'), out = new Set<string>(), said = low.split(/[^\p{L}]+/u).filter(Boolean), bare = !/[^\x00-\x7f]/.test(low), here = viet || isViet(low)
  for (let at = 0; at < said.length; at++) for (let n = Math.min(2, said.length - at); n > 0; n--) {
    const word = said.slice(at, at + n).join(' '), found = COLOUR_WORDS.get(word) ?? (bare && viet ? COLOUR_PLAIN.get(word) : undefined)
    if (!found || (here ? NOT_IN_VIET : ONLY_VIET).has(word)) continue
    out.add(found); at += n - 1; break
  }
  for (const one of low.match(/[\p{Script=Han}]/gu) ?? []) { const found = COLOUR_WORDS.get(one); if (found) out.add(found) }
  return out
}
/** True when a dedicated colour cell holds at least one recognised colour or finish word (never guesses unknown codes). */
export const colourReadable = (text: string, viet = true): boolean => text.trim().length > 0 && coloursIn(text, viet).size > 0
/** The kinds a name says, and the words left without them. */
function kindsIn(words: string[], viet: boolean): { kinds: string[]; rest: string[] } {
  const kinds = new Set<string>(), rest: string[] = [], one = words.map(single)
  for (let at = 0; at < words.length;) {
    let long = 0
    for (let n = Math.min(5, words.length - at); n > 0 && !long; n--) { const found = KIND_WORDS.get(one.slice(at, at + n).join(' ')); if (found && (viet || !found.viet)) { kinds.add(found.kind); long = n } }
    if (long) at += long; else rest.push(words[at++]!)
  }
  return { kinds: [...kinds], rest }
}
const ROMAN: Readonly<Record<string, number>> = { II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9 }
/** Which one in a row it is: "III", "Gen 2", "đời 2", "Mark 4". Capitals only, and never behind a figure: "220 V" is no fifth. */
function ageOf(text: string): Set<number> {
  const out = new Set<number>()
  for (const found of text.matchAll(/(?<![\p{L}\p{N}])(II|III|IV|V|VI|VII|VIII|IX)(?![\p{L}\p{N}])/gu)) if (!/\d\s*$/.test(text.slice(0, found.index))) out.add(ROMAN[found[1]!]!)
  for (const [, a, b] of fold(text).matchAll(/\b(?:gen(?:eration)?\.?|mark|mk|the he|doi)\s*(\d{1,2})\b|\b(\d)(?:st|nd|rd|th)\s+gen/g)) out.add(Number(a ?? b))
  return out
}
const CODE = /^([A-Z]{1,6}[-.]?\d{3,}[A-Z0-9]*|\d{5,7})(?:\/(\d{2,3}))?$/
const NO_CODE = /^\d+(V|W|HZ|PLY|IN\d+|LIT|L|ML|CM|MM|G|KG|INCH|K|MAH|BAR|RPM|GB|TB|PCS?|MON|CAI|ST|ND|RD|TH)$|^\d+(X\d+)+(CM|MM|M)?$|^[A-Z]\d+(CM|MM|ML)$/

export function sideOf(known: Known, one: Cells, seller?: string): Side {
  const name = one.name.normalize('NFKC'), more = [one.size, one.colour].filter(Boolean).join(' '), text = `${name} ${more}`.trim(), flat = fold(text), viet = known.viet || isViet(name), words = normal(name).split(' ').filter(Boolean)
  const split = fold(name).split(/[^\p{L}\p{N}]+/u).filter(Boolean), brand = brandOf(known, split, one.brand, seller), caps = split.map((each) => each.toUpperCase()), made = one.models ?? []
  const measures: Side['measures'] = new Map(), put = (what: Measure, n: number) => measures.set(what, (measures.get(what) ?? new Set()).add(n)), pieces = new Set<number>()
  for (const [, n = '', unit = ''] of flat.matchAll(MEASURED)) { const [what, each] = UNIT[unit] ?? UNIT[unit.replace(/s$/, '')]!; put(what, rounded((thousands(n, unit) ? Number(n.replace(/[.,]/g, '')) : count(n)) * each)) }
  for (const n of across(text)) put('length', n)
  for (const [, n] of flat.matchAll(PIECES)) pieces.add(Number(n))
  for (const n of setOf(text)) pieces.add(n)
  // The codes: a figure in them, not a measure and not a size; one written as a number alone; one in letters where that is safe.
  const codes = new Set<string>()
  for (const said of flat.replace(MEASURED, ' ').replace(PIECES, ' ').split(/[^a-z0-9/-]+/)) { if (!/^(?=[a-z0-9/-]*\d)[a-z0-9][a-z0-9/-]{3,}$/.test(said)) continue; const code = said.toUpperCase().replace(/[/-]/g, ''); if ((/[A-Z]/.test(code) || code.length >= 6) && !NO_CODE.test(code) && !gtin(code)) codes.add(code) }
  for (const n of numbersIn(name)) codes.add(n)
  for (const said of made) { const code = plain(said), letters = lettersOnly(said); if (code.length > 3 && /\d/.test(code)) codes.add(code); else if (letters) codes.add(letters) }
  for (const code of [...lettersIn(caps, known.letters.get(brand?.key ?? '')), ...caps.filter((each) => /^[A-Z]{1,2}\d{2}$/.test(each))]) codes.add(code)
  // A brand written like a code ("2LOCK") is no code.
  if (brand) for (const each of spellings(brand.name)) codes.delete(each.toUpperCase())
  const said = coloursIn(name, viet), colours = coloursIn(text, viet)
  if (!colours.size) for (const code of codes) { const colour = tailColour(code); if (colour) colours.add(colour) }
  const tails: Side['tails'] = new Map(), numbers = new Set<string>(), tail = (at: string, end: string | undefined) => { if (end) tails.set(at, (tails.get(at) ?? new Set()).add(end)) }
  const bits = fold(name).toUpperCase().split(/[\s,;:()+]+/).map((each) => each.replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/g, ''))
  bits.forEach((bit, n) => { const found = CODE.exec(bit); if (!found?.[1] || (/^\d+$/.test(found[1]) && !numbersIn(`${found[1]} ${bits[n + 1] ?? ''}`).length)) return; numbers.add(plain(found[1])); tail(plain(found[1]), found[2]) })
  for (const each of made) { const found = CODE.exec((each ?? '').trim().toUpperCase()); if (found?.[1]) tail(plain(found[1]), found[2]) }
  const { kinds, rest } = kindsIn(words, viet), marks = new Set(brand ? [brand.key, ...fold(brand.name).split(/[^\p{L}\p{N}]+/u)] : []), low = name.toLowerCase().normalize('NFC'), bare = !/[^\x00-\x7f]/.test(low)
  const named = findGtin(one), full = gtin(named ?? one.barcode), group = one.group ? known.groups.get(letters(one.group)) : undefined, size = boxOf(text), unit = unitOf(one.unit), other = one.other ? normal(one.other) : ''
  const colourWords = new Set([...COLOUR_WORDS.keys()].flatMap((each) => fold(each).split(' ')))
  return { name, words: words.join(' '), joined: new Set(caps.flatMap((_, at) => [1, 2, 3].map((n) => caps.slice(at, at + n).join('')))), codes, kinds, colours, said, measures, pieces, set: [...pieces].some((n) => n > 1) || IS_SET.test(flat), age: ageOf(name), tails, numbers,
    apart: APART.some((each) => !(bare && APART_MARKED.has(each)) && new RegExp(`(?<![\\p{L}\\p{N}])${bare ? fold(each) : each}(?![\\p{L}\\p{N}])`, 'u').test(low)),
    own: new Set(rest.filter((each) => /^\p{L}{3,}$/u.test(each) && !marks.has(each) && !colourWords.has(each) && !COMMON.has(each))),
    ...(brand ? { brand } : {}), ...(group ? { group } : {}), ...(size ? { box: size } : {}), ...(full ? { gtin: full } : {}), ...(named ?? one.barcode ? { code: (named ?? one.barcode)! } : {}), ...(unit ? { unit } : {}), ...(one.pack && one.pack > 0 ? { pack: one.pack } : {}), ...(other ? { other } : {}) }
}
