// origin: siso build. A day the way a person says it, in English or Vietnamese, with or without accents, whatever language the page is in:
// "next friday", "thu 6 toi", "mai", "in 3 days", "cuoi thang", "12/3", "15 thang 3". No dates library: chrono-node (MIT) was read for the cases it
// covers, and is some 40 times this. Every answer is a calendar day, YYYY-MM-DD, so no time zone can move it.
import { fold } from '../format/format.ts'

const pad = (n: number) => String(n).padStart(2, '0')
const keyOf = (at: Date) => `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`
const dayOf = (key: string) => new Date(`${key}T00:00:00Z`)
export const addDaysTo = (key: string, by: number): string => { const at = dayOf(key); at.setUTCDate(at.getUTCDate() + by); return keyOf(at) }
/** By whole months, the day kept where the month has it, else the month's last day. */
export const addMonthsTo = (key: string, by: number): string => { const at = dayOf(key), day = at.getUTCDate(); at.setUTCDate(1); at.setUTCMonth(at.getUTCMonth() + by); at.setUTCDate(Math.min(day, new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate())); return keyOf(at) }
export const weekdayOf = (key: string): number => dayOf(key).getUTCDay()
/** The first day of the week `key` is in; `first` is 0 for Sunday, 1 for Monday, 6 for Saturday. */
export const weekStartOf = (key: string, first: number): string => addDaysTo(key, -((weekdayOf(key) - first + 7) % 7))
const real = (y: number, m: number, d: number): string | null => { const at = new Date(Date.UTC(y, m - 1, d)); return y >= 1900 && y < 2200 && at.getUTCMonth() === m - 1 && at.getUTCDate() === d ? keyOf(at) : null }
export const daysBetween = (from: string, to: string): number => Math.round((dayOf(to).getTime() - dayOf(from).getTime()) / 864e5)

const DAYS: Record<string, number> = {}
;[['sunday sun', 'chu nhat', 'cn'], ['monday mon', 'thu hai', 'thu 2', 't2'], ['tuesday tue tues', 'thu ba', 'thu 3', 't3'], ['wednesday wed weds', 'thu tu', 'thu 4', 't4'], ['thursday thu thur thurs', 'thu nam', 'thu 5', 't5'], ['friday fri', 'thu sau', 'thu 6', 't6'], ['saturday sat', 'thu bay', 'thu 7', 't7']]
  .forEach(([en, ...vi], n) => { for (const one of en!.split(' ')) DAYS[one] = n; for (const one of vi) DAYS[one] = n })
const MONTHS: Record<string, number> = {}
'january february march april may june july august september october november december'.split(' ').forEach((one, n) => { MONTHS[one] = n + 1; MONTHS[one.slice(0, 3)] = n + 1 }); MONTHS.sept = 9
const COUNT: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, couple: 2, mot: 1, hai: 2, ba: 3, bon: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10 }
const any = (of: Record<string, unknown>) => Object.keys(of).sort((a, b) => b.length - a.length).join('|')
const WEEKDAY = any(DAYS), MONTH = any(MONTHS), NUMBER = `\\d{1,3}|${any(COUNT)}`
const count = (said: string) => COUNT[said] ?? Number(said)
const UNIT = { d: 'days?|d|ngay', w: 'weeks?|wks?|w|tuan', m: 'months?|mos?|thang', y: 'years?|yrs?|y|nam' }
type Unit = keyof typeof UNIT
const by = (from: string, unit: Unit, n: number) => (unit === 'd' ? addDaysTo(from, n) : unit === 'w' ? addDaysTo(from, n * 7) : addMonthsTo(from, unit === 'm' ? n : n * 12))

export interface SayOptions {
  /** The day it is now, YYYY-MM-DD, where the business is. */
  today: string
  /** 0 Sunday, 1 Monday, 6 Saturday. */
  weekStart?: number
  /** A day with no year is the nearest one ('near', at most two months back), the next to come or the last that was. */
  lean?: 'near' | 'next' | 'last'
  /** "3/4" is the fourth of March, as the United States write it; the other reading stands second. */
  monthFirst?: boolean
}

