// origin: a partner's live selling, its reading of one comment, taken over as code; the words are Vietnamese and English, and what says two things is left
// to a person. "A3 x2" is a claim, "A3 how much?" a question, "cancel A3" lets it go. Only a code that is shown that evening counts as one.
import { stripDiacritics } from '../base/fold.ts'

export type Is = 'claim' | 'cancel' | 'asks' | 'phone' | 'much' | 'other'
export interface Said { is: Is; parts: { code: string; n: number }[]; phone?: string }
export interface Rules { /** More of one thing in one comment is no claim: a slip of the finger, or a joke. */ most: number; /** A code alone is not one yet: it takes a number, or a word that says so. */ strict?: boolean }

/** One to three letters and one to four digits, however it was typed. */
export function codeOf(said: string): string | undefined {
  const compact = said.toUpperCase().replace(/\s/g, '')
  const split = compact.search(/[0-9]/)
  if (split < 1 || split > 3 || compact.length - split > 4) return
  if (!/[^A-Z]/.test(compact.slice(0, split)) && !/\D/.test(compact.slice(split))) return compact
}
/** The next one nobody has: A1, A2, A3. */
export function nextCode(had: readonly string[]): string { const last = had.at(-1), letters = /^[A-Z]+/.exec(last ?? '')?.[0] ?? 'A', all = new Set(had); let n = Number(/\d+$/.exec(last ?? '')?.[0] ?? 0) + 1; while (all.has(`${letters}${n}`)) n += 1; return `${letters}${n}` }

const bare = (text: string) => stripDiacritics(text.normalize('NFKC')).replace(/[×*]/g, 'x')
const quantities = new Map<string, number>()
for (const [index, names] of ['one mot', 'two hai', 'three ba', 'four bon tu', 'five nam', 'six sau', 'seven bay', 'eight tam', 'nine chin', 'ten muoi'].entries()) {
  for (const name of names.split(' ')) quantities.set(name, index + 1)
}
const units = 'pieces?|pcs?|pairs?|sets?|box(?:es)?|packs?|of|san pham|chiec|cai|cay|con|cap|c|bo|sp|hop|doi'
const count = '(\\d{1,3}|' + [...quantities.keys()].join('|') + ')'
const prefix = new RegExp('(?:^|[^a-z0-9.,])' + count + '\\s*(x|' + units + ')?\\s*$')
const suffix = new RegExp('^\\s*(x|sl|so ?luong|qty|-|:)?\\s*' + count + '(?:\\s*(' + units + '))?(?![a-z0-9%])')
const explicit = (token: string, marked: boolean) => marked || /^\d/.test(token)
const understood = (token: string, marked: boolean) => explicit(token, marked) || /^(one|mot|two|hai|three)$/.test(token)
const amount = (token: string) => quantities.get(token) ?? Number(token)

function quantity(left: string, right: string, shown: Set<string>) {
  const after = suffix.exec(right)
  if (after) {
    const [matched, sign, token, unit] = after, marked = !!(sign || unit)
    const next = /^\s*([a-z]{1,3}\d{1,4})/.exec(right.slice(matched.length))
    const belongsToNext = unit && !sign && next && shown.has(next[1]!.toUpperCase())
    if (!belongsToNext && understood(token!, marked)) {
      return { n: amount(token!), used: matched.length, definite: explicit(token!, marked) }
    }
  }
  const before = prefix.exec(left)
  if (before && understood(before[1]!, !!before[2])) return { n: amount(before[1]!), used: 0, definite: true }
  return { n: 1, used: 0, definite: false }
}

const phrase = (...groups: string[]) => new RegExp('(?<![a-z0-9])(?:' + groups.join('|') + ')(?![a-z0-9])', 'g')
const buy = phrase('chot|lay|dat|mua|gom|cho (em|minh|chi|anh|toi)', "tak(e|ing)|mine|sold|buy(ing)?|want|claim|grab|i'?ll have|for me")
const cancel = phrase('huy|bo don|thoi|(?:khong|ko|k|hok|dung) (?:lay|mua|chot|dat)(?: nua)?',
  "cancel(?:led)?|remove|drop|no longer|not taking|(?:do not|don'?t|didn't|no longer) (?:want|need|take|buy)|changed my mind")
const question = phrase('gia|bao nhieu|bn|nhieu|con (khong|ko|k|hang|hok)|mau (gi|nao)|ib|inbox|tu van|review|bao lau',
  'how much|prices?|cost|what size|sizes?|available|any left|still (there|have|got)|left|colou?rs?|ship(ping)?|dm|pm|info|details')

// Mask every contact number before scanning quantities. Only the first number is returned.
const phonePattern = /(?<![\p{L}\d])(?:(?:00|\+)\d{8,14}|0\d{8,10}|84\d{9}|[+0]\d{1,4}(?:[ .\s-]\d{2,4}){2,4}|84(?:[.\s-]\d{2,4}){3,4}|\(?\d{3}\)?[.\s-]\d{3}[.\s-]\d{4})(?!\d)/gu
export function phoneIn(said: string): { phone?: string; rest: string } {
  const text = said.normalize('NFKC'), first = text.match(phonePattern)?.[0]
  return first ? { phone: first.trim(), rest: text.replace(phonePattern, ' ; ') } : { rest: text }
}

