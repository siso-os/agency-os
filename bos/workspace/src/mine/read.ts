// origin: siso build. One line read as a person means it: "Call Mai tomorrow 9am !high #customers", "Gọi Mai mai 9h". What was
// understood is marked where it stands, the rest is the name. English and Vietnamese both, whichever the page is in. No page here.
import type { Repeat } from '@siso-blocks/bos'
import { nextRepeats, weekdayOf } from '@siso-blocks/bos'
import { fold } from '../base/words.ts'
import { dayAfter, keyOf } from '../calendar/times.ts'

/** Something a word after #, ! or @ can mean. */
export interface Known { words: string; is: 'who' | 'choice' | 'link' | 'table'; field?: string; value: string; many?: boolean }
export interface Mark { from: number; until: number; is: 'day' | 'time' | 'again' | Known['is'] }
export interface Read { /** A spoken assignment needs a choice. */ which?: string[]; title: string; day?: string; /** Minutes of the day. */ time?: number; until?: number; again?: Repeat; /** So long after it was done, not by the calendar. */ after?: true; /** It cannot be begun before that day. */ notBefore?: string; who: string[]; table?: string; values: Record<string, string | string[]>; marks: Mark[]; /** Written after a sign and nobody or nothing is called that: it stays in the title, and whoever typed it is told. */ missed?: string[] }
interface Now { day: string; minute: number; /** The house speaks Vietnamese. */ vi?: boolean }

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], NTH = ['hai', 'ba', 'tu', 'nam', 'sau', 'bay']
const WEEKDAY = '(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|wed|thurs?|thu|fri|sat|sun)', MONTH = '(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)', THU = '(thu (?:hai|ba|tu|nam|sau|bay|[2-7])|t[2-7]|chu nhat|cn)'
const start = '(?<![\\p{L}\\p{N}_@.#!/-])', stop = '(?![\\p{L}\\p{N}_@]|[./:-]\\p{N})'
const re = (body: string) => new RegExp(`${start}(?:${body})${stop}`, 'dgu')
/** Letters only Vietnamese has: a line with one of them is Vietnamese, whatever the house speaks. */
const VIET = /[ăđĩũơư\u1ea0-\u1ef9]/i
/** What a number after "thu" (to collect) counts: money, or things. */
const COUNTED = /^(?:,\d| ?%| (?:triệu|trieu|tr|nghìn|nghin|ngàn|ngan|trăm|tram|chục|tỷ|tỉ|ty|k|đồng|đ|vnd|khoản|khoan|đơn|hoá đơn|hóa đơn|cái|chiếc|bộ|phần|lần|tháng(?! (?:sau|tới|này|\d)))(?![\p{L}\p{N}]))/u
/** "Thứ hai", "thu 2" and "T2" are days. "Thử 2 bản", "chị Thu Hải", "thu 2 triệu", "lần thứ 2" and "đèn chữ nhật" are not, though without their marks they look the same. */
function isWeekday(before: string, said: string, after: string) {
  if (said.startsWith('ch')) return said === 'chủ nhật' || said === 'chu nhat'
  const [first, nth] = said.split(' ')
  if (!nth) return true
  if (/(?:^|\s)(?:lần|đợt) $/.test(before)) return false
  if (!/^(?:[2-7]|hai|ba|tư|năm|sáu|bảy|bẩy|tu|nam|sau|bay)$/.test(nth)) return false
  return first === 'thứ' || (first === 'thu' && /^[\da-z]+$/.test(nth) && !COUNTED.test(after))
}
/** Small letters without marks, one for one, so a place in it is the same place in the line. */
const flat = (text: string) => Array.from({ length: text.length }, (_, n) => fold(text[n]!)[0] ?? text[n]!).join('')
const weekday = (said: string) => { const own = DAYS.indexOf(said.slice(0, 3)); if (own >= 0 && !said.startsWith('thu ')) return own + 1; if (said === 'cn' || said === 'chu nhat') return 7; const nth = said.replace(/^(thu |t)/, ''); return /^\d$/.test(nth) ? Number(nth) - 1 : NTH.indexOf(nth) + 1 }
const real = (year: number, month: number, date: number) => { const key = `${year}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`; return month >= 1 && month <= 12 && date >= 1 && keyOf(Date.UTC(year, month - 1, date)) === key ? key : undefined }
/** The day of a year nobody said: the next one there is. */
const nearest = (today: string, month: number, date: number) => { const year = Number(today.slice(0, 4)); for (let n = 0; n < 5; n++) { const day = real(year + n, month, date); if (day && day >= today) return day } return undefined }
const coming = (today: string, day: number, next: boolean) => { const off = (day - weekdayOf(today) + 7) % 7 || 7; return dayAfter(today, next && weekdayOf(today) + off <= 7 ? off + 7 : off) }
const minutes = (hour: number, minute: number, half = '') => { let h = hour; if (/^(pm|chieu|toi|dem)$/.test(half) && h < 12) h += 12; if (half === 'trua' && h < 4) h += 12; if (/^(am|sang)$/.test(half) && h === 12) h = 0; return h < 24 && minute < 60 ? h * 60 + minute : h === 24 && !minute ? 0 : undefined }

