// origin: a partner's rules, taken over as code and set on the box. Whoever stands in what a model reads is called by a stand-in there, "[NAME_7QK2]", and by
// their own name again in what comes back. One of these is one talk: the same person is the same stand-in all through it, and a stand-in of another talk is
// nobody's, so an old one never becomes somebody else.
import { fold } from '../base/fold.ts'
import { KINDS } from '../base/model.ts'
import type { Known } from './book.ts'
import { tail } from './book.ts'
import { daysIn, digitsOf, likeDays, numbersIn } from './numbers.ts'
import type { Hides, Many } from './names.ts'
import { plainly } from './plain.ts'
import { opened } from '../base/cut.ts'
import { both, endsOf, Halves, marksOf, nameOf, norm, placeOf, WORD, type Name, type Said, type Shelf } from './shelf.ts'
import { COMMON, CUES, FAMILY, FAMILY_ONLY, isEveryday, isOrdinary, isPair, STOP, TITLES, VN_CITIES, WEAK } from './words.ts'

/** Words a model may read. Only `masks/` makes them, so nothing else can be handed to one. */
declare const masked: unique symbol
export type Masked = string & { readonly [masked]: true }

const TAG: Record<Hides, string> = { name: 'NAME', phone: 'PHONE', email: 'EMAIL', place: 'PLACE', number: 'NUMBER' }
const LETTERS = '23456789ABCDEFGHJKMNPQRSTVWXYZ', STAND = /\[?\b(NAME|PHONE|EMAIL|PLACE|NUMBER)_([2-9A-HJKMNP-TV-Z]{4})(?:\.(\d))?\b\]?/g
const mailbox = /[\p{N}\p{L}%+._-]+(?:@|\s?[\[(]at[\])]\s?)/u
const domain = /[\p{N}\p{L}-]+/u.source
export const EMAIL = new RegExp(String.raw`${mailbox.source}${domain}(?:\.${domain})+`, 'giu')
const profiles = ['fb.me', 'fb.com', 'facebook.com', 'instagram.com', 'linkedin.com/in', 'm.me', 't.me', 'wa.me', 'zalo.me']
const hosts = profiles.map(host => host.replaceAll('.', '\\.')).join('|')
const PROFILE = new RegExp(String.raw`(?:https?://)?(?:(?:www|m)\.)?(?:${hosts})/[^\s"'<>),\]]+`, 'giu')
/** What the system calls a thing: no person's. Only what it does call one: "tel/0911…" and "khách/Khuê" are somebody's own words. */
const PLACES_HERE = [...new Set([...KINDS, 'page', 'talk', 'screen', 'version', 'people', 'duty', 'card', 'event', 'entry', 'drawer', 'panel', 'offer', 'print', 'slip'])].join('|')
const uuid = [8, 4, 4, 4, 12].map(width => `[a-f0-9]{${width}}`).join('-')
const routeId = String.raw`(?<![_\p{N}\p{L}])(?:${PLACES_HERE})/([~.\w-]+)(?![\w\p{M}\p{L}])`
const IDS = new RegExp(`${routeId}|${uuid}`, 'giu')
const FENCED = /⟦outside: ([^⟧]*)⟧/g
const GAP = /^[ \u00a0\t.,'’&/_()-]{1,4}$/, TITLED = /^(?:\.[ \u00a0\t]*|[ \u00a0\t]+|\/)$/, BLANK = '\u0001'
/** What of a name was not hidden before. */
const LEFT = /[\p{L}\p{N}](?:[^\u0001]*[\p{L}\p{M}\p{N}])?/gu
interface Span { start: number; end: number; is: Hides; /** What it is told apart by, and which half of it stands there. */ key: string; part?: number; said: string; /** The whole name, when only a half of it stands there. */ full?: string }

/** Every name that is known, by its first word. */
const shelves = new WeakMap<object, { shelf: Shelf; known: Known[] }>()
export function shelfOf(known: Known[] & { /** The kept one has it made already. */ shelf?: Shelf }): Shelf {
  if (known.shelf) return known.shelf
  const last = known.at(-1), had = last && shelves.get(last)
  if (had && had.known.length === known.length && had.known.every((one, n) => one === known[n])) return had.shelf
  const byFirst = new Map<string, Name[]>(), halves = new Halves<Name>(), places = new Map<string, string[][]>(), seen = new Map<string, { one: Name; saids: string[] }>(), add = <T,>(to: Map<string, T[]>, word: string, one: T) => { const all = to.get(word); if (all) all.push(one); else to.set(word, [one]) }
  for (const { names, places: where } of known) {
    for (const { name, person, cell = false } of names) {
      const found = nameOf(name); if (!found) continue
      let same = seen.get(found.key); if (!same) { seen.set(found.key, same = { one: { ...found, person, ways: new Set(), cell }, saids: [] }); add(byFirst, found.words[0]!, same.one) }
      same.one.person ||= person; same.one.cell &&= cell; same.saids.push(found.said); if (found.words.length === 1) { same.one.ways.add(marksOf(found.said)); same.one.rare ||= !isEveryday(found.said) }
    }
    for (const one of where) { const words = placeOf(one); if (words) add(places, words[0]!, words) }
  }
  for (const all of byFirst.values()) all.sort((a, z) => z.words.length - a.words.length)
  for (const all of places.values()) all.sort((a, z) => z.length - a.length)
  // Of every way somebody is written, and not only of the one that was first.
  for (const { one, saids } of seen.values()) if (one.person) for (const said of new Set(saids)) for (const [part, word] of endsOf(said)) halves.put(one, part, word)
  const shelf: Shelf = {
    named: (words, n, near) => byFirst.get(words[n]!.key)?.find((one) => one.words.every((each, m) => words[n + m]?.key === each) && near(one.words.length)),
    half: (word) => halves.find(word),
    placed: (words, n) => places.get(words[n]!.key)?.find((each) => each.every((word, m) => words[n + m]?.key === word))?.length ?? 0,
    places: () => places.size > 0,
  }
  if (last) shelves.set(last, { shelf, known })
  return shelf
}

/** With whoever else counts for this one text: who was there a moment ago, or stood there on the day it tells of. */
export const withMore = (known: Known[], more: Known[]): Known[] => (more.length ? Object.assign([...known, ...more], { shelf: both(shelfOf(known), shelfOf(more)) }) : known)

export interface Hiding { /** What this house lets out as it is. */ open?: readonly Hides[]; /** Somebody's own words, where a name nobody knows yet may stand: they are read more closely. */ free?: boolean; /** The place of a name, so an everyday word is hidden too. */ field?: 'name' | 'place'; /** Where the house itself is, as `norm` has it: that is for everybody. */ own?: readonly string[] }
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
  hide(said: string, known: Known[], { open = [], free, field, own }: Hiding = {}): Masked {
    if (!said) return said as Masked
    // What is told short is looked at as long as it is, and cut when all of it is hidden.
    const { text: given, cuts } = opened(said)
    // Looked at as it reads, whatever the characters are: wide digits, thin spaces, marks nobody sees. What is not hidden goes out as it was written.
    const { text, at: back } = plainly(given)
    const spans: Span[] = [], shut = (is: Hides) => !open.includes(is), shelf = shelfOf(known)
    let bare = text
    /** All that one look found goes out of the text at once: it is long, and each look reads what the ones before left. */
    const blank = (all: { start: number; end: number }[]) => { if (!all.length) return; const bits: string[] = []; let at = 0; for (const { start, end } of all.toSorted((a, z) => a.start - z.start)) { if (start < at) continue; bits.push(bare.slice(at, start), BLANK.repeat(end - start)); at = end } bare = bits.join('') + bare.slice(at) }
    const take = (all: Span[]) => { const mine = all.filter((one) => shut(one.is)).sort((a, z) => a.start - z.start).filter((one, n, those) => !n || one.start >= those[n - 1]!.end); spans.push(...mine); blank(mine) }
    const found = (what: RegExp) => [...bare.matchAll(what)].map((one) => ({ start: one.index, end: one.index + one[0].length, said: one[0] }))
    blank(found(STAND))
    take(found(EMAIL).map((one) => ({ ...one, is: 'email', key: one.said.toLowerCase() })))
    take(found(PROFILE).map((one) => ({ ...one, is: 'number', key: one.said.toLowerCase() })))
    const isKnown = (digits: string) => {
      const last = tail(digits)
      const phone = digits.length > 5 && known.some((one) => one.phones.has(last))
      if (phone && shut('phone')) return 'phone' as const
      // Somebody's phone and an account too: a house that lets phones out lets no account out.
      if (digits.length > 4 && known.some((one) => one.numbers.has(digits))) return 'number' as const
      if (phone) return 'phone' as const
      return known.some((one) => one.free.has(digits)) ? 'free' as const : undefined
    }
    // Where somebody's number is what a thing is called by, it is hidden there too: it is put back when it is used.
    blank([...bare.matchAll(IDS)].filter((one) => { const said = one[1] && /^[\d.-]{9,}$/.test(one[1]) ? isKnown(digitsOf(one[1])) : undefined; return !said || said === 'free' }).map((one) => ({ start: one.index, end: one.index + one[0].length })))
    if ((field === 'place' && text.trim()) || (field === 'name' && /\p{L}/u.test(bare))) { const said = text.trim(), start = text.indexOf(said); take([{ start, end: start + said.length, is: field, key: norm(said) || said, said }]) }
    // Where somebody lives begins with a number, so it is looked for before the numbers are.
    const spaced = () => bare.replaceAll('\u00a0', ' ')
    take(placesIn(spaced(), shelf, known, free, own))
    const asNumber = ({ start, end, is }: { start: number; end: number; is: 'phone' | 'number' }): Span => { const said = text.slice(start, end); return { start, end, is, key: is === 'phone' ? tail(digitsOf(said)) : said.toUpperCase().replace(/[^A-Z0-9]/g, ''), said } }
    // "09.11.22.23.33" begins like a day.
    take(likeDays(bare, isKnown).map(asNumber))
    blank(daysIn(bare))
    take(numbersIn(bare, isKnown).map(asNumber))
    if (shut('name')) {
      const strangers = () => (free ? [{ index: 0, words: spaced() }] : [...spaced().matchAll(FENCED)].map((one) => ({ index: one.index + one[0].indexOf(one[1]!), words: one[1]! }))).flatMap(({ index, words }) => strangersIn(words, known).map((one) => ({ start: index + one.start, end: index + one.end })))
      // Looked for with everybody known still in it too: half of a name is known, and what stands beside it is the rest of the same one.
      const whole = strangers()
      take(namesIn(bare, text, shelf, known))
      // Mask standalone VN cities after known names so a name like "Company (Hà Nội)" is hidden whole instead of leaking its prefix.
      take(citiesIn(bare, own))
      for (const all of [whole, strangers]) take((typeof all === 'function' ? all() : all).flatMap(({ start, end }) => [...bare.slice(start, end).matchAll(LEFT)].map((one): Span => ({ start: start + one.index, end: start + one.index + one[0].length, is: 'name', key: norm(one[0]), said: one[0] }))))
    } else {
      take(citiesIn(bare, own))
    }
    const bits: string[] = []; let at = 0, cut = 0
    const upTo = (end: number) => {
      for (; cuts[cut] && cuts[cut]!.start <= end; cut += 1) { const one = cuts[cut]!; if (one.start >= at) bits.push(given.slice(at, one.start)); bits.push('…'); at = Math.max(at, one.end) }
      if (at < end) { bits.push(given.slice(at, end)); at = end }
    }
    for (const one of spans.sort((a, z) => a.start - z.start)) {
      const start = back ? back[one.start]! : one.start, end = back ? back[one.end]! : one.end
      upTo(start)
      // All of it is in what is not told.
      if (at >= end) continue
      bits.push(this.stand({ ...one, said: given.slice(start, end) })); at = Math.max(at, end)
    }
    upTo(given.length)
    return bits.join('') as Masked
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
/** Does this word stand for the person it could stand for? `sure`: it is written as their name is. Many a given name is a word of every day too ("hoa", "an", "trọng"),
 *  and what stands beside it says which it is. */
function means(word: Said, sure: boolean, isTitled: () => string | undefined, isAlone: () => boolean, isGoods: () => boolean, next: string | undefined): boolean {
  if (word.cap && !isEveryday(word.low)) return true
  const title = isTitled()
  // "chị Mai" is somebody, "khách Vàng" may be a kind of customer.
  if (title && !(STOP.has(word.low) && !(word.cap && !WEAK.has(title))) && !TITLES.has(word.low) && (word.cap || !(isEveryday(word.low) && WEAK.has(title))) && !(!word.cap && next && isPair(word.low, next))) return true
  if (word.cap || !sure || isEveryday(word.low)) return false
  return isOrdinary(word.low) ? isAlone() : !isGoods()
}
function namesIn(bare: string, text: string, shelf: Shelf, known: Known[]): Span[] {
  const words = [...bare.matchAll(WORD)].map((one) => ({ at: one.index, end: one.index + one[0].length, low: one[0].normalize('NFC').toLowerCase(), key: fold(one[0]), cap: /^\p{Lu}/u.test(one[0]) })), out: Span[] = []
  const between = (n: number) => bare.slice(words[n - 1]!.end, words[n]!.at)
  const middles = (from: number, step: 1 | -1, { words: all, key }: Name) => {
    const inner = new Set(all.slice(1, -1))
    for (let n = from + step; inner.has(words[n]?.key ?? '') && /^[\s_|,.;:'"-]{1,5}$/.test(between(step > 0 ? n : n + 1)) && (words[n]!.cap || !isEveryday(words[n]!.low)); n += step) out.push({ start: words[n]!.at, end: words[n]!.end, is: 'name', key: `${key} ${words[n]!.key}`, said: text.slice(words[n]!.at, words[n]!.end) })
  }
  for (let n = 0; n < words.length; n += 1) {
    const word = words[n]!, found = shelf.named(words, n, (many) => { for (let m = 1; m < many; m += 1) if (!GAP.test(between(n + m))) return false; return true })
    const does = (sure: boolean) => means(word, sure, () => { const before = words[n - 1]; return before && TITLES.has(before.low) && TITLED.test(between(n)) ? before.low : undefined }, () => alone(text, word.at, word.end), () => known.some((each) => each.goods.has(word.key)), words[n + 1]?.low)
    if (found) {
      const last = words[n + found.words.length - 1]!, sure = () => found.ways.has(marksOf(word.low)) || word.low === word.key
      if (found.cell && found.words.length === 1) { if (word.cap && alone(text, word.at, last.end)) { out.push({ start: word.at, end: last.end, is: 'name', key: found.key, said: text.slice(word.at, last.end) }); continue } }
      else if (found.words.length > 1 || (word.cap && found.rare) || (!isEveryday(word.low) && sure()) || does(sure()) || (isEveryday(word.low) && word.cap && alone(text, word.at, last.end))) { out.push({ start: word.at, end: last.end, is: 'name', key: found.key, said: text.slice(word.at, last.end) }); n += found.words.length - 1; continue }
    }
    const half = shelf.half(word)
    if (half === undefined || !does(true)) continue
    out.push({ start: word.at, end: word.end, is: 'name', ...(half ? { key: half.of.key, part: half.part, full: half.of.said } : { key: word.low }), said: text.slice(word.at, word.end) })
    // What stands between the two of them is theirs as well: "Bảo" of "| Đinh Bảo | Khuê |".
    if (half) middles(n, half.part === 1 ? 1 : -1, half.of)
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
    if (TITLES.has(one.low) && words[n + 1] && /^(?:\.[ \t]*|[ \t]+)$/.test(text.slice(one.end, words[n + 1]!.at))) {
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

const boundary = /(?<![\p{N}\p{L}])/u.source, gap = /[ \t]+/.source
const unitNumber = /\d{1,5}[a-zA-Z]?/.source, titleWord = /\p{Lu}[\p{L}\p{M}]*/u.source
const namePart = /\p{Lu}[\p{L}\p{M}'’.-]*/u.source
const districts = [
  'phường', 'phuong', 'xã', 'thị trấn', 'quận', 'quan', 'huyện', 'huyen', 'thành phố', 'thanh pho', 'tỉnh', 'tinh',
  'đường', 'duong', 'ngõ', 'ngách', 'hẻm', 'hem', 'kiệt', 'tổ', 'ấp', 'thôn', 'khu phố', 'chung cư',
  'tòa', 'toà', 'lầu', 'tầng', 'lô', /(?:p|q|tt)\.|tp\.?/.source,
]
const district = new RegExp(`${boundary}(?:${districts.join('|')})(?!\\p{L})`, 'giu')
const districtName = new RegExp(String.raw`^\s*(?:\d+|${titleWord}(?:${gap}${titleWord}){0,4})`, 'u')
const house = new RegExp(String.raw`${boundary}(?:(?:sn|số nhà|nhà số)\s*)?${unitNumber}(?:/${unitNumber})*,?${gap}(?:(?:đường|duong)${gap})?(?=\p{Lu}[\p{M}\p{Ll}])`, 'gu')
const streetName = new RegExp(`^${titleWord}(?:${gap}${titleWord})+`, 'u')
const roads = 'avenue ave boulevard blvd close court ct crescent drive dr gardens hill lane ln park place pl quay road rd row square sq street st terrace walk way'.split(' ')
const street = new RegExp(String.raw`${boundary}${unitNumber},?${gap}(?:${namePart}${gap}){1,4}(?:${roads.join('|')})\b\.?`, 'giu')
const town = /\p{Lu}[\p{M}\p{L}-]*/u.source
const numberedLast = new RegExp(String.raw`${boundary}${town}(?:allee|gasse|laan|platz|straat|strasse|straße|str\.|weg)${gap}\d{1,4}[a-z]?(?![\p{N}\p{L}])`, 'gu')
const postcode = /\p{Lu}{1,2}\d[\d\p{Lu}]?[ \t]*\d\p{Lu}{2}/u.source
const locality = String.raw`${namePart}(?:${gap}(?:${namePart}|\d{1,6}))*`
const continuation = new RegExp(String.raw`^,?[ \t]*(?:${postcode}|\d{4,6}(?:${gap}\p{Lu}[\p{M}\p{L}-]+)?|${locality})(?=[ \t]*(?:[),.;\n⟧]|$))`, 'u')

function placesIn(bare: string, shelf: Shelf, known: Known[], free?: boolean, own: readonly string[] = []): Span[] {
  const out: Span[] = [], covered = new Uint8Array(bare.length)
  function record(start: number, end: number) {
    if (covered[start]) return
    const said = bare.slice(start, end).replace(/[-\s,;.]+$/u, ''), key = norm(said)
    if (said.includes(BLANK) || own.some(address => ` ${address} `.includes(` ${key} `))) return
    end = start + said.length
    covered.fill(1, start, end)
    out.push({ start, end, said, key, is: 'place' })
  }
  if (shelf.places()) {
    const tokens = Array.from(bare.matchAll(WORD), ({ index, 0: word }) => ({ at: index, end: index + word.length, key: fold(word) }))
    for (let i = 0; i < tokens.length;) {
      const count = shelf.placed(tokens, i)
      if (count) record(tokens[i]!.at, tokens[i + count - 1]!.end)
      i += count || 1
    }
  }
  const productWord = (word: string) => COMMON.has(word.toLowerCase()) || known.some(entry => entry.goods.has(fold(word)))
  function scan(text: string, base: number) {
    function include(match: RegExpExecArray, extra = '') {
      let end = match.index + match[0].length + extra.length
      while (true) {
        const tail = continuation.exec(text.slice(end))
        if (!tail) break
        end += tail[0].length
      }
      record(base + match.index, base + end)
    }
    for (const pattern of [street, numberedLast, house, district]) {
      for (const hit of text.matchAll(pattern)) {
        if (pattern === street || pattern === numberedLast) { include(hit); continue }
        const rest = text.slice(hit.index + hit[0].length)
        const name = (pattern === district ? districtName : streetName).exec(rest)?.[0]
        if (name && (pattern === district || !name.split(/\s+/).some(productWord))) include(hit, name)
      }
    }
  }
  if (free) scan(bare, 0)
  else for (const match of bare.matchAll(FENCED)) scan(match[1]!, match.index + '⟦outside: '.length)
  return out
}
// Mask Vietnamese provinces/cities consistently everywhere, whether or not prefixed with `TP`.
function citiesIn(bare: string, own: readonly string[] = []): Span[] {
  const out: Span[] = []
  for (const hit of bare.matchAll(VN_CITIES)) {
    const start = hit.index, said = hit[0].replace(/[-\s,;.]+$/u, ''), key = norm(said)
    if (!said || said.includes(BLANK) || own.some(address => ` ${address} `.includes(` ${key} `))) continue
    out.push({ start, end: start + said.length, said, key, is: 'place' })
  }
  return out
}
