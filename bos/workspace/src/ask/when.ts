// origin: siso build. The time a question is about: "last month", "in November", "this year", "on Friday". What is said for now is not an answer about then, so
// an answer either takes this time or is not given. The periods are the ones the page Profit counts by (`profit/period.ts`).
import type { House } from '../base/model.ts'
import { dayOn, periodAt, periodOf, soFar, step, type Period, type Days as Span } from './from.ts'

export type When =
  | { is: 'day'; day: string }
  /** The seven days up to today, those before them, or those to come. */
  | ({ is: 'week'; back: -1 | 0 | 1 } & Span)
  | { is: 'period'; one: Period }

const MONTHS = ['january|jan', 'february|feb', 'march', 'april|apr', 'may', 'june|jun', 'july|jul', 'august|aug', 'september|sept|sep', 'october|oct', 'november|nov', 'december|dec']
const DAYS = ['sunday|chu nhat', 'monday|thu hai|thu 2', 'tuesday|thu ba|thu 3', 'wednesday|thu tu|thu 4', 'thursday|thu nam|thu 5', 'friday|thu sau|thu 6', 'saturday|thu bay|thu 7']
/** What it is measured against comes after these words, and is not what was asked for. */
const AGAINST = /\b(than|vs|versus|against|compared (to|with)|so voi)\b.*$/
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay()

const MONTH = MONTHS.join('|'), NTH = '(3[01]|[12]\\d|0?[1-9])(?:st|nd|rd|th)?', YEAR = '(?:,? (?:nam )?(20\\d\\d))?'
/** "5/1", "5 January", "January 5th", "ngày 5 tháng 1", "the 5th": the day somebody wrote. The day stands first, as every date here is written, unless it can only be
 *  the other way ("12/25"). Without a year it is the last one there was, or with `ahead` the nearest. */