/** `mdy`: 3/4 is the fourth of March. */
export function readLine(line: string, now: Now, known: Known[] = [], mdy = false, mode: readonly Mark[] | boolean = []): Read {
  const review = mode === true
  const literal = typeof mode === 'boolean' ? [] : mode
  const text = line.normalize('NFC'), low = flat(text), out: Read = { title: '', who: [], values: {}, marks: [] }, own = (from: number, until: number) => text.slice(from, until).toLowerCase(), vi = !!now.vi || VIET.test(text)
  /** English is written without marks: "món" is no Monday, and "2 máy" not the second of May. */
  const plain = (from: number, until: number) => own(from, until) === low.slice(from, until)
  const free = (from: number, until: number) => !literal.some(one => from < one.until && until > one.from) && !out.marks.some((one) => from < one.until && until > one.from)
  /** The first place this stands and means something. `read` gives false when it does not. */
  const take = (is: Mark['is'], body: string, read: (found: RegExpExecArray, from: number, until: number) => boolean | number) => {
    // A number is where the mark begins, when not all that was looked at is part of it.
    for (const found of low.matchAll(re(body))) { const from = found.index, until = from + found[0].length; if (!free(from, until)) continue; const said = read(found, from, until); if (said !== false) { out.marks.push({ from: said === true ? from : said, until, is }); return true } }
    return false
  }
  const signs = review ? /(?<![\p{L}\p{N}_])(?:@|assign(?:ed)? to\s+|giao cho\s+)([\p{L}\p{N}_-]+)/giu : /(?<![\p{L}\p{N}_])[#!@]([\p{L}\p{N}_-]+)/gu
  for (const found of text.matchAll(signs)) {
    const said = fold(found[1]!).replace(/[_-]/g, ''), sign = review ? '@' : found[0][0], worth = (one: Known) => { const name = fold(one.words), whole = name.replace(/[\s_-]/g, ''); return whole === said ? 0 : whole.startsWith(said) ? 1 : name.split(/\s+/).some((part) => part.startsWith(said)) ? 2 : 9 }
    const order: Known['is'][] = sign === '@' ? ['who'] : sign === '!' ? ['choice', 'link', 'table'] : ['choice', 'link', 'table', 'who'], some = known.filter((one) => order.includes(one.is))
    if (review) {
      // A whole spoken name outranks its first word. Never choose between two matching colleagues.
      const at = found.index + found[0].length - found[1]!.length
      const whole = some.filter(one => {
        const name = fold(one.words)
        return name.includes(' ') && low.startsWith(name, at) && !/[\p{L}\p{N}_-]/u.test(low[at + name.length] ?? '')
      })
      const length = whole.reduce((n, one) => Math.max(n, one.words.length), 0)
      const people = length ? whole.filter(one => one.words.length === length) : some.filter(one => worth(one) === 0 || fold(one.words).split(/\s+/).includes(said))
      if (!people.length) continue
      if (people.length > 1) out.which = people.map(one => one.value)
      else if (!out.who.includes(people[0]!.value)) out.who.push(people[0]!.value)
      out.marks.push({ from: found.index, until: at + (length || found[1]!.length), is: 'who' })
      continue
    }
    const best = /^\d$/.test(said) ? some.filter((one) => one.is === 'choice' && !one.many)[Number(said) - 1] : some.map((one) => ({ one, worth: worth(one) })).filter((one) => one.worth < 9).sort((a, z) => a.worth - z.worth || order.indexOf(a.one.is) - order.indexOf(z.one.is))[0]?.one
    if (!best) { if (known.length && !/^\d+$/.test(said)) (out.missed ??= []).push(found[0]); continue }
    if (best.is === 'who') out.who.push(best.value); else if (best.is === 'table') out.table ??= best.value; else if (best.many) out.values[best.field!] = [...((out.values[best.field!] as string[] | undefined) ?? []), best.value]; else out.values[best.field!] = best.value
    out.marks.push({ from: found.index, until: found.index + found[0].length, is: best.is })
  }
  const { day: today } = now, week = (days: number[], step = 1): Repeat => ({ every: 'week', days, ...(step > 1 ? { step } : {}) }), again = (repeat: Repeat) => { out.again = repeat; return true }, steps = (said: string | undefined) => { const n = Number(said ?? 1); return n >= 1 && n <= 366 ? n : 0 }
  const unit = (one: string, n: number): Repeat => (/^(day|ngay)/.test(one) ? { every: 'day', ...(n > 1 ? { step: n } : {}) } : /^(week|tuan)/.test(one) ? { every: 'week', ...(n > 1 ? { step: n } : {}) } : { every: 'month', ...(/^(year|nam)/.test(one) ? { step: n * 12 } : n > 1 ? { step: n } : {}) })
  take('again', '(?:again )?(\\d+|an?|one) (day|week|month|year)s? after (?:it.?s |it is )?(?:done|finished)|(?:lam |lap )?(?:lai )?(?:sau khi xong )(\\d+) (ngay|tuan|thang|nam)|(?:lai )?(\\d+) (ngay|tuan|thang|nam) sau khi xong', (found) => { const n = steps(/^(a|an|one)$/.test(found[1] ?? '') ? '1' : found[1] ?? found[3] ?? found[5]); if (!n) return false; out.after = true; return again(unit((found[2] ?? found[4] ?? found[6])!, n)) })
    || take('again', 'every (?:weekday|work(?:ing )?day)s?|(?:moi|hang) ngay (?:thuong|lam viec)', () => again(week([1, 2, 3, 4, 5])))
    || take('again', `every (other |\\d+ )?${WEEKDAY}s?((?:(?:,| and|, and) ${WEEKDAY}s?)*)`, (found) => { const n = found[1] === 'other ' ? 2 : steps(found[1]), more = found[3] ? [...found[3].matchAll(new RegExp(WEEKDAY, 'g'))].map((one) => weekday(one[0])) : []; return n ? again(week([...new Set([weekday(found[2]!), ...more])].sort((a, z) => a - z), n)) : false })
    || take('again', `(?:moi|hang) ${THU}(?: hang tuan)?|${THU} hang tuan`, (found, from) => {
      const said = (found[1] ?? found[2])!, at = from + found[0].indexOf(said), end = at + said.length, lead = own(from, at).trim(), each = !lead || /^(?:mỗi|moi|hằng)$/.test(lead)
      // "Giao hàng thứ hai" brings goods on Monday, once. "Giao hàng thứ hai hàng tuần" does so every week, and the goods stay in its name.
      if (!isWeekday(own(0, at), own(at, end), own(end, text.length)) || (!each && !found[0].endsWith('hang tuan'))) return false
      again(week([weekday(said)])); return each ? true : at
    })
    || take('again', 'every (?:month on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)|(?:ngay|mung) (\\d{1,2}) hang thang', (found) => { const date = Number(found[1] ?? found[2]); return date >= 1 && date <= 31 ? again({ every: 'month', date }) : false })
    || take('again', 'every (other |\\d+ )?(day|week|month|year)s?', (found) => { const n = found[1] === 'other ' ? 2 : steps(found[1]); return n ? again(unit(found[2]!, n)) : false })
    || take('again', '(?:moi|hang) (\\d+ )?(ngay|tuan|thang|nam)(?! (?:\\d|mai|kia|mot|nay))', (found, from, until) => { const n = steps(found[1]); return n && !/^m[oớ]i|^hàng (ngày|tuần|tháng|năm) hoá/.test(own(from, until)) ? again(unit(found[2]!, n)) : false })
    || take('again', 'daily|weekly|monthly|yearly', (found, from, until) => (!text.slice(until).trim() || !text.slice(0, from).trim() ? again(unit({ daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[found[0]]!, 1)) : false))

  // "Not before Monday" is a day of its own: what follows is read as any day is, and only its first words belong to it.
  const held = /(?<![\p{L}\p{N}])(?:not before|khong (?:lam )?truoc) /u.exec(low)
  if (held) { const at = held.index + held[0].length, said = readLine(text.slice(at), now, [], mdy), mark = said.marks.find((one) => one.is === 'day' && one.from === 0); if (mark && said.day && free(held.index, at + mark.until)) { out.notBefore = said.day; out.marks.push({ from: held.index, until: at + mark.until, is: 'day' }) } }
  const day = (key: string | undefined) => { if (!key) return false; out.day = key; return true }
  // "9h sáng mai" says both: the part of the day belongs to the hour, the day to the day.
  let half = ''
  const PART = '(sang|trua|chieu|toi|dem)', told = take('day', `${PART} (nay|mai)`, (found, from, until) => { if (!/(nay|mai)$/.test(own(from, until)) || /Mai$/.test(text.slice(from, until))) return false; day(found[2] === 'mai' ? dayAfter(today) : today); if (/\d( ?(h|g|gio))?( ?\d\d| ruoi)? $/.test(low.slice(0, from))) return until - found[2]!.length; half = found[1]!; return true })
  told || take('day', 'today|tonight|hom nay|toi nay', (found) => { if (found[0] === 'tonight') half = 'toi'; return day(today) })
    || take('day', 'tomorrow|tmrw?|ngay mai', () => day(dayAfter(today)))
    || take('day', 'ngay kia|ngay mot|mot', (found, from, until) => (found[0] !== 'mot' || own(from, until) === 'mốt' ? day(dayAfter(today, 2)) : false))
    || take('day', '(\\d{4})-(\\d{1,2})-(\\d{1,2})', (found) => day(real(Number(found[1]), Number(found[2]), Number(found[3]))))
    || take('day', '(?:on |ngay )?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?', (found) => { const [a, z] = [Number(found[1]), Number(found[2])], first = mdy && a <= 12, [month, date] = first || z > 12 ? [a, z] : [z, a]; return day(found[3] ? real(Number(found[3].padStart(4, '20')), month, date) : nearest(today, month, date)) })
    || take('day', '(?:ngay )?(\\d{1,2}) thang (\\d{1,2})(?: nam (\\d{4}))?', (found) => day(found[3] ? real(Number(found[3]), Number(found[2]), Number(found[1])) : nearest(today, Number(found[2]), Number(found[1]))))
    || take('day', `(?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MONTH}(?: (\\d{4}))?`, (found, from, until) => { if (!plain(from, until)) return false; const month = MONTHS.indexOf(found[2]!.slice(0, 3)) + 1; return day(found[3] ? real(Number(found[3]), month, Number(found[1])) : nearest(today, month, Number(found[1]))) })
    || take('day', `(?:on )?${MONTH} (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?`, (found, from, until) => { if (!plain(from, until)) return false; const month = MONTHS.indexOf(found[1]!.slice(0, 3)) + 1; return day(found[3] ? real(Number(found[3]), month, Number(found[2])) : nearest(today, month, Number(found[2]))) })
    || take('day', 'in (\\d{1,3}|a) (day|week|month)s?|(\\d{1,3}) (ngay|tuan|thang) nua', (found) => { const n = found[1] === 'a' ? 1 : Number(found[1] ?? found[3]), one = (found[2] ?? found[4])!; return n > 0 && day(/^(day|ngay)/.test(one) ? dayAfter(today, n) : /^(week|tuan)/.test(one) ? dayAfter(today, n * 7) : nextRepeats({ every: 'month', step: n }, today, dayAfter(today), 1)[0]) })
    || take('day', `(?:on )?(next |this )?${WEEKDAY}`, (found, from, until) => { const short = found[2]!.length < 4 && !found[1] && !found[0].startsWith('on '), last = !text.slice(until).trim() || /^[\s,]*(at )?\d/.test(text.slice(until)); return (!short || last || !['sat', 'sun', 'wed'].includes(found[2]!) || /^[A-Z]/.test(text.slice(from))) && plain(from, until)
      // "Thu" by itself is to collect, or somebody's name, where Vietnamese is spoken.
      && !(found[2] === 'thu' && ((vi && short) || new RegExp(`^${THU}${stop}`, 'u').test(low.slice(from)))) && day(coming(today, weekday(found[2]!), found[1] === 'next ')) })
    || take('day', `${THU}(?: (tuan sau|tuan toi|toi|sau|nay|tuan nay))?`, (found, from) => { const end = from + found[1]!.length; return isWeekday(own(0, from), own(from, end), own(end, text.length)) && day(coming(today, weekday(found[1]!), /^tuan (sau|toi)$/.test(found[2] ?? ''))) })
    || take('day', 'next week|tuan sau|tuan toi', () => day(dayAfter(today, 8 - weekdayOf(today))))
    || take('day', 'next month|thang sau|thang toi', () => { const [year = 0, month = 0] = today.split('-').map(Number); return day(keyOf(Date.UTC(year, month, 1))) })
    // A name has a capital, the day has none.
    || take('day', 'mai', (_, from, until) => text.slice(from, until) === 'mai' && day(dayAfter(today)))

  const HALF = '(am|pm|sang|trua|chieu|toi|dem)', at = (hour: string | undefined, minute: string | undefined, part: string | undefined) => minutes(Number(hour), minute === 'ruoi' ? 30 : Number(minute || 0), part || (Number(hour) < 12 ? half : ''))
  const time = (from: number | undefined, until?: number) => { if (from === undefined) return false; out.time = from; if (until !== undefined) out.until = until <= from ? until + 1440 : until; return true }
  const CLOCK = `(\\d{1,2})(?:(?::|h|g| gio ?)(\\d{2})?)? ?${HALF}?`
  take('time', `(?:from |tu |luc )?${CLOCK} ?(?:-|–|to|den) ?${CLOCK}`, (found) => { const [, a, am, ah, z, zm, zh] = found; if (!/[:hg]|am|pm|sang|chieu|toi/.test(found[0].replace(/\b(to|toi|den|from|tu|luc)\b/g, ''))) return false; const end = at(z, zm, Number(a) > 12 ? '' : zh); let begin = at(a, am, ah || (zh && Number(a) <= Number(z) ? zh : '')); if (begin === undefined && zh) begin = at(a, am, ''); return end !== undefined && time(begin, end) })
    || take('time', `(?:at |luc )?(\\d{1,2}):(\\d{2}) ?${HALF}?`, (found) => time(at(found[1], found[2], found[3])))
    || take('time', '(?:at |luc )?(\\d{1,2}) ?(am|pm)', (found) => time(Number(found[1]) <= 12 ? at(found[1], '', found[2]) : undefined))
    || take('time', `(?:at |luc )?(\\d{1,2})(?:h|g| gio)(?: ?(\\d{2}|ruoi))?(?: ${HALF})?`, (found, from) => !/\bfor $/.test(low.slice(0, from)) && time(at(found[1], found[2], found[3])))
    || take('time', '(?:at |luc )(\\d{1,2})', (found) => { const hour = Number(found[1]); return time(minutes(hour, 0, half || (hour && hour < 7 ? 'pm' : ''))) })
    || take('time', 'at (one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: (am|pm))?', (found) => {
      const hour = 'one two three four five six seven eight nine ten eleven twelve'.split(' ').indexOf(found[1]!) + 1
      return time(minutes(hour, 0, found[2] || half || (hour < 7 ? 'pm' : '')))
    })
    || take('time', '(?:at )?(?:noon|midday)|giua trua', () => time(720))
  if (out.time !== undefined && out.until === undefined) take('time', '(?:for|trong) (\\d{1,3})(?:[.,](5))? ?(h|hours?|hrs?|tieng|gio|min|mins|minutes|phut)', (found) => { const n = Number(found[1]) + (found[2] ? .5 : 0), long = /^(m|p)/.test(found[3]!) ? n : n * 60; return time(out.time, out.time! + long) })

  if (out.again && out.after) out.day ??= out.notBefore ?? today
  else if (out.again) {
    // "Every Friday, 6 am", written on a Friday at nine: next week is the first.
    const from = out.day ?? (out.time !== undefined && out.time <= now.minute ? dayAfter(today) : today)
    out.day = nextRepeats(out.again, from, from, 1)[0] ?? from
  } else if (!review && out.time !== undefined && !out.day) out.day = out.time > now.minute ? today : dayAfter(today)
  out.marks.sort((a, z) => a.from - z.from)
  let title = '', last = 0
  for (const one of out.marks) { title += `${text.slice(last, one.from)} `; last = one.until }
  out.title = `${title}${text.slice(last)}`.replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').replace(/^[\s,.;:-]+|[\s,;:-]+$/g, '').replace(/\s+(on|at|by|vào|lúc|from|due)$/i, '').trim()
  return out
}
/** The rule in some words alone: "every Tuesday", "mỗi thứ ba". */
export const readRepeat = (words: string, day: string): Repeat | undefined => readLine(words, { day, minute: 0 }).again

/** A correction belongs to one occurrence. Keep it through typing before or after, forget it if the word itself changes. */
export function keepWords(before: string, after: string, words: readonly Mark[]): Mark[] {
  if (!words.length) return []
  let left = 0, right = 0
  const end = Math.min(before.length, after.length)
  while (left < end && before[left] === after[left]) left++
  while (right < end - left && before[before.length - right - 1] === after[after.length - right - 1]) right++
  const shift = after.length - before.length
  return words.flatMap(mark => {
    if (mark.until <= left) return [mark]
    if (mark.from < before.length - right) return []
    return [{ ...mark, from: mark.from + shift, until: mark.until + shift }]
  })
}
