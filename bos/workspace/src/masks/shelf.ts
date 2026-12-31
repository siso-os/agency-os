// origin: a partner's rules, taken over as code and set on the box. Every name and place that is known, laid out so that a text can be held against them. There are two that say the
// same: one made of everything that was read (`mask.ts`), and one that is kept (`kept.ts`).
import { fold } from '../base/fold.ts'

export const WORD = /[\p{L}\p{M}\p{N}]+/gu
export const norm = (text: string) => fold(text).match(WORD)?.join(' ') ?? ''
export interface Word { readonly key: string }
/** A word with its marks counted and not where they stand: "Thuý" and "Thúy" are the same, "Đạt" and "Đất" are not. */
export const marksOf = (word: string) => `${fold(word)}|${word.normalize('NFD').toLowerCase().match(/\p{M}|đ/gu)?.sort().join('') ?? ''}`
/** `ways`: a name of one word, in every way it is written here. `rare`: one of them is no word of every day. */
export interface Name { key: string; said: string; words: string[]; person: boolean; ways: Set<string>; rare?: boolean; /** Only where it stands alone: "Văn" between two others is somebody's, and "Văn phòng" is not. */ cell?: boolean }
/** A word as it stands in a text. */
export interface Said extends Word { /** Small. */ low: string; cap: boolean }
export interface Shelf {
  /** The longest name that begins at this word. `near`: do so many words stand beside each other there? */
  named(words: readonly Word[], n: number, near: (many: number) => boolean): Name | undefined
  /** Whose half this word is. `null`: of more than one. */
  half(word: Said): { of: Name; part: number } | null | undefined
  /** How many words of an address begin here. */
  placed(words: readonly Word[], n: number): number
  places(): boolean
}
/** A name as it is looked for. Nothing: it is none. */
export function nameOf(name: string): Omit<Name, 'person' | 'ways' | 'rare' | 'cell'> | undefined { const said = name.normalize('NFC').trim(), key = norm(said); return !/\p{L}/u.test(said) || key.length < 2 ? undefined : { key, said, words: key.split(' ') } }
export function placeOf(place: string): string[] | undefined { const words = norm(place).split(' '); return words.length > 1 && /\d/.test(place) ? words : undefined }

/** What comes before a street, and is none itself: "Căn hộ 5, …" is no address without what follows. */
const UNIT = new Set('số nhà ngõ ngách hẻm kiệt đường tổ ấp thôn khu phố chung cư căn hộ tòa toà lầu tầng lô phòng so nha ngach hem kiet duong thon khu chung cu can phong tang lau toa block unit flat floor room suite apartment apt no'.split(' '))
/** The lines of an address, and of each what stands before the first comma when that says the house and the street: people write no more than that. */
export const placesOf = (text: string): string[] => text.split('\n').flatMap((line) => { const head = line.includes(',') ? line.slice(0, line.indexOf(',')) : ''; return /\d/.test(head) && (head.normalize('NFC').toLowerCase().match(WORD) ?? []).filter((word) => !/\d/.test(word) && !UNIT.has(word)).length > 1 ? [line, head] : [line] })

/** The first and the last word of a name, as somebody wrote it. */
export const endsOf = (said: string): readonly (readonly [part: 1 | 2, word: string])[] => { const words = said.match(WORD) ?? []; return words.length > 1 ? [[1, marksOf(words[0]!)], [2, marksOf(words.at(-1)!)]] : [] }
/** Both halves of everybody, in every way they are written. A word without its marks is the half of everybody it could be, for that is how people type. */
export class Halves<T extends object> {
  private readonly marked = new Map<string, Map<T, 1 | 2>>()
  private readonly plain = new Map<string, Map<T, 1 | 2>>()
  put(one: T, part: 1 | 2, word: string) { for (const [all, key] of [[this.marked, word], [this.plain, word.slice(0, word.indexOf('|'))]] as const) { let had = all.get(key); if (!had) all.set(key, had = new Map()); if (!had.has(one)) had.set(one, part) } }
  drop(one: T, word: string) { for (const [all, key] of [[this.marked, word], [this.plain, word.slice(0, word.indexOf('|'))]] as const) { const had = all.get(key); if (had?.delete(one) && !had.size) all.delete(key) } }
  find({ key, low, cap }: Said): { of: T; part: 1 | 2 } | null | undefined {
    const any = this.plain.get(key); if (!any) return undefined
    const word = marksOf(low), bare = `${key}|`, sure = word === bare ? any : this.marked.get(word), typed = cap && word !== bare ? this.marked.get(bare) : undefined
    const all = sure && typed ? new Map([...typed, ...sure]) : (sure ?? typed)
    if (!all) return undefined
    if (all.size > 1) return null
    const [[of, part]] = all as unknown as [[T, 1 | 2]]; return { of, part }
  }
}
/** Two shelves held against a text at once: the longer name counts, and a half that is on both is of more than one. */
export const both = (a: Shelf, z: Shelf): Shelf => ({
  named: (words, n, near) => { const one = a.named(words, n, near), other = z.named(words, n, near); return other && (!one || other.words.length > one.words.length) ? other : one },
  half: (word) => { const one = a.half(word), other = z.half(word); return one === undefined ? other : other === undefined || one?.of.key === other?.of.key ? one : null },
  placed: (words, n) => Math.max(a.placed(words, n), z.placed(words, n)),
  places: () => a.places() || z.places(),
})