function dateIn(said: string, today: string, ahead: boolean): string | undefined {
  const at = (y: number, m: number, d: number) => { const day = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return m >= 1 && m <= 12 && new Date(`${day}T12:00:00Z`).toISOString().slice(0, 10) === day ? day : undefined }
  const valid = (y: number, m: number, d: number) => { try { return at(y, m, d) } catch { return undefined } }, away = (day: string) => Math.abs(Date.parse(day) - Date.parse(today))
  const pick = (all: (string | undefined)[]) => { const days = all.filter((one): one is string => !!one), gone = days.filter((one) => one <= today).sort().at(-1); return ahead ? days.sort((a, z) => away(a) - away(z))[0] : gone }
  const here = Number(today.slice(0, 4)), month = Number(today.slice(5, 7)), dated = (d: number, m: number, y?: string) => { const of = y ? Number(y.length === 2 ? `20${y}` : y) : undefined; return of ? valid(of, m, d) : pick([-1, 0, 1].map((n) => valid(here + n, m, d))) }
  const monthAt = (name: string) => MONTHS.findIndex((one) => one.split('|').includes(name)) + 1
  const slashed = /(?<![\w/-])(\d{1,2})[/-](\d{1,2})(?:[/-](20\d\d|\d\d))?(?![\w/-])/.exec(said); if (slashed && slashed[0] !== '24/7') return dated(+slashed[1]!, +slashed[2]!, slashed[3]) ?? dated(+slashed[2]!, +slashed[1]!, slashed[3])
  const first = new RegExp(`\\b${NTH} (?:of )?(${MONTH})\\b${YEAR}`).exec(said); if (first) return dated(+first[1]!, monthAt(first[2]!), first[3])
  const last = new RegExp(`\\b(${MONTH}) (?:the )?${NTH}\\b${YEAR}`).exec(said); if (last) return dated(+last[2]!, monthAt(last[1]!), last[3])
  const vi = new RegExp(`\\b(?:ngay|mung|mong) ${NTH} thang (1[0-2]|0?[1-9])\\b${YEAR}`).exec(said); if (vi) return dated(+vi[1]!, +vi[2]!, vi[3])
  const alone = /\b(?:ngay|mung|mong) (3[01]|[12]\d|0?[1-9])\b(?! (?:thang|ngay))|\b(?:the|on) (3[01]|[12]\d|[1-9])(?:st|nd|rd|th)\b/.exec(said); if (alone) { const d = Number(alone[1] ?? alone[2]); return pick([-2, -1, 0, 1, 2].map((n) => { const m = month + n; return valid(here + Math.floor((m - 1) / 12), ((m - 1 + 24) % 12) + 1, d) })) }
  return undefined
}
/** `plain` is without marks or capitals. `ahead`: a weekday with nothing said is the next one (a shift), not the last one (a sale). Nothing when no time is named. */
export function whenIn(plain: string, today: string, { ahead = false }: { ahead?: boolean } = {}): When | undefined {
  const said = ` ${plain.replace(AGAINST, ' ').trim()} `, has = (one: string) => new RegExp(`\\b(${one})\\b`).test(said), day = (n: number): When => ({ is: 'day', day: dayOn(today, n) })
  const period = (one: Period): When => ({ is: 'period', one }), week = (back: -1 | 0 | 1): When => ({ is: 'week', back, from: dayOn(today, -6 - back * 7), until: dayOn(today, -back * 7) })
  // "Mai ai làm?", "sáng mai", "Petra mai có làm không?": tomorrow, though Mai is a name as well. First in the sentence before "có", or after "chị", it is her; "khuyến mãi" is an offer.
  if (/^ mai (?!co )|\b(?!(?:khuyen|thuong|hoa|chi|co|em|anh|ban|cua|cho|voi) )\w+ mai (co|ai|di|lam|thi|nghi|giao)\b|\b(sang|trua|chieu|toi) mai\b/.test(said) && !has('hom nay|hom qua|today|yesterday') && /\b(ai|co|lam|nghi|giao|ca|gi|nao|may|bao|di)\b/.test(said)) return day(1)
  if (has('day before yesterday|hom kia')) return day(-2)
  if (has('yesterday|hom qua')) return day(-1)
  if (has('day after tomorrow|ngay kia|ngay mot')) return day(2)
  if (has('tomorrow|ngay mai|mai di')) return day(1)
  if (has('today|tonight|this (morning|afternoon|evening)|hom nay|sang nay|chieu nay|toi nay')) return day(0)
  const date = /\b(20\d\d)-(\d\d)-(\d\d)\b/.exec(said); if (date) return { is: 'day', day: date[0] }
  const dated = dateIn(said, today, ahead); if (dated) return { is: 'day', day: dated }
  const year = /\b(20\d\d)\b/.exec(said)?.[1]
  // "Tháng 11", "thang 11/2026", "November 2026": without a year, the last one there was.
  const numbered = /\bthang (1[0-2]|[1-9])\b/.exec(said)?.[1], nth = numbered ? Number(numbered) : MONTHS.findIndex((one, n) => (n === 4 ? /\b(in|for|of|since|during|last|this) may\b|\bmay (sales|profit|takings|20\d\d)\b/.test(said) : has(one))) + 1
  if (nth) { const at = (of: number) => periodOf(`${of}-${String(nth).padStart(2, '0')}`)!, here = Number(today.slice(0, 4)), one = at(Number(year ?? here)); return period(!year && one.from > today ? at(here - 1) : one) }
  const quarter = /\b(?:q|quy )([1-4])\b/.exec(said)?.[1]; if (quarter) { const at = (of: number) => periodOf(`${of}-Q${quarter}`)!, here = Number(today.slice(0, 4)), one = at(Number(year ?? here)); return period(!year && one.from > today ? at(here - 1) : one) }
  for (const [is, en, vi] of [['month', 'month', 'thang'], ['quarter', 'quarter', 'quy'], ['year', 'year', 'nam']] as const) {
    if (has(`(last|previous|past) ${en}|${vi} (truoc|ngoai|vua roi)`)) return period(step(periodAt(is, today), -1))
    if (has(`(next|coming) ${en}|${vi} (sau|toi)`)) return period(step(periodAt(is, today), 1))
    if (has(`(this|the|so far this) ${en}|${vi} nay|${en}`)) return period(periodAt(is, today))
  }
  if (year) return period(periodOf(year)!)
  if (has('(last|previous|past) week|tuan (truoc|vua roi)')) return week(1)
  if (has('(next|coming) week|tuan (sau|toi)')) return week(-1)
  if (has('week|tuan')) return week(0)
  for (let n = 0; n < 7; n++) if (has(DAYS[n]!)) {
    const next = (n - weekday(today) + 7) % 7, last = has('last|truoc|vua roi') || (!ahead && !has('next|this coming|toi|sau'))
    return day(last ? (next === 0 ? (ahead || has('last|truoc') ? -7 : 0) : next - 7) : next)
  }
  return undefined
}
/** Its days, as far as they have come. */
export const daysOf = (when: When, today: string): Span => (when.is === 'day' ? { from: when.day, until: when.day } : when.is === 'week' ? { from: when.from, until: when.until } : soFar(when.one, today))
/** Is it over, or not begun? Then what stands now says nothing about it. */
export const elsewhen = (when: When | undefined, today: string): boolean => { if (!when) return false; const { from, until } = when.is === 'period' ? when.one : daysOf(when, today); return until < today || from > today }

