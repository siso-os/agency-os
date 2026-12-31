// origin: siso build. When something comes round again, in plain dates (YYYY-MM-DD) with no clock and no time zone: a day
// is a day wherever the server stands. Erasable types only, so a server can run the same rule the screen shows.
export interface Repeat {
  every: 'never' | 'day' | 'week' | 'month'
  /** Every 2 weeks, every 3 months. Default 1. */
  step?: number
  /** For weeks: 1 = Monday to 7 = Sunday. The start's own day when left out. */
  days?: number[]
  /** For months: 1 to 31. The start's own date when left out. A short month takes its last day. */
  date?: number
  /** The last day it may fall on. */
  until?: string | null
}

const DAY = 86_400_000
const at = (day: string) => Date.parse(`${day}T00:00:00Z`), day = (ms: number) => new Date(ms).toISOString().slice(0, 10)
/** 1 = Monday to 7 = Sunday. */
export const weekdayOf = (date: string) => ((new Date(at(date)).getUTCDay() + 6) % 7) + 1
const lastOf = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate()

/** The next times it falls, from `from` on (that day included), counted from the day it began. */
export function nextRepeats(repeat: Repeat, start: string, from: string = start, count = 4): string[] {
  const begin = at(start), since = Math.max(begin, at(from)), step = Math.max(1, Math.floor(repeat.step ?? 1)), stop = repeat.until ? at(repeat.until) : Infinity
  if (!Number.isFinite(begin) || !Number.isFinite(since) || count < 1) return []
  const out: string[] = []
  const take = (ms: number) => { if (ms > stop) return false; if (ms >= since) out.push(day(ms)); return out.length < count }
  if (repeat.every === 'never') { take(begin); return out }
  if (repeat.every === 'day') { for (let n = Math.max(0, Math.ceil((since - begin) / DAY / step)); take(begin + n * step * DAY); n++); return out }
  if (repeat.every === 'week') {
    const days = [...new Set(repeat.days?.length ? repeat.days : [weekdayOf(start)])].filter((d) => d >= 1 && d <= 7).sort((a, b) => a - b)
    if (!days.length) return out
    const monday = begin - (weekdayOf(start) - 1) * DAY
    for (let n = Math.max(0, Math.floor((since - monday) / DAY / 7 / step)); ; n++) for (const one of days) { const ms = monday + (n * step * 7 + one - 1) * DAY; if (ms >= begin && !take(ms)) return out }
  }
  const first = new Date(begin), want = Math.min(31, Math.max(1, repeat.date ?? first.getUTCDate()))
  const months = (new Date(since).getUTCFullYear() - first.getUTCFullYear()) * 12 + new Date(since).getUTCMonth() - first.getUTCMonth()
  for (let n = Math.max(0, Math.floor(months / step)); ; n++) {
    const month = first.getUTCMonth() + n * step, year = first.getUTCFullYear() + Math.floor(month / 12), inYear = ((month % 12) + 12) % 12
    const ms = Date.UTC(year, inYear, Math.min(want, lastOf(year, inYear)))
    if (ms >= begin && !take(ms)) return out
  }
}
