// origin: a partner's rules, taken over as code and set on the box. Whoever stands in what a model reads is called by a stand-in there, "[NAME_7QK2]", and by
// their own name again in what comes back. One of these is one talk: the same person is the same stand-in all through it, and a stand-in of another talk is
// nobody's, so an old one never becomes somebody else.
import { fold } from '../../workspace/src/base/fold.ts'
import type { Known } from './book.ts'
import { tail } from './book.ts'
import { daysIn, digitsOf, numbersIn } from '../../workspace/src/masks/numbers.ts'
import type { Hides, Many } from '../../workspace/src/masks/names.ts'
import { COMMON, CUES, FAMILY, FAMILY_ONLY, isEveryday, STOP, TITLES } from '../../workspace/src/masks/words.ts'

/** Words a model may read. Only `masks/` makes them, so nothing else can be handed to one. */
declare const masked: unique symbol
export type Masked = string & { readonly [masked]: true }

const TAG: Record<Hides, string> = { name: 'NAME', phone: 'PHONE', email: 'EMAIL', place: 'PLACE', number: 'NUMBER' }
const LETTERS = '23456789ABCDEFGHJKMNPQRSTVWXYZ', STAND = /\[?\b(NAME|PHONE|EMAIL|PLACE|NUMBER)_([2-9A-HJKMNP-TV-Z]{4})(?:\.(\d))?\b\]?/g
export const EMAIL = /[\p{L}\p{N}._%+-]+(?:@|\s?[([]at[)\]]\s?)[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/giu
const PROFILE = /(?:https?:\/\/)?(?:www\.|m\.)?(?:facebook\.com|fb\.com|fb\.me|m\.me|zalo\.me|instagram\.com|t\.me|wa\.me|linkedin\.com\/in)\/[^\s"'<>),\]]+/giu
/** What the system calls a thing: no person's. */
const IDS = /\b[a-z]{3,8}\/[\w.~-]+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, FENCED = /⟦outside: ([^⟧]*)⟧/g
const WORD = /[\p{L}\p{M}\p{N}]+/gu, GAP = /^[ \t.,'’&/-]{1,3}$/, BLANK = '\u0001'
const norm = (text: string) => fold(text).match(WORD)?.join(' ') ?? ''
interface Span { start: number; end: number; is: Hides; /** What it is told apart by, and which half of it stands there. */ key: string; part?: number; said: string; /** The whole name, when only a half of it stands there. */ full?: string }
interface Name { key: string; said: string; words: string[]; exact: string; person: boolean }

/** Every name that is known, by its first word. */
interface Shelf { byFirst: Map<string, Name[]>; halves: Map<string, { of: Name; part: number } | null>; places: Map<string, string[][]>; known: Known[] }
const shelves = new WeakMap<object, Shelf>()
export function shelfOf(known: Known[]): Shelf {
  const last = known.at(-1), had = last && shelves.get(last)
  if (had && had.known.length === known.length && had.known.every((one, n) => one === known[n])) return had
  const byFirst: Shelf['byFirst'] = new Map(), halves: Shelf['halves'] = new Map(), places: Shelf['places'] = new Map(), seen = new Map<string, Name>()
  for (const { names, places: where } of known) {
    for (const { name, person } of names) {
      const said = name.normalize('NFC').trim(), key = norm(said), words = key.split(' ')
      if (!/\p{L}/u.test(said) || key.length < 2) continue
      const same = seen.get(key); if (same) { same.person ||= person; continue }
      const one: Name = { key, said, words, exact: said.toLowerCase(), person }; seen.set(key, one)
      byFirst.set(words[0]!, [...(byFirst.get(words[0]!) ?? []), one].sort((a, z) => z.words.length - a.words.length))
    }
    for (const one of where) { const words = norm(one).split(' '); if (words.length > 1 && /\d/.test(one)) places.set(words[0]!, [...(places.get(words[0]!) ?? []), words].sort((a, z) => z.length - a.length)) }
  }
  for (const one of seen.values()) if (one.person && one.words.length > 1) for (const [part, at] of [[1, 0], [2, one.words.length - 1]] as const) { const word = one.said.match(WORD)![at]!.toLowerCase(); if (isEveryday(word)) continue; const had = halves.get(word); halves.set(word, had === undefined ? { of: one, part } : had?.of === one ? had : null) }
  const shelf = { byFirst, halves, places, known }
  if (last) shelves.set(last, shelf)
  return shelf
}

export interface Hiding { /** What this house lets out as it is. */ open?: readonly Hides[]; /** Somebody's own words, where a name nobody knows yet may stand: they are read more closely. */ free?: boolean; /** The place of a name, so an everyday word is hidden too. */ field?: 'name' | 'place' }
export class Masks {
  private readonly out = new Map<string, string>()
  private readonly back = new Map<string, { said: string; parts: Record<string, string> }>()
  private readonly pick: () => number
  /** How much was hidden since somebody last asked. */
  private many: Many = {}
  constructor(pick: () => number = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32) { this.pick = pick }
  private stand({ is, key, said, part, full = said }: Span): string {
    const id = `${is} ${key}`; let code = this.out.get(id)
    if (!code) { do code = Array.from({ length: 4 }, () => LETTERS[Math.floor(this.pick() * LETTERS.length)]).join(''); while (this.back.has(`${TAG[is]}_${code}`)); this.out.set(id, code); this.back.set(`${TAG[is]}_${code}`, { said: full, parts: {} }) }
    const kept = this.back.get(`${TAG[is]}_${code}`)!
    if (part) kept.parts[part] ??= said
    this.many[is] = (this.many[is] ?? 0) + 1
    return `[${TAG[is]}_${code}${part ? `.${part}` : ''}]`
  }
  get size() { return this.back.size }
  counted(): Many { const many = this.many; this.many = {}; return many }

  /** A text as a model may read it. */
  hide(text: string, known: Known[], { open = [], free, field }: Hiding = {}): Masked {
    if (!text) return text as Masked
    const spans: Span[] = [], shut = (is: Hides) => !open.includes(is), shelf = shelfOf(known)
    let bare = text
    /** All that one look found goes out of the text at once: it is long, and each look reads what the ones before left. */
    const blank = (all: { start: number; end: number }[]) => { if (!all.length) return; const bits: string[] = []; let at = 0; for (const { start, end } of all.toSorted((a, z) => a.start - z.start)) { if (start < at) continue; bits.push(bare.slice(at, start), BLANK.repeat(end - start)); at = end } bare = bits.join('') + bare.slice(at) }
    const take = (all: Span[]) => { const mine = all.filter((one) => shut(one.is)).sort((a, z) => a.start - z.start).filter((one, n, those) => !n || one.start >= those[n - 1]!.end); spans.push(...mine); blank(mine) }
    const found = (what: RegExp) => [...bare.matchAll(what)].map((one) => ({ start: one.index, end: one.index + one[0].length, said: one[0] }))
    blank(found(STAND))
    take(found(EMAIL).map((one) => ({ ...one, is: 'email', key: one.said.toLowerCase() })))
    take(found(PROFILE).map((one) => ({ ...one, is: 'number', key: one.said.toLowerCase() })))
    blank(found(IDS))
    if ((field === 'place' && text.trim()) || (field === 'name' && /\p{L}/u.test(bare))) { const said = text.trim(), start = text.indexOf(said); take([{ start, end: start + said.length, is: field, key: norm(said) || said, said }]) }
    // Where somebody lives begins with a number, so it is looked for before the numbers are.
    take(placesIn(bare, shelf, known, free))
    blank(daysIn(bare))
    const isKnown = (digits: string) => { const last = tail(digits); for (const one of known) { if (one.free.has(digits)) return 'free' as const; if (digits.length > 5 && one.phones.has(last)) return 'phone' as const; if (digits.length > 4 && one.numbers.has(digits)) return 'number' as const } return undefined }
    take(numbersIn(bare, isKnown).map(({ start, end, is }) => { const said = text.slice(start, end); return { start, end, is, key: is === 'phone' ? tail(digitsOf(said)) : said.toUpperCase().replace(/[^A-Z0-9]/g, ''), said } }))
    if (shut('name')) {
      take(namesIn(bare, text, shelf))
      const near = free ? [{ index: 0, words: bare }] : [...bare.matchAll(FENCED)].map((one) => ({ index: one.index + one[0].indexOf(one[1]!), words: one[1]! }))
      take(near.flatMap(({ index, words }) => strangersIn(words, known).map((one): Span => ({ start: index + one.start, end: index + one.end, is: 'name', key: norm(one.said), said: one.said }))))
    }
    const bits: string[] = []; let at = 0
    for (const one of spans.sort((a, z) => a.start - z.start)) { bits.push(text.slice(at, one.start), this.stand(one)); at = one.end }
    const out = bits.join('') + text.slice(at)
    return out as Masked
  }
  /** The real words again, wherever a stand-in of this talk is. One that is not of this talk stays as it is. */
  show(text: string): string { return text.replace(STAND, (all, is: string, code: string, part?: string) => { const one = this.back.get(`${is}_${code}`); if (!one) return all; const half = part && (one.parts[part] ?? one.said.match(WORD)?.at(part === '1' ? 0 : -1)); return half || one.said }) }
  /** The same all through a thing. `lost`: a stand-in nobody here knows, so what it would do is not done. */
  showAll<T>(value: T): { value: T; lost?: string } {
    let lost: string | undefined
    const walk = (one: unknown): unknown => (typeof one === 'string' ? ((said) => { lost ??= said.match(new RegExp(STAND.source))?.[0]; return said })(this.show(one)) : Array.isArray(one) ? one.map(walk) : one && typeof one === 'object' ? Object.fromEntries(Object.entries(one).map(([key, each]) => [walk(key), walk(each)])) : one)
    return { value: walk(value) as T, ...(lost ? { lost } : {}) }
  }
}
/** Whether something that looks like a stand-in is in it. */
export const hasStand = (text: string) => new RegExp(STAND.source).test(text)

/** Alone between two marks, as a list, a heading or a cell has it: there it is a name, whatever word it is. */
const alone = (text: string, start: number, end: number) => /(?:^|[\n|:,(⟦#]|\boutside:|\d{2}:\d{2}|[a-z]+\/[\w.~-]+)[ \t]*$/.test(text.slice(Math.max(0, start - 60), start)) && /^[ \t]*(?:$|[\n|:,)⟧(])/.test(text.slice(end, end + 4))
function namesIn(bare: string, text: string, { byFirst, halves }: Shelf): Span[] {
  const words = [...bare.matchAll(WORD)].map((one) => ({ at: one.index, end: one.index + one[0].length, low: one[0].normalize('NFC').toLowerCase(), key: fold(one[0]), cap: /^\p{Lu}/u.test(one[0]) })), out: Span[] = []
  for (let n = 0; n < words.length; n += 1) {
    const word = words[n]!, found = byFirst.get(word.key)?.find((one) => one.words.every((each, m) => words[n + m]?.key === each && (!m || GAP.test(bare.slice(words[n + m - 1]!.end, words[n + m]!.at)))))
    if (found) {
      const last = words[n + found.words.length - 1]!, single = found.words.length === 1
      if (!single || (isEveryday(found.exact) ? word.cap && alone(text, word.at, last.end) : word.low === found.exact || word.cap)) { out.push({ start: word.at, end: last.end, is: 'name', key: found.key, said: text.slice(word.at, last.end) }); n += found.words.length - 1; continue }
    }
    const half = word.cap ? halves.get(word.low) : undefined
    if (half) out.push({ start: word.at, end: word.end, is: 'name', key: half.of.key, part: half.part, said: text.slice(word.at, word.end), full: half.of.said })
    else if (half === null) out.push({ start: word.at, end: word.end, is: 'name', key: word.low, said: text.slice(word.at, word.end) })
  }
  return out
}

// ─── Somebody nobody wrote down yet ─────────────────────────────────────────
interface Loose { start: number; end: number; said: string }
/** Names by how they stand there: after a title, after "my name is", a family name with what follows, capitals beside each other. */
function strangersIn(text: string, known: Known[]): Loose[] {
  const words = [...text.matchAll(WORD)].map((one) => ({ s: one[0], at: one.index, end: one.index + one[0].length, low: one[0].normalize('NFC').toLowerCase(), key: fold(one[0]), cap: /^\p{Lu}/u.test(one[0]), num: /\d/.test(one[0]) })), out: Loose[] = []
  type Word = (typeof words)[number]
  const isGood = (one: Word) => known.some((each) => each.goods.has(one.key)), usual = (one: Word) => COMMON.has(one.low) || isGood(one), next = (a: Word, z: Word) => /^[ \t]+$/.test(text.slice(a.end, z.at)), add = (a: Word, z: Word) => { out.push({ start: a.at, end: z.end, said: text.slice(a.at, z.end) }) }
  const run = (from: number, most: number, goes: (one: Word) => boolean) => { let n = from; while (n < words.length && n - from < most && !words[n]!.num && (n === from || next(words[n - 1]!, words[n]!)) && goes(words[n]!)) n += 1; return n }
  for (let n = 0; n < words.length; n += 1) {
    const one = words[n]!, before = text.slice(0, one.at).trimEnd(), first = n === 0 || /[.!?:\n]$/.test(before)
    if (one.num) continue
    if (TITLES.has(one.low) && words[n + 1] && /^\.?[ \t]+$/.test(text.slice(one.end, words[n + 1]!.at))) {
      const end = run(n + 1, 4, (each) => !STOP.has(each.low) && each.cap && !(each === words[n + 1] && COMMON.has(each.low)))
      if (end > n + 1) { add(words[n + 1]!, words[end - 1]!); n = end - 1; continue }
    }
    if (one.cap && !usual(one) && CUES.test(before)) { const end = run(n, 4, (each) => each.cap && !COMMON.has(each.low)); add(one, words[end - 1]!); n = end - 1; continue }
    if (one.cap) {
      const end = run(n, 6, (each) => each.cap), some = words.slice(n, end)
      if (end - n > 1 && (FAMILY.has(one.low) || some.filter((each, m) => !usual(each) && !(first && !m)).length > (first ? 0 : 1))) { const from = first && usual(one) && !FAMILY.has(one.low) ? 1 : 0; if (some.length - from > 1 || !from) add(some[from]!, some.at(-1)!) }
      n = end - 1; continue
    }
    if (FAMILY_ONLY.has(one.low)) { const end = run(n, 4, (each) => each === one || (!STOP.has(each.low) && !isGood(each))); if (end > n + 1) { add(one, words[end - 1]!); n = end - 1 } }
  }
  return out
}

const ADMIN = /^(?:phường|p\.|xã|thị trấn|tt\.|quận|q\.|huyện|thành phố|tp\.?|tỉnh|đường|ngõ|ngách|hẻm|kiệt|tổ|ấp|thôn|khu phố|chung cư|tòa|toà|lầu|tầng|lô|phuong|quan|huyen|thanh pho|tinh|duong|hem)(?![\p{L}])/iu
const HOUSE = /(?<![\p{L}\p{N}])(?:(?:số nhà|nhà số|sn)\s*)?\d{1,5}[a-zA-Z]?(?:\/\d{1,5}[a-zA-Z]?)*,?[ \t]+(?:đường[ \t]+|duong[ \t]+)?(?=\p{Lu}[\p{Ll}\p{M}])/gu
const STREET = /(?<![\p{L}\p{N}])\d{1,5}[a-zA-Z]?,?[ \t]+(?:\p{Lu}[\p{L}\p{M}'’.-]*[ \t]+){1,4}(?:street|st|road|rd|avenue|ave|lane|ln|drive|dr|way|court|ct|square|sq|place|pl|boulevard|blvd|terrace|close|crescent|quay|row|hill|gardens|park|walk)\b\.?/giu
const ABROAD = /(?<![\p{L}\p{N}])\p{Lu}[\p{L}\p{M}-]*(?:straße|strasse|str\.|weg|platz|gasse|allee|laan|straat)[ \t]+\d{1,4}[a-z]?(?![\p{L}\p{N}])/gu
const AFTER = /^,?[ \t]*(?:\p{Lu}{1,2}\d[\p{Lu}\d]?[ \t]*\d\p{Lu}{2}|\d{4,6}(?:[ \t]+\p{Lu}[\p{L}\p{M}-]+)?|\p{Lu}[\p{L}\p{M}'’.-]*(?:[ \t]+(?:\p{Lu}[\p{L}\p{M}'’.-]*|\d{1,6}))*)(?=[ \t]*(?:[,.;\n⟧|)]|$))/u
/** Addresses: those that are written down here, and in somebody's own words what is built like one. */
function placesIn(bare: string, { places }: Shelf, known: Known[], free?: boolean): Span[] {
  const out: Span[] = [], had = new Uint8Array(bare.length), add = (start: number, end: number) => { const said = bare.slice(start, end).replace(/[\s,;.-]+$/u, ''); if (had[start] || said.includes(BLANK)) return; had.fill(1, start, start + said.length); out.push({ start, end: start + said.length, is: 'place', key: norm(said), said }) }
  if (places.size) {
    const words = [...bare.matchAll(WORD)].map((one) => ({ at: one.index, end: one.index + one[0].length, key: fold(one[0]) }))
    for (let n = 0; n < words.length; n += 1) { const one = places.get(words[n]!.key)?.find((each) => each.every((word, m) => words[n + m]?.key === word)); if (one) { add(words[n]!.at, words[n + one.length - 1]!.end); n += one.length - 1 } }
  }
  const parts = free ? [{ at: 0, text: bare }] : [...bare.matchAll(FENCED)].map((one) => ({ at: one.index + one[0].indexOf(one[1]!), text: one[1]! }))
  for (const { at, text } of parts) {
    const on = (end: number) => { for (let more = AFTER.exec(text.slice(end)); more && more[0]; more = AFTER.exec(text.slice(end))) end += more[0].length; return end }
    for (const one of [...text.matchAll(STREET), ...text.matchAll(ABROAD)]) add(at + one.index, at + on(one.index + one[0].length))
    for (const one of text.matchAll(HOUSE)) {
      const run = /^\p{Lu}[\p{L}\p{M}]*(?:[ \t]+\p{Lu}[\p{L}\p{M}]*)+/u.exec(text.slice(one.index + one[0].length))?.[0]
      // "2 Flat Whites" is how many of what, "12 Lê Lợi" a house.
      if (run && !run.split(/\s+/).some((word) => known.some((each) => each.goods.has(fold(word))) || COMMON.has(word.toLowerCase()))) add(at + one.index, at + on(one.index + one[0].length + run.length))
    }
    for (const one of text.matchAll(/(?<![\p{L}\p{N}])(?=\p{L})/gu)) { const unit = ADMIN.exec(text.slice(one.index, one.index + 14)), rest = unit && /^\s*(?:\d+|\p{Lu}[\p{L}\p{M}]*(?:[ \t]+\p{Lu}[\p{L}\p{M}]*){0,4})/u.exec(text.slice(one.index + unit[0].length)); if (rest?.[0].trim()) add(at + one.index, at + on(one.index + unit![0].length + rest[0].length)) }
  }
  return out
}