export interface Said { /** "last month", "in November 2026", "on Friday 2 January": as it stands in a sentence. */ then: string; /** What it is measured against. */ before: string; /** It still runs. */ going: boolean }
/** `dayName` gives a day its name, so this file knows nothing of how dates are written. */
export function saysWhen(when: When, today: string, lang: House['lang'], dayName: (day: string) => string): Said {
  const vi = lang === 'vi'
  if (when.is === 'day') { const n = [-1, 0, 1].find((each) => dayOn(today, each) === when.day), near = n === undefined ? undefined : (vi ? ['hôm qua', 'hôm nay', 'ngày mai'] : ['yesterday', 'today', 'tomorrow'])[n + 1]; return { then: near ?? (vi ? dayName(when.day) : `on ${dayName(when.day)}`), before: vi ? `${dayName(dayOn(when.day, -7))}` : dayName(dayOn(when.day, -7)), going: when.day === today } }
  if (when.is === 'week' && when.back < 0) return { then: vi ? 'trong bảy ngày tới' : 'in the next seven days', before: '', going: false }
  if (when.is === 'week') return when.back ? { then: vi ? 'trong bảy ngày trước đó' : 'in the seven days before these', before: vi ? 'bảy ngày trước nữa' : 'the seven before those', going: false } : { then: vi ? 'trong bảy ngày qua' : 'in the last seven days', before: vi ? 'bảy ngày trước đó' : 'the seven days before', going: true }
  const { one } = when, here = periodAt(one.is, today), going = one.id === here.id, viOf = { month: 'tháng', quarter: 'quý', year: 'năm' }[one.is], year = one.from.slice(0, 4)
  const before = going ? (vi ? `cùng kỳ ${viOf} trước` : `last ${one.is} by this day`) : vi ? `${viOf} trước đó` : `the ${one.is} before`
  if (going) return { then: vi ? `${viOf} ${one.is === 'year' ? 'nay' : 'này'} đến nay` : `so far this ${one.is}`, before, going }
  if (step(here, -1).id === one.id) return { then: vi ? (one.is === 'year' ? 'năm ngoái' : `${viOf} trước`) : `last ${one.is}`, before, going }
  const n = Number(one.from.slice(5, 7)), name = one.is === 'year' ? year : one.is === 'quarter' ? `${vi ? 'quý ' : 'Q'}${Math.ceil(n / 3)}${vi ? '/' : ' '}${year}` : vi ? `tháng ${n}/${year}` : `${MONTHS[n - 1]!.split('|')[0]!.replace(/^./, (each) => each.toUpperCase())} ${year}`
  return { then: vi ? (one.is === 'year' ? `năm ${year}` : name) : `in ${name}`, before, going }
}