/** Every day the words may mean, the likeliest first; none when they say no day. "next friday" said on a Wednesday is the Friday of next week, and to some the one in two days: both are given. */
export function sayDays(typed: string, { today, weekStart = 1, lean = 'near', monthFirst = false }: SayOptions): string[] {
  let say = fold(typed.normalize('NFC')).replace(/[,\u00a0]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '')
  if (!say) return []
  const out: string[] = [], add = (...days: (string | null)[]) => { for (const one of days) if (one && !out.includes(one)) out.push(one); return out }
  const year = Number(today.slice(0, 4)), month = Number(today.slice(5, 7)), week = weekStartOf(today, weekStart)
  const fits = (key: string) => { const far = daysBetween(today, key); return lean === 'next' ? far >= 0 : lean === 'last' ? far <= 0 : far >= -62 && far <= 303 }
  /** The day and month in the year they are meant in. */
  const inYear = (d: number, m: number) => [year, year + 1, year - 1].map((y) => real(y, m, d)).find((one) => one && fits(one)) ?? real(year, m, d) ?? real(year + 1, m, d)
  const years = (said: string) => (said.length <= 2 ? 2000 + Number(said) : Number(said))

  let got = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(say)
  if (got) return add(real(+got[1]!, +got[2]!, +got[3]!))
  say = say.replace(/^(on|by|due|the|ngay|vao|truoc ngay|hom)\s+(?=\S)/, (all, word) => (word === 'ngay' && /^ngay (mai|kia|mot)$/.test(say) ? all : word === 'hom' ? all : ''))

  // A named day.
  const near: Record<string, number> = { today: 0, tod: 0, now: 0, tonight: 0, 'hom nay': 0, nay: 0, 'toi nay': 0, tomorrow: 1, tmr: 1, tmrw: 1, tom: 1, mai: 1, 'ngay mai': 1, 'day after tomorrow': 2, overmorrow: 2, mot: 2, 'ngay mot': 2, 'ngay kia': 2, yesterday: -1, yday: -1, 'hom qua': -1, qua: -1, 'day before yesterday': -2, 'hom kia': -2 }
  if (Object.hasOwn(near, say)) return add(addDaysTo(today, near[say]!))

  // Numbers: 12/3, 12-3-27, 20.11.2026. The day first, as both languages of the kit write it; the other way where only that is a day.
  got = /^(\d{1,2})\s*[/.\- ]\s*(\d{1,2})(?:\s*[/.\- ]\s*(\d{4}|\d{2}))?$/.exec(say)
  if (got) { const [a, b, y] = [+got[1]!, +got[2]!, got[3]]; if (monthFirst && a <= 12 && b <= 31) { const read = (d: number, m: number) => (m > 12 ? null : y ? real(years(y), m, d) : inYear(d, m)); return add(read(b, a), read(a, b)) } return y ? add(real(years(y), b, a) ?? real(years(y), a, b)) : add(b <= 12 ? inYear(a, b) : inYear(b, a)) }
  // A bare number: that day of this month, or of the next once it is past.
  got = /^(\d{1,2})(?:st|nd|rd|th)?$/.exec(say)
  if (got) { const d = +got[1]!, here = real(year, month, d), next = addMonthsTo(`${today.slice(0, 8)}01`, 1), there = real(+next.slice(0, 4), +next.slice(5, 7), d); return lean === 'last' ? add(here && here <= today ? here : null) : here && here >= today ? add(here) : add(there, here) }
  // A month by name, and the Vietnamese "15 thang 3 nam 2027".
  got = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of )?\\s*(${MONTH})\\.?(?: (\\d{4}|\\d{2}))?$`).exec(say) ?? null
  if (got) return add(got[3] ? real(years(got[3]), MONTHS[got[2]!]!, +got[1]!) : inYear(+got[1]!, MONTHS[got[2]!]!))
  got = new RegExp(`^(${MONTH})\\.? (\\d{1,2})(?:st|nd|rd|th)?(?: (\\d{4}))?$`).exec(say)
  if (got) return add(got[3] ? real(+got[3], MONTHS[got[1]!]!, +got[2]!) : inYear(+got[2]!, MONTHS[got[1]!]!))
  got = /^(\d{1,2}) (?:thang|thg|th) ?(\d{1,2})(?:(?: nam)? (\d{4}|\d{2}))?$/.exec(say)
  if (got) return add(got[3] ? real(years(got[3]), +got[2]!, +got[1]!) : inYear(+got[1]!, +got[2]!))
  got = new RegExp(`^(?:(${MONTH})|(?:thang|thg) (\\d{1,2}))(?: (?:nam )?(\\d{4}))?$`).exec(say)
  if (got && !Object.hasOwn(DAYS, say)) { const m = got[1] ? MONTHS[got[1]]! : +got[2]!; return add(got[3] ? real(+got[3], m, 1) : inYear(1, m)) }
  // A weekday, this week's, the next's or the last's.
  const next = 'next|coming|toi|sau|tuan sau|tuan toi|next week', last = 'last|past|truoc|tuan truoc|vua roi|vua qua|last week', here = 'this|nay|tuan nay|this week'
  got = new RegExp(`^(?:(${next}|${last}|${here}) )?(${WEEKDAY})(?: (${next}|${last}|${here}))?$`).exec(say)
  if (got) {
    const how = got[1] ?? got[3] ?? '', on = DAYS[got[2]!]!, coming = addDaysTo(today, ((on - weekdayOf(today) + 7) % 7) || (how ? 7 : 0)), was = addDaysTo(today, -(((weekdayOf(today) - on + 7) % 7) || 7))
    const inWeek = (at: string) => addDaysTo(at, (on - weekStart + 7) % 7), after = inWeek(addDaysTo(week, 7))
    if (/^(last week|tuan truoc)$/.test(how)) return add(inWeek(addDaysTo(week, -7)), was)
    if (new RegExp(`^(${last})$`).test(how)) return add(was, inWeek(addDaysTo(week, -7)))
    if (/^(next|next week|tuan sau|tuan toi|sau)$/.test(how)) return how === 'next' || how === 'sau' ? add(after, coming) : add(after)
    if (/^(coming|toi)$/.test(how)) return add(coming, after)
    if (how) return add(inWeek(week))
    return lean === 'last' ? add(weekdayOf(today) === on ? today : was) : add(coming)
  }

  // "Thu 6 jan": the weekday only says it again.
  for (const named of WEEKDAY.split('|')) {
    const rest = say.startsWith(`${named} `) ? say.slice(named.length + 1) : ''
    if (!/\d/.test(rest) || /^(tuan|thang)/.test(rest)) continue
    const inner = sayDays(rest, { today, weekStart, lean, monthFirst }).filter((one) => /[/a-z]/.test(rest) || weekdayOf(one) === DAYS[named]) // "thu 6 12" must be a Friday the 12th
    if (inner.length) return inner
  }

  // So many days, weeks, months, years on or back.
  for (const unit of Object.keys(UNIT) as Unit[]) {
    const some = `(${NUMBER})(?: of)? ?(?:${UNIT[unit]})`
    if ((got = new RegExp(`^(?:in |sau |after |\\+ ?)?${some}(?: nua| later| from now| from today| time)?$`).exec(say))) return add(by(today, unit, lean === 'last' ? -count(got[1]!) : count(got[1]!)))
    if ((got = new RegExp(`^${some} (?:ago|before|truoc|back)$`).exec(say) ?? new RegExp(`^- ?${some}$`).exec(say))) return add(by(today, unit, -count(got[1]!)))
  }
  if (say === 'fortnight' || say === 'in a fortnight') return add(addDaysTo(today, 14))

  // The start, the end and the next of a week, a month, a quarter, a year.
  const start = (unit: Unit | 'q', n: number) => (unit === 'w' ? addDaysTo(week, 7 * n) : unit === 'm' ? addMonthsTo(`${today.slice(0, 8)}01`, n) : unit === 'q' ? addMonthsTo(`${year}-${pad(Math.floor((month - 1) / 3) * 3 + 1)}-01`, 3 * n) : `${year + n}-01-01`)
  if (/^(this )?weekend$|^cuoi tuan( nay)?$/.test(say)) return add(addDaysTo(today, (6 - weekdayOf(today) + 7) % 7))
  if (/^next weekend$|^cuoi tuan (sau|toi)$/.test(say)) return add(addDaysTo(today, ((6 - weekdayOf(today) + 7) % 7) + 7))
  if ((got = /^eo(w|m|q|y)$/.exec(say))) return add(got[1] === 'w' ? addDaysTo(week, (5 - weekStart + 7) % 7) : addDaysTo(start(got[1] as 'm' | 'q' | 'y', 1), -1))
  got = /^(?:(end|start|beginning|first day|last day|cuoi|dau) (?:of )?(?:the )?)?(?:(next|this|last) )?(week|month|quarter|year|tuan|thang|quy|nam)(?: (sau|toi|nay|truoc))?$/.exec(say) ?? (say === 'sang nam' ? ['', '', 'next', 'year', ''] as unknown as RegExpExecArray : null)
  if (got) {
    const unit = ({ week: 'w', tuan: 'w', month: 'm', thang: 'm', quarter: 'q', quy: 'q', year: 'y', nam: 'y' } as const)[got[3]!]!, edge = got[1], rel = got[2] || got[4]
    if (!edge && !rel) return []
    const n = rel === 'next' || rel === 'sau' || rel === 'toi' ? 1 : rel === 'last' || rel === 'truoc' ? -1 : 0
    return add(edge === 'end' || edge === 'last day' || edge === 'cuoi' ? addDaysTo(start(unit, n + 1), unit === 'w' ? -((weekStart - 5 + 7) % 7) : -1) : start(unit, n))
  }
  return []
}
/** The likeliest of them, or null. */
export const sayDay = (typed: string, options: SayOptions): string | null => sayDays(typed, options)[0] ?? null

const clock = (h: number, m: number, half?: string): string | null => {
  const late = !!half && /^(p|pm|chieu|toi|dem)$/.test(half), early = !!half && /^(a|am|sang)$/.test(half)
  if (m > 59 || h > 23 || (half && /^(a|p)m?$/.test(half) && (h > 12 || h < 1))) return null
  return `${pad(late && h < 12 && !(half === 'dem' && h < 6) ? h + 12 : (early || half === 'dem') && h === 12 ? 0 : half === 'trua' && h < 4 ? h + 12 : h)}:${pad(m)}`
}
const HALF = 'a|am|p|pm|sang|trua|chieu|toi|dem'
/** The times it may mean, the likeliest first: a bare "3" is three in the afternoon before three at night, a bare "9" nine in the morning. "03:00" is what it says. */
export function sayTimes(typed: string): string[] {
  const one = sayTime(typed)
  if (!one) return []
  const hour = Number(one.slice(0, 2)), bare = /^\s*(?:at |luc |@ ?)?[1-9](?!\d{3})[\d:.hg ]*$/i.test(fold(typed)) && hour < 12
  if (!bare) return [one]
  const late = `${pad(hour + 12)}${one.slice(2)}`
  return hour < 7 ? [late, one] : [one, late]
}
/** A time of day as it is said: "9", "930", "3pm", "15h30", "3h chieu", "9 ruoi", "noon". HH:MM, or null. */
export function sayTime(typed: string): string | null {
  const say = fold(typed).replace(/\s+/g, ' ').trim().replace(/^(at|luc|@) ?/, '').replace(/([ap])\.m\.?$/, '$1m')
  if (/^(noon|midday|trua|giua trua)$/.test(say)) return '12:00'
  if (/^(midnight|nua dem)$/.test(say)) return '00:00'
  let got = new RegExp(`^(\\d{1,2}) ?(?:[:.h]|g|gio) ?(\\d{2})? ?(?:p|phut)?(?: ?(${HALF}))?$`).exec(say) ?? new RegExp(`^(\\d{1,2})()(?: ?(${HALF}))?$`).exec(say) ?? new RegExp(`^(\\d{1,2})(\\d{2})(?: ?(${HALF}))?$`).exec(say)
  if (got) return clock(+got[1]!, +(got[2] || 0), got[3])
  got = new RegExp(`^(\\d{1,2}) ?(?:h|g|gio)? ?ruoi(?: (${HALF}))?$`).exec(say)
  if (got) return clock(+got[1]!, 30, got[2])
  got = /^half (?:past )?(\d{1,2}) ?(am|pm)?$/.exec(say)
  return got ? clock(+got[1]!, 30, got[2]) : null
}

// The first day of a week by where the business is (Unicode CLDR 46, weekData): Monday, but for these. Read from the time zone, which every business has set.
const SUNDAY = new RegExp(`^(America/(?!Argentina|Buenos_Aires|Santiago|Punta_Arenas|Coyhaique|Montevideo|Guayaquil|Costa_Rica|Curacao|Aruba|Cayenne|Martinique|Guadeloupe|Havana|Miquelon|Nuuk|Godthab|Paramaribo|St_Barthelemy|Marigot|Anguilla|Antigua$)|US/|Canada/|Pacific/(Honolulu|Guam|Pago_Pago|Apia|Saipan)|Asia/(Tokyo|Seoul|Taipei|Hong_Kong|Macau|Manila|Jakarta|Makassar|Jayapura|Pontianak|Singapore|Bangkok|Phnom_Penh|Vientiane|Yangon|Rangoon|Dhaka|Kolkata|Calcutta|Kathmandu|Katmandu|Karachi|Thimphu|Riyadh|Aden|Jerusalem|Tel_Aviv)$|Africa/(Johannesburg|Nairobi|Harare|Addis_Ababa|Maputo|Gaborone)$|Europe/(Lisbon|Malta)$)`)
const SATURDAY = /^(Asia\/(Kabul|Bahrain|Baghdad|Tehran|Amman|Kuwait|Muscat|Qatar|Damascus)|Africa\/(Cairo|Algiers|Djibouti|Tripoli|Khartoum))$/
export const firstDayIn = (zone: string): 0 | 1 | 6 => (SATURDAY.test(zone) ? 6 : SUNDAY.test(zone) ? 0 : 1)
export { monthFirstIn, twelveIn } from '../region/region.ts'
