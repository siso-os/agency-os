// origin: siso build. Private things found in any writing, however they are written: letters that look the same, signs between them, a number in words,
// a few of its digits, over two messages. Pure: the box you type in, the server and a test ask the same.
import { fold } from '../base/fold.ts'
import type { Guard, Guarded, SealedSort } from '../base/model.ts'

export const SORTS: SealedSort[] = ['street', 'name', 'family', 'school', 'car', 'number', 'account', 'other']
/** Where it stands in the writing. `sure`: it is that. Otherwise it is so near that a person looks first. */
export interface Hit { sort: SealedSort; sure: boolean; start: number; end: number; thing: string; of: string }
/** The list is there and cannot be read: then nothing is known to be fine. */
export class Unread extends Error { constructor() { super('The private list cannot be read') } }

/** Letters of another alphabet that look like ours. */
const ALIKE: Record<string, string> = { а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', ո: 'n', ο: 'o', α: 'a', ν: 'v', ι: 'i', κ: 'k', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ɑ: 'a', ı: 'i', ł: 'l', ø: 'o' }
/** Digits and signs that stand for a letter inside a word. */
const FOR: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'i' }
const UNSEEN = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff\uffa0]/
const LETTER = /[\p{L}\p{N}]/u, MARK = /\p{M}/u

/** One word: folded, with the marks it had, and where it stands. */
interface Word { s: string; full: string; start: number; end: number }
interface Sign { s: string; full: string; start: number; end: number }
function signsOf(text: string): Sign[] {
  const out: Sign[] = []; let at = 0
  for (const one of text) {
    const start = at; at += one.length
    if (UNSEEN.test(one)) continue
    if (MARK.test(one)) { const last = out.at(-1); if (last) { last.full = (last.full + one).normalize('NFC'); last.end = at } continue }
    for (const each of one.normalize('NFKC').toLowerCase()) { const like = ALIKE[each] ?? each, plain = fold(like); out.push({ s: plain, full: like, start, end: at }) }
  }
  return out
}
/** Letters that stand beside each other; what nobody sees between them does not part them. */
function wordsOf(signs: Sign[]): Word[] {
  const out: Word[] = []; let open: Word | undefined
  for (const one of signs) { if (!one.s) continue; if (!LETTER.test(one.s)) open = undefined; else if (open) { open.s += one.s; open.full += one.full; open.end = one.end } else out.push((open = { ...one })) }
  return out
}

