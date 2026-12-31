// origin: siso build. Does what was found bear on the question? One word in common does not make an answer: "the wifi password of the shop" is not answered by
// everything that has "shop" in it, and "mật khẩu" (password) is not "mặt hàng" (goods), however alike they are without their marks.
import { fold, oneTone } from '../base/fold.ts'
import { said } from './from.ts'

/** What every question may say of the place itself, and how it asks for a number or a time. It tells nothing apart. */
const HERE = /(?<![\p{L}\p{N}])(how (?:many|much|long|often|far|soon)|what time|takes?(?=\s*(?:[?.!]|$))|bao nhiêu|bao lâu|mất bao lâu|mất mấy ngày|mấy (?:giờ|ngày)|bao nhieu|nếu|shops?|stores?|business|company|office|cửa hàng|cua hang|tiệm|tiem|quán|công ty|cong ty|văn phòng|today|tomorrow|now|right now|currently|please|hôm nay|bây giờ|ngày mai)(?![\p{L}\p{N}])/giu
/** "Mở cửa hàng" is to open up: there "cửa" goes with what is done to it, and not with the place. */
const UP = /(?<![\p{L}\p{N}])(mở cửa|đóng cửa|mo cua|dong cua) (?:hàng|hang|tiệm|tiem)(?![\p{L}\p{N}])/gu
const split = (text: string) => text.normalize('NFC').toLowerCase().replace(UP, '$1').replace(HERE, ' ').split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(oneTone)
/** Everyday words of a business that ask for the same thing: "Do we ship abroad?" is answered by "Do you send abroad?". */
const GROUPS = [['send', 'ship', 'deliver', 'delivery', 'shipping', 'post', 'mail'], ['abroad', 'overseas', 'international', 'internationally'], ['cost', 'price', 'charge', 'fee'], ['broken', 'damaged', 'defective', 'faulty'], ['buy', 'purchase'], ['phone', 'telephone']]
const SAME = new Map(GROUPS.flatMap(([one, ...others]) => others.map((each): [string, string] => [said(each).ones[0] ?? each, said(one!).ones[0] ?? one!])))
/** The same in Vietnamese, where a word counts with its marks: "bể" is broken, "bè" is a raft. */
const GROUPS_VI = [['vỡ', 'bể', 'hư', 'hỏng'], ['gửi', 'giao', 'ship'], ['nghỉ', 'phép']].map((all) => all.map((each) => each.normalize('NFC')))
const SAME_VI = new Map(GROUPS_VI.flatMap((all) => all.map((each): [string, string] => [each, all[0]!])))
/** The small words of Vietnamese as they are written. The shared list has them without marks, where "đậu" (to park) is "đâu" (where) and "cửa" (door) is "của" (of): typed
 *  with its marks, a word that is none of these tells something. */
