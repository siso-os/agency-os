// origin: siso build. The days and the amounts of a bank, read as they were written: a comma or a dot for the point, a minus in front or
// behind, brackets, CR and DR; the day or the month first. A whole column is read at once, for one cell alone can mean two things.
import { fold } from '../base/fold.ts'

export type Point = '.' | ','
export type DayOrder = 'dmy' | 'mdy' | 'ymd'
const LESS = /[-−–]/, SPACE = /[\s\u00a0\u202f'’]/g
/** A figure with its marks taken off, or nothing when there are other words in it. */
function bare(cell: string): { body: string; less: boolean; side?: 'in' | 'out' } | undefined {
  let text = cell.trim()
  const side = /(?:^|[\d\s])(cr|dr|db)\.?$/i.exec(text)?.[1]?.toLowerCase()
  if (side) text = text.slice(0, text.toLowerCase().lastIndexOf(side)).trim()
  const less = LESS.test(text) || /^\(.*\)$/.test(text), body = text.replace(/^\((.*)\)$/, '$1').replace(/[-−–+]/g, '').replace(/^\s*(?:[a-z]{0,3}\p{Sc}|[a-z]{3}|đ|kr\.?|zł|kč|fr\.?)\s*/iu, '').replace(/\s*(?:\p{Sc}|[a-z]{3}|đ|kr\.?|zł|kč|fr\.?)\s*$/iu, '').replace(SPACE, '')
  return /^(\d[\d.,]*|[.,]\d+)$/.test(body) && (text.match(/[-−–+]/g) ?? []).length < 2 ? { body, less, ...(side ? { side: side === 'cr' ? 'in' : 'out' } : {}) } : undefined
}
/** Is the comma or the dot the point in this column? Nothing when no cell says. */
export function pointOf(cells: string[], digits: number): Point | undefined {
  let dot = 0, comma = 0
  for (const cell of cells) {
    const body = bare(cell)?.body
    if (!body) continue
    const dots = body.split('.').length - 1, commas = body.split(',').length - 1
    if (dots && commas) { if (body.lastIndexOf('.') > body.lastIndexOf(',')) dot += 3; else comma += 3 }
    else if (dots > 1) comma += 2
    else if (commas > 1) dot += 2
    else if (dots + commas === 1) {
      const [, rest = ''] = body.split(/[.,]/)
      // In money without cents, three figures behind a mark are thousands.
      if (rest.length === 3) { if (digits === 0) { if (dots) comma += 1; else dot += 1 } } else if (dots) dot += 1; else comma += 1
    }
  }
  return dot === comma ? undefined : dot > comma ? '.' : ','
}
export interface Figure { cents: number; side?: 'in' | 'out' }
/** The amount in a cell, in whole cents. Nothing when it is no amount, or when it does not fit this point. */
export function figure(cell: string, point: Point, digits: number): Figure | undefined {
  const it = bare(cell)
  if (!it) return undefined
  const other = point === '.' ? ',' : '.', parts = it.body.split(point)
  let whole = parts[0]!, rest = parts.slice(1).join('')
  if (parts.length > 2 || (parts.length === 2 && rest.length === 3 && digits !== 3 && !whole.includes(other))) { if (!/^\d{1,3}(\d{3})*$/.test(parts.join('')) || parts.slice(1).some((one) => one.length !== 3)) return undefined; whole = parts.join(''); rest = '' }
  if (rest.includes(other) || (whole.includes(other) && !whole.split(other).slice(1).every((one) => one.length === 3 || one.length === 2))) return undefined
  if (rest.length > digits) { if (/[1-9]/.test(rest.slice(digits))) return undefined; rest = rest.slice(0, digits) }
  const cents = Number(`${whole.replaceAll(other, '') || '0'}${rest.padEnd(digits, '0')}`)
  return Number.isSafeInteger(cents) ? { cents: it.less && cents ? -cents : cents, ...(it.side ? { side: it.side } : {}) } : undefined
}

const MONTHS = ['jan|gen|ene|sty', 'feb|fev|lut', 'mar|maa|mrz', 'apr|avr|abr|kwi', 'may|mai|mei|maj|mag', 'jun|juin|giu|cze', 'jul|juil|lug|lip', 'aug|aou|ago|sie', 'sep|set|wrz', 'oct|okt|out|ott|paz', 'nov|lis', 'dec|dez|dic|des|gru'].map((one) => new RegExp(`^(${one})`))
const monthOf = (word: string) => { const at = /^(?:thang|thg|th) ?(\d{1,2})$/.exec(word)?.[1]; return at ? Number(at) : MONTHS.findIndex((one) => one.test(word)) + 1 }
/** A day as written: its three numbers in their order, or read already because the year or a word says which is which. */
interface Written { day?: string; three?: [number, number, number]; dots?: boolean; /** Where in the text it ends. */ end: number }
const two = (n: number) => String(n).padStart(2, '0')
export function dayFrom(year: number, month: number, day: number): string | undefined { const at = new Date(Date.UTC(year, month - 1, day)); return month >= 1 && month <= 12 && day >= 1 && at.getUTCMonth() === month - 1 && at.getUTCDate() === day ? `${year}-${two(month)}-${two(day)}` : undefined }
const century = (year: number) => (year < 100 ? 2000 + year : year)
/** Without a year it is the last time that day was. */
const nearest = (month: number, day: number, today: string) => { const year = Number(today.slice(0, 4)), one = dayFrom(year, month, day); return one && Date.parse(one) > Date.parse(today) + 7 * 86_400_000 ? dayFrom(year - 1, month, day) : one }
const CLOCK = /^[\sT,]*\d{1,2}:\d{2}(:\d{2})?(\.\d+)?\s*(am|pm)?\s*(Z|[+-]\d{2}:?\d{2})?/i, WEEKDAY = /^(?:mon|tue|wed|thu|fri|sat|sun|t[2-7]|cn|thu [2-7])[a-z]*\.?,?\s+(?=\d|[a-z])/i
/** The day a text begins with. */
export function written(text: string, today: string): Written | undefined {
  const lead = text.length - text.trimStart().length, body = text.trimStart(), skip = WEEKDAY.exec(body)?.[0].length ?? 0, from = body.slice(skip), end = (n: number) => { const after = from.slice(n); return lead + skip + n + (CLOCK.exec(after)?.[0].length ?? 0) }
  let got = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})(?!\d)/.exec(from)
  if (got) { const day = dayFrom(Number(got[1]), Number(got[3]), Number(got[4])); return day ? { day, end: end(got[0].length) } : undefined }
  got = /^(\d{4})(\d{2})(\d{2})(?:\d{6})?(?!\d)/.exec(from)
  if (got) { const day = dayFrom(Number(got[1]), Number(got[2]), Number(got[3])) ?? dayFrom(Number(from.slice(4, 8)), Number(from.slice(2, 4)), Number(from.slice(0, 2))); return day && /^20/.test(day) ? { day, end: end(got[0].length) } : undefined }
  got = /^(\d{1,2})\s*([-/.])\s*(\d{1,2})\s*(?:\2|['’])\s*(\d{4}|\d{2})(?!\d)/.exec(from)
  if (got) return { three: [Number(got[1]), Number(got[3]), century(Number(got[4]))], dots: got[2] === '.', end: end(got[0].length) }
  const word = '([\\p{L}]{3,10}(?:\\s?\\d{1,2}(?=[\\s,]))?)\\.?', first = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?[-\\s.]*${word}(?:[-\\s,./'’]+(\\d{4}|\\d{2})(?![\\d:.,]))?`, 'u').exec(from), second = first ? null : new RegExp(`^${word}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?(?![\\d.,])`, 'u').exec(from), named = first ?? second
  if (!named) return undefined
  const month = monthOf(fold(first ? named[2]! : named[1]!)), number = Number(first ? named[1] : named[2]), day = !month ? undefined : named[3] ? dayFrom(century(Number(named[3])), month, number) : nearest(month, number, today)
  return day ? { day, end: end(named[0].length) } : undefined
}
const asDay = (three: [number, number, number], order: DayOrder) => (order === 'mdy' ? dayFrom(three[2], three[0], three[1]) : dayFrom(three[2], three[1], three[0]))
/** A column of days. `sure` is not said when the day and the month could change places and nothing decides it. */
export function daysOf(cells: string[], usual: DayOrder, today: string, known?: DayOrder): { days: (string | undefined)[]; order: DayOrder; sure: boolean } {
  const all = cells.map((one) => written(one, today)), open = all.flatMap((one) => (one?.three ? [one] : [])), read = (order: DayOrder) => all.map((one) => one?.day ?? (one?.three ? asDay(one.three, order) : undefined))
  if (!open.length) return { days: read(usual), order: 'ymd', sure: true }
  if (known && known !== 'ymd') return { days: read(known), order: known, sure: true }
  if (open.some((one) => one.dots)) return { days: read('dmy'), order: 'dmy', sure: true }
  const last = Date.parse(today) + 7 * 86_400_000
  const tried = (['dmy', 'mdy'] as const).map((order) => {
    const days = open.map((one) => asDay(one.three!, order)), at = days.map((one) => (one ? Date.parse(one) : NaN)), good = at.filter((one) => one <= last).length, turns = at.reduce((n, one, i) => n + Number(i > 1 && (one - at[i - 1]!) * (at[i - 1]! - at[i - 2]!) < 0), 0)
    return { order, good, turns, span: Math.max(...at) - Math.min(...at) }
  }), [a, z] = tried as [typeof tried[0], typeof tried[0]]
  const by = a.good !== z.good ? a.good - z.good : a.turns !== z.turns ? z.turns - a.turns : open.length > 2 && Math.max(a.span, z.span) > 3 * Math.min(a.span, z.span) ? z.span - a.span : 0
  const order = by ? (by > 0 ? 'dmy' : 'mdy') : usual === 'mdy' ? 'mdy' : 'dmy', same = open.every((one) => one.three![0] === one.three![1])
  return { days: read(order), order, sure: !!by || same }
}
/** The day the month stands first in: only in American money, unless a file shows otherwise. */
export const usualOrder = (currency: string): DayOrder => (currency === 'USD' ? 'mdy' : 'dmy')
export const daysBetween = (a: string, z: string) => Math.round((Date.parse(z) - Date.parse(a)) / 86_400_000)