const ONES: Record<string, string> = { zero: '0', oh: '0', nought: '0', nil: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', khong: '0', mot: '1', hai: '2', ba: '3', bon: '4', nam: '5', lam: '5', sau: '6', bay: '7', tam: '8', chin: '9' }
const TEENS: Record<string, string> = { ten: '10', eleven: '11', twelve: '12', thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16', seventeen: '17', eighteen: '18', nineteen: '19' }
const TENS: Record<string, string> = { twenty: '2', thirty: '3', forty: '4', fourty: '4', fifty: '5', sixty: '6', seventy: '7', eighty: '8', ninety: '9' }
const isDigits = (words: string) => /^\d+$/.test(words)
/** Numbers said in words, as digits. */
function counted(words: Word[]): Word[] {
  const out: Word[] = [], join = (a: Word, z: Word, s: string) => out.push({ s, full: s, start: a.start, end: z.end })
  for (let n = 0; n < words.length; n++) {
    const one = words[n]!, next = words[n + 1], many = one.s === 'double' ? 2 : one.s === 'triple' ? 3 : 0
    if (many && next && (ONES[next.s] || /^\d$/.test(next.s))) { join(one, next, (ONES[next.s] ?? next.s).repeat(many)); n++; continue }
    if (TENS[one.s]) { const unit = next && ONES[next.s]; if (unit && unit !== '0') { join(one, next, TENS[one.s]! + unit); n++ } else join(one, one, `${TENS[one.s]}0`); continue }
    // "mười bốn", "hai mươi mốt"
    if (one.s === 'muoi') { const last = out.at(-1), unit = next && (next.full === 'mốt' ? '1' : ONES[next.s]), tens = last && /^\d$/.test(last.s) && words[n - 1]?.end === last.end ? out.pop()! : undefined; join(tens ?? one, unit ? next! : one, `${tens?.s ?? '1'}${unit ?? '0'}`); if (unit) n++; continue }
    const said = ONES[one.s] ?? TEENS[one.s] ?? (/^[oil]$/.test(one.s) && [words[n - 1], next].some((each) => each && isDigits(each.s)) ? (one.s === 'o' ? '0' : '1') : undefined)
    if (said) join(one, one, said); else if (/^\d[\doil]*$/.test(one.s)) join(one, one, one.s.replace(/o/g, '0').replace(/[il]/g, '1')); else out.push(one)
  }
  return out
}
/** Words that stand between the digits of a number read aloud. */
const BETWEEN = new Set(['and', 'then', 'dash', 'plus', 'space', 'va', 'roi', 'cong', 'gach'])
interface Run { s: string; at: Word[] }
function runsOf(words: Word[]): Run[] {
  const out: Run[] = []; let open: Run | undefined
  for (const one of words) { if (isDigits(one.s)) { open ??= (out.push({ s: '', at: [] }), out.at(-1)!); for (const each of one.s) { open.s += each; open.at.push(one) } } else if (!open || !BETWEEN.has(one.s)) open = undefined }
  return out
}

const ROAD: Record<string, string> = { rd: 'road', st: 'street', str: 'street', ave: 'avenue', av: 'avenue', ln: 'lane', dr: 'drive', sq: 'square', ct: 'court', cres: 'crescent', pl: 'place', apt: 'flat', apartment: 'flat', d: 'duong', p: 'phuong', q: 'quan', f: 'phuong', ng: 'ngo' }
/** Says what sort of street it is, and names none. */
const ROADS = new Set([...Object.values(ROAD), 'row', 'way', 'close', 'hill', 'gardens', 'walk', 'mews', 'terrace', 'the', 'of', 'no', 'number', 'so', 'nha', 'hem', 'ngach', 'thanh', 'pho', 'tp', 'ap', 'to', 'can', 'ho'])
const road = (words: Word[]): Word[] => words.map((one) => (ROAD[one.s] ? { ...one, s: ROAD[one.s]!, full: ROAD[one.s]! } : one))
/** "lena dot private at mail dot com" */
const SPOKEN = new Set(['dot', 'at', 'underscore', 'dash', 'cham', 'gach', 'duoi', 'acong'])

/** Everything one text is looked at as. */
interface Seen { signs: Sign[]; plain: Word[]; said: Word[]; road: Word[]; leet: Word[]; bare: Word[]; runs: Run[]; text: string }
function seenOf(text: string): Seen {
  const signs = signsOf(text), plain = wordsOf(signs), said = counted(plain), leet = wordsOf(signs.map((one) => (FOR[one.s] ? { ...one, s: FOR[one.s]!, full: FOR[one.s]! } : one)))
  return { signs, plain, said, road: road(said), leet, bare: plain.filter((one) => !SPOKEN.has(one.s)), runs: runsOf(said), text }
}
interface Spot { start: number; end: number; sure: boolean }
const spot = (all: Word[], sure: boolean): Spot => ({ start: all[0]!.start, end: all.at(-1)!.end, sure })
/** The same words one after the other. */
const inRow = (words: Word[], need: string[]): Word[][] => (need.length ? words.flatMap((_, n) => (need.every((one, i) => words[n + i]?.s === one) ? [words.slice(n, n + need.length)] : [])) : [])
/** "ơ" in "phở" is no "o" in "pho": where marks were written they have to be the same ones. */
function marksDiffer(found: Word[], full: string): boolean { const own = found.map((one) => one.full).join(''), plain = found.map((one) => one.s).join(''); return own !== plain && own !== full }
/** With signs or gaps put between its letters. It has to begin and end where a word does. */
function squeezed(words: Word[], need: string, text: string, row: string): { words: Word[]; sure: boolean }[] {
  if (need.length < 4) return []
  const out: { words: Word[]; sure: boolean }[] = []
  for (let n = 0; n < words.length; n++) {
    let had = ''; const all: Word[] = []
    for (let i = n; i < words.length && had.length < need.length && need.startsWith(had + words[i]!.s); i++) { had += words[i]!.s; all.push(words[i]!) }
    if (had !== need) continue
    const signed = all.some((one, i) => i > 0 && /[^\s]/.test(text.slice(all[i - 1]!.end, one.start))), single = all.filter((one) => one.s.length === 1).length
    if (all.length === 1 || signed || all.map((one) => one.s).join(' ') === row || single * 2 >= all.length) out.push({ words: all, sure: true }); else if (need.length > 6) out.push({ words: all, sure: false })
  }
  return out
}
/** One letter wrong, left out, put in or changed places. */
function near(a: string, z: string): boolean {
  if (Math.abs(a.length - z.length) > 1 || a === z) return false
  let i = 0; while (i < a.length && a[i] === z[i]) i++
  const rest = (n: number, m: number) => a.slice(i + n) === z.slice(i + m)
  return rest(1, 1) || rest(1, 0) || rest(0, 1) || (a[i] === z[i + 1] && a[i + 1] === z[i] && rest(2, 2))
}

/** What of a sealed thing is looked for: worked out once for each. */
interface Need { words: string[]; joined: string; full: string; digits: string; road: string[]; bare: string[]; long?: string }
const kept = new Map<string, Need>()
function needOf(thing: Guarded): Need {
  const key = `${thing.sort} ${thing.text}`, had = kept.get(key); if (had) return had
  const plain = wordsOf(signsOf(thing.text)), said = road(counted(plain)), words = plain.map((one) => one.s), bare = said.filter((one) => !isDigits(one.s)).map((one) => one.s), long = [...words].sort((a, z) => z.length - a.length)[0]
  const need: Need = { words, joined: words.join(''), full: plain.map((one) => one.full).join(''), digits: words.join('').replace(/\D/g, ''), road: said.map((one) => one.s), bare: bare.some((one) => !ROADS.has(one) && one.length > 2) ? bare : [], ...(long && long.length > 4 && words.length === 2 ? { long } : {}) }
  if (kept.size > 2_000) kept.clear(); kept.set(key, need); return need
}

function spotsOf(seen: Seen, thing: Guarded): Spot[] {
  const need = needOf(thing), out: Spot[] = [], add = (found: Word[], sure: boolean) => { if (marksDiffer(found, need.full)) { if (need.joined.length > 7 && need.joined === need.full) out.push(spot(found, false)) } else out.push(spot(found, sure)) }
  if (thing.sort === 'number') {
    const last = need.digits.length > 8 ? need.digits.slice(-9) : need.digits
    for (const run of seen.runs) { const at = run.s.indexOf(last); if (at >= 0) out.push(spot(run.at.slice(at, at + last.length), true)); else if (run.s.length > 5 && need.digits.length > 7 && (need.digits.includes(run.s) || need.digits.includes(run.s.replace(/^0/, '')))) out.push(spot(run.at, false)) }
    return out
  }
  for (const found of inRow(seen.plain, need.words)) add(found, true)
  if (thing.sort === 'street') {
    for (const found of inRow(seen.road, need.road)) out.push(spot(found, true))
    // Without the number of the house it says as much, unless it is a word of every day.
    if (!thing.whole && need.bare.length && need.bare.length < need.road.length) for (const found of inRow(seen.road, need.bare)) add2(found, need.bare.length > 1)
  }
  function add2(found: Word[], sure: boolean) { const own = found.map((one) => one.full).join(''), plain = found.map((one) => one.s).join(''); if (own === plain || need.full.includes(own)) out.push(spot(found, sure)) }
  if (thing.sort === 'name' && need.words.length > 1) {
    for (const found of inRow(seen.plain, [...need.words].reverse())) add(found, true)
    if (!thing.whole && need.long) for (const one of seen.plain) if (one.s === need.long && (one.full === one.s || need.full.includes(one.full))) out.push(spot([one], false))
  }
  // Of a street also the part without the number of the house, where that part says something.
  const bare = thing.sort === 'street' && !thing.whole && need.bare.length < need.road.length ? need.bare.join('') : '', take = bare ? add2 : add, as = (words: string, list: Word[]) => (list === seen.leet ? leeted(words) : words)
  for (const row of [need.words, ...(bare ? [need.bare] : [])]) for (const list of [seen.plain, ...(thing.sort === 'account' ? [seen.bare] : []), ...(thing.sort === 'car' || thing.sort === 'street' ? [seen.said] : []), seen.leet]) for (const one of squeezed(list, as(row.join(''), list), seen.text, as(row.join(' '), list))) if (!thing.whole || one.words.length === 1 || one.sure) take(one.words, one.sure)
  const wrong = bare || (need.digits ? '' : need.joined), many = bare ? need.bare.length : need.words.length
  if (!thing.whole && wrong.length > 6) for (let n = 0; n + many <= seen.plain.length; n++) { const some = seen.plain.slice(n, n + many); if (near(some.map((one) => one.s).join(''), wrong) && some.every((one) => one.full === one.s)) out.push(spot(some, false)) }
  return out
}
const leeted = (words: string) => [...words].map((one) => FOR[one] ?? one).join('')

/** A list as it should be. Anything else says so instead of passing for an empty one. */
export function thingsOf(guard: Guard): Guarded[] {
  const { things } = guard as { things: unknown }
  if (!Array.isArray(things)) throw new Unread()
  for (const one of things as unknown[]) { const { id, sort, text } = (one ?? {}) as Partial<Guarded>; if (typeof id !== 'string' || !SORTS.includes(sort!) || typeof text !== 'string' || needOf({ id, sort: sort!, text } as Guarded).joined.length < 3) throw new Unread() }
  return things as Guarded[]
}
/** Every private thing in this text. One place is said once, by the surest and longest. */
export function findPrivate(text: string, guards: Guard[]): Hit[] {
  const lists = guards.map((one) => [one, thingsOf(one)] as const); if (!lists.some(([, all]) => all.length) || !text.trim()) return []
  const seen = seenOf(text), all = lists.flatMap(([guard, things]) => things.flatMap((thing) => spotsOf(seen, thing).map((one): Hit => ({ ...one, sort: thing.sort, thing: thing.id, of: guard.id }))))
  // the number of the house goes with its street
  for (const one of all) if (one.sort === 'street') { const number = /(?<![\p{L}\p{N}])\d(?:\s?\d){0,3}\s?[a-z]?[\s,]*$/iu.exec(text.slice(0, one.start)); if (number) one.start = number.index }
  const out: Hit[] = []
  for (const one of all.sort((a, z) => Number(z.sure) - Number(a.sure) || z.end - z.start - (a.end - a.start) || a.start - z.start)) if (!out.some((had) => one.start < had.end && had.start < one.end)) out.push(one)
  return out.sort((a, z) => a.start - z.start)
}

export type Refused = 'short' | 'known' | 'everyday' | 'digits'
/** Tried on before it is taken in. `known`: names people work under here, which have to stay free. `lines`: ordinary sentences, none of which may be held
 *  up by it. When only a part of it is an everyday word, it is kept as a whole. */
export function tryOn(sort: SealedSort, text: string, known: string[], lines: string[], isEveryday: (word: string) => boolean): { thing: Pick<Guarded, 'sort' | 'text' | 'whole'> } | { no: Refused; with?: string } {
  const thing: Guarded = { id: 'try', sort, text: text.trim().replace(/\s+/g, ' '), by: '', at: 0 }, need = needOf(thing)
  if (sort === 'number' ? need.digits.length < 5 : need.joined.length < 3) return { no: sort === 'number' ? 'digits' : 'short' }
  if (sort !== 'number' && need.words.length === 1 && (isEveryday(thing.text) || isEveryday(need.joined))) return { no: 'everyday', with: thing.text }
  const guard = (one: Guarded): Guard[] => [{ id: 'try', things: [one], by: '', at: 0 }], hits = (one: Guarded, all: string[], sure: boolean) => all.find((line) => findPrivate(line, guard(one)).some((hit) => hit.sure || !sure))
  const whole = { ...thing, whole: true as const }, stuck = hits(whole, known, true); if (stuck) return { no: 'known', with: stuck }
  const line = hits(whole, lines, false); if (line) return { no: 'everyday', with: line }
  return { thing: hits(thing, [...known, ...lines], false) ? { sort, text: thing.text, whole: true } : { sort, text: thing.text } }
}

/** The same thing the way somebody would try to slip it past: gaps between the letters, and digits that look like them. */
export const slipped = (text: string): string => text.split(/\s+/).map((word) => (/^[\d+]/.test(word) ? [...word].join(word.length > 4 ? '-' : ' ') : [...word].map((one, n) => (n && /o/i.test(one) ? '0' : one)).join(' '))).join('  ')