export function readWord(said: string, codes: readonly string[], rules: Rules): Said {
  const { rest, ...contact } = phoneIn(said)
  const original = bare(rest), text = original.toLowerCase()
  const shown = new Set(codes.map(code => code.toUpperCase()))
  const totals = new Map<string, number>()
  let previous = 0, definite = false
  for (const match of text.matchAll(/(?<![a-z0-9])[a-z]{1,3}\s?\d{1,4}(?!\d)/g)) {
    const start = match.index, end = start + match[0].length
    if (start < previous) continue
    const code = codeOf(match[0])
    if (!code || !shown.has(code)) continue
    // Inside a sentence require capitals for a spaced code, e.g. "A 3".
    const raw = original.slice(start, end)
    if (/\s/.test(raw) && original.slice(0, start).trim() && raw !== raw.toUpperCase()) continue
    const result = quantity(text.slice(previous, start), text.slice(end), shown)
    previous = end + result.used
    definite ||= result.definite
    totals.set(code, result.n + (totals.get(code) ?? 0))
  }
  const parts = Array.from(totals, ([code, n]) => ({ code, n })).filter(part => part.n > 0)
  const answer = (is: Is): Said => ({ is, parts, ...contact })
  if (!parts.length) return answer(contact.phone ? 'phone' : 'other')
  const affirmative = text.replace(cancel, ' ')
  if (affirmative !== text) return answer(affirmative.match(buy) ? 'asks' : 'cancel')
  if (!definite && !text.match(buy) && (rules.strict || text.includes('?') || text.match(question))) return answer('asks')
  return answer(parts.some(part => part.n > rules.most) ? 'much' : 'claim')
}

export interface Come { who: string; words: string; /** Its name where it was written. */ id?: string; at?: number }
/** What stands under a comment and is none: "Like", "Reply", "2m". */
const FURNITURE = /^(?:like|reply|share|follow|top fan|author|pinned|edited|see translation|thich|tra loi|phan hoi|chia se|theo doi|tac gia|da ghim|xem ban dich|fan cung|(?:just now|vua xong)|\d+\s*(?:s|m|h|d|w|min|mins|phut|gio|giay|ngay|tuan)(?:\s*(?:ago|truoc))?|\d+)$/
const CLOCK = /^\s*[[(]?\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?[\])]?\s*[-–]?\s*/i
/** Comments as they were copied: "Kim: A3 x2", the name and the words apart by a tab, or the name on one line and the words on the next. `left`: nobody could say whose they are. */
export function linesIn(text: string): { comes: Come[]; left: string[] } {
  const comes: Come[] = [], left: string[] = [], had = new Map<string, number>(), lines = text.replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, '').split(/\r?\n/).map((one) => one.replace(CLOCK, '').trim()).filter((one) => one && !FURNITURE.test(bare(one).toLowerCase().replace(/\s*·\s*.*$/, '')))
  const add = (who: string, words: string) => {
    const name = who.trim().replace(/^@/, '').slice(0, 80), one = words.trim().slice(0, 500), key = `${name.toLowerCase()}\n${one.toLowerCase()}`, n = (had.get(key) ?? 0) + 1
    if (!name || !one) return void left.push(`${who}${words}`)
    had.set(key, n); comes.push({ who: name, words: one, id: nameOf(key, n) })
  }
  const split = (one: string): [string, string] | undefined => { const tab = one.indexOf('\t'); if (tab > 0) return [one.slice(0, tab), one.slice(tab + 1).replace(/\t/g, ' ')]; const found = /^([^:]{1,60}?)\s*:\s+(\S.*)$|^([^:\d][^:]{0,59}?):(\S.*)$/.exec(one); return found && !/^https?$/i.test(found[1] ?? found[3]!) && !codeOf(found[1] ?? found[3]!) ? [found[1] ?? found[3]!, found[2] ?? found[4]!] : undefined }
  const said = lines.map(split)
  if (lines.length > 1 && !said.some(Boolean)) { for (let i = 0; i + 1 < lines.length; i += 2) add(lines[i]!, lines[i + 1]!); if (lines.length % 2) left.push(lines.at(-1)!); return { comes, left } }
  said.forEach((one, i) => { if (one) add(...one); else left.push(lines[i]!) })
  return { comes, left }
}
/** The same words of the same person are the same comment, however often the page is copied; the second time they stand on it they are another. */
function nameOf(key: string, n: number): string { let a = 0x811c9dc5, z = 0x1000193; for (const one of `${n}\n${key}`) { a = Math.imul(a ^ one.codePointAt(0)!, 0x01000193) >>> 0; z = Math.imul(z ^ one.codePointAt(0)!, 0x5bd1e995) >>> 0 } return `p${a.toString(36)}${z.toString(36)}` }