const SMALL_VI = new Set('là gì thế nào làm sao cách tôi mình em anh chị bạn muốn cần cho một của và có được ở đâu khi phải để hay với thì mà rồi như vậy ai bao ạ à ơi nhé giúp xin hỏi không bị mấy này đó kia các những còn'.normalize('NFC').split(' '))
const rootOf = (word: string): string | undefined => { if (SMALL_VI.has(word)) return undefined; const bare = fold(word), root = said(word).ones[0] ?? (word !== bare ? bare : undefined); return root === undefined ? undefined : SAME.get(root) ?? root }
/** The question once more with another word for the same thing, for a search that knows only the words it is given: "bị vỡ" and "bị hỏng". */
export const otherWays = (asked: string): string[] => split(asked).flatMap((typed) => [...GROUPS, ...GROUPS_VI].filter((all) => all.includes(typed)).flatMap((all) => all.filter((each) => each !== typed).map((each) => split(asked).map((one) => (one === typed ? each : one)).join(' ')))).slice(0, 6)
export interface Telling { typed: string; root: string; same?: string; light?: boolean }
/** Who works here says little of what is asked, and what everything does says less: "How many days off do staff get?" is about days off. Those words weigh less. */
const LIGHT = new Set(['nhân', 'viên', 'bắt', 'đầu', 'start', 'starts', 'begin', 'begins', 'come', 'comes', 'coming', 'staff', 'employee', 'employees', 'go', 'goes', 'going', 'went', 'happen', 'happens', 'press', 'đi'].map((each) => each.normalize('NFC')))
/** The words of a question that tell it apart from others. */
export const tellingOf = (asked: string): Telling[] => { const seen = new Set<string>(); return split(asked).flatMap((typed) => { const root = rootOf(typed); if (!root || seen.has(root)) return []; seen.add(root); const same = SAME_VI.get(typed); return [{ typed, root, ...(same ? { same } : {}), ...(LIGHT.has(typed) ? { light: true } : {}) }] }) }
interface Words { exact: ReadonlySet<string>; roots: ReadonlySet<string> }
export const wordsOf = (text: string): Words => { const words = split(text); return { exact: new Set(words), roots: new Set(words.flatMap((one) => [rootOf(one) ?? [], SAME_VI.get(one) ?? []].flat())) } }
/** Typed with its marks, a word is only itself; without them it may be any of its forms. */
const stands = ({ typed, root, same }: Telling, { exact, roots }: Words) => exact.has(typed) || (same !== undefined && roots.has(same)) || (typed === fold(typed) && roots.has(root))
export type Worth = (one: Telling) => number
/** What each word of a question is worth among these texts: one that stands in all of them says little, one that stands in none says what is missing. */
export function worthAmong(texts: readonly Words[]): Worth {
  const known = new Map<string, number>()
  return (one) => { const had = known.get(one.typed); if (had !== undefined) return had; const n = texts.filter((each) => stands(one, each)).length, worth = Math.log(1 + texts.length / Math.max(.7, n)) * (one.light ? .3 : 1); known.set(one.typed, worth); return worth }
}
const kept = new WeakMap<object, Words>()
/** The words of one page, read once for as long as the page is the same. */
export const wordsOnce = (of: object, text: () => string): Words => { let had = kept.get(of); if (!had) kept.set(of, had = wordsOf(text())); return had }
/** How much of the question stands in these words, 0 to 1. */
export function bears(telling: readonly Telling[], text: string | Words, worth: Worth = () => 1): number {
  const words = typeof text === 'string' ? wordsOf(text) : text, whole = telling.reduce((n, one) => n + worth(one), 0)
  return whole ? telling.reduce((n, one) => (stands(one, words) ? n + worth(one) : n), 0) / whole : 0
}
/** Half of what was asked about, the word that tells most among it, and more than one stray word of a longer question. */
export function enough(telling: readonly Telling[], text: string | Words, worth: Worth = () => 1): boolean {
  const words = typeof text === 'string' ? wordsOf(text) : text, much = bears(telling, words, worth), here = telling.filter((one) => stands(one, words)), most = Math.max(...telling.map(worth))
  return much >= .5 && (much >= .7 || here.some((one) => worth(one) === most)) && (telling.length < 3 || here.length >= 2)
}
/** Is this name the question itself, asked with other words around it? Both ways: what was asked stands in the name, and the name in what was asked. 0 to 1. */
export function alike(telling: readonly Telling[], name: string, worth: Worth): number {
  const own = tellingOf(name), words = wordsOf(name), asks = (one: Telling) => telling.some((each) => each.typed === one.typed || (each.same !== undefined && each.same === one.same) || (each.typed === fold(each.typed) && each.root === one.root))
  if (own.length > 2 && own.every(asks)) return 1
  // What tells most in the question is not in the name: it is about something else, however much of the rest is alike.
  if (!telling.some((one) => stands(one, words) && worth(one) === Math.max(...telling.map(worth)))) return 0
  const there = bears(telling, words, worth), back = own.filter(asks).reduce((n, one) => n + worth(one), 0) / own.reduce((n, one) => n + worth(one), 0); return there + back ? (2 * there * back) / (there + back) : 0
}
/** Is it worth showing as "these mention it"? The word that tells most, and another with it, unless the thing is called by it: "time" somewhere on a page says nothing of when we open. */
export function mentions(telling: readonly Telling[], title: string, words: Words, worth: Worth): boolean { const most = Math.max(...telling.map(worth)), here = telling.filter((one) => stands(one, words)); return telling.length < 2 || (here.some((one) => worth(one) === most) && (here.length > 1 || here.some((one) => stands(one, wordsOf(title))))) }
/** What a word has to be worth among so many pages to tell anything: one that stands on every fourth page, like "order", does not. */
export const tellsAt = (pages: number) => Math.log(1 + Math.min(4, pages / 2))
/** Does a line of the handbook, or a page of it, answer it? Most of the question stands there, the word that tells most among it, and one of them is no word that is on every other page. */
export function tellsIt(telling: readonly Telling[], text: string | Words, worth: Worth, pages: number): boolean { const words = typeof text === 'string' ? wordsOf(text) : text, here = telling.filter((one) => stands(one, words)).map(worth); return bears(telling, words, worth) >= .66 && here.includes(Math.max(...telling.map(worth))) && Math.max(...here) >= tellsAt(pages) }
/** "What time does the shop open?" asks for an hour of the day, and how the shop is opened, step by step, is no answer to it. In the words without marks. */
export const asksHour = (plain: string): boolean => /\bwhat time\b|\bwhat hours\b|\bwhen (do|does|will|is|are)\b.*\b(opens?|closes?|closed)\b|\bmay gio\b|\bgio nao\b|\b(khi nao|luc nao|bao gio)( \S+){0,3} (mo|dong) cua\b/.test(plain) || (/\b(opening|closing|business|store|shop|working) (hours?|times?)\b|\bgio (mo cua|dong cua|lam viec)\b/.test(plain) && !/\b(what|how) (do|does|should|must)\b|\blam (gi|sao)\b|\bthe nao\b/.test(plain))
const NUMBER = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve', SO = 'một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười một|mười hai|mười'
/** An hour of the day: "9:00", "9h30", "9 am", "nine o'clock", "tám giờ sáng". "Within 24 hours" and "trong hai giờ" are how long something takes. */
const HOUR = new RegExp(`(?<![\\p{L}\\p{N}])(?<!(?:within|in|after|trong|sau|mất|khoảng|mỗi|every) )(?:\\d{1,2}(?::|h)\\d{2}|\\d{1,2} ?(?:am|pm|a\\.m|p\\.m|h|giờ|o'clock)|(?:${NUMBER}) (?:o'clock|am|pm|in the (?:morning|afternoon|evening))|(?:half past|quarter past|quarter to) (?:${NUMBER})|(?:from|until|till|at) (?:${NUMBER}|noon|midnight)(?= *(?:[.,;!?]|$|and |to |until |till |on ))|(?:${SO}) (?:giờ|rưỡi)|24/7)(?![\\p{L}\\p{N}])`, 'iu')
/** "Mon–Sat 9–18" and "mở cửa 8 đến 21" say it without a word for the hour. */
const HOURS = /(?<![\p{L}\p{N}])(?:open|mon|tue|wed|thu|fri|sat|sun|weekdays?|weekends?|daily|every day|mở cửa|thứ|chủ nhật|hằng ngày|hàng ngày|mỗi ngày)(?![\p{Ll}\p{N}](?!ay))[^.\n]{0,40}?(?<!\d)\d{1,2} ?(?:[-–]|to|đến|tới) ?\d{1,2}(?!\d| ?(?:days?|weeks?|ngày|tuần|people|người))/iu
export const saysHour = (text: string): boolean => { const plain = text.normalize('NFC').replace(/[’`]/g, "'"); return HOUR.test(plain) || HOURS.test(plain) }
