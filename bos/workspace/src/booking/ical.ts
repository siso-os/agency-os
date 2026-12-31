// origin: siso build. Calendars as the rest of the world writes them (RFC 5545): the busy hours in somebody else's, and ours for them to read.
// What cannot be read is left out, never guessed at, and nothing in a stranger's file can make this run long.
import { finishInBites, toTheEnd, type Bites } from '../base/bites.ts'
import { weekdayOf } from '@siso-blocks/bos'
import { DAY, HOUR, MINUTE, dayIn, fromWall, keyOf, wall, wallOf } from '../calendar/times.ts'

export interface Busy { /** Theirs for the event, and the time of it. */ id: string; from: number; until: number; all?: boolean }
interface Line { name: string; with: Record<string, string>; value: string }
/** As many as are read, however long the file is. */
export const MOST_EVENTS = 5000, MOST_TIMES = 2000
const linesOf = (text: string): Line[] => text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n').flatMap((line) => {
  const at = /^([\w-]+)((?:;[\w-]+=(?:"[^"]*"|[^;:"]*))*):(.*)$/.exec(line)
  return at ? [{ name: at[1]!.toUpperCase(), with: Object.fromEntries([...at[2]!.matchAll(/;([\w-]+)=("[^"]*"|[^;:"]*)/g)].map((one) => [one[1]!.toUpperCase(), one[2]!.replace(/^"|"$/g, '')])), value: at[3]! }] : []
})
/** Names of clocks as Windows says them, for the ones people have. */
const CLOCKS: Record<string, string> = { 'GMT Standard Time': 'Europe/London', 'W. Europe Standard Time': 'Europe/Berlin', 'Romance Standard Time': 'Europe/Paris', 'Central Europe Standard Time': 'Europe/Budapest', 'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Mountain Standard Time': 'America/Denver', 'Pacific Standard Time': 'America/Los_Angeles', 'SE Asia Standard Time': 'Asia/Ho_Chi_Minh', 'Singapore Standard Time': 'Asia/Singapore', 'China Standard Time': 'Asia/Shanghai', 'Tokyo Standard Time': 'Asia/Tokyo', 'India Standard Time': 'Asia/Kolkata', 'AUS Eastern Standard Time': 'Australia/Sydney', UTC: 'UTC' }
/** Names of clocks that were tried already. */
const known = new Map<string, boolean>()
const isClock = (zone: string) => { let is = known.get(zone); if (is === undefined) { try { new Intl.DateTimeFormat('en', { timeZone: zone }); is = true } catch { is = false } if (known.size > 500) known.clear(); known.set(zone, is) } return is }
const zoneFrom = (said: string | undefined, own: string) => { const zone = said ? CLOCKS[said] ?? said.replace(/^\/[^/]+\/[^/]+\//, '') : own; return isClock(zone) ? zone : own }
interface Moment { at: number; all: boolean; zone: string; /** As the clock there shows it. */ shown: number }
function momentOf(line: Pick<Line, 'with' | 'value'>, own: string): Moment | undefined {
  const at = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(line.value.trim()); if (!at) return
  const [, y, m, d, h, min, s, z] = at, shown = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(h ?? 0), Number(min ?? 0), Number(s ?? 0)), zone = z ? 'UTC' : zoneFrom(line.with.TZID, own)
  return keyOf(shown) === `${y}-${m}-${d}` ? { at: fromWall(shown, zone), all: !h, zone, shown } : undefined
}
const longOf = (value: string) => { const at = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value.trim()); return at ? (Number(at[1] ?? 0) * 7 + Number(at[2] ?? 0)) * DAY + Number(at[3] ?? 0) * HOUR + Number(at[4] ?? 0) * MINUTE + Number(at[5] ?? 0) * 1000 : 0 }
const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
/** So many days are walked through for one whole file, whatever its rules say. */
const MOST_STEPS = 120_000
/** The days it comes round on, between two days. A rule we do not know in full gives the first day only, and `known` says so. */
function daysOf(rule: string, start: string, zone: string, from: string, until: string, walk: { left: number }): { days: string[]; known: boolean } {
  const said = Object.fromEntries(rule.toUpperCase().split(';').map((one) => one.split('=') as [string, string])), step = Math.max(1, Math.min(1000, Number(said.INTERVAL) || 1)), count = Number(said.COUNT) || 0
  const stop = said.UNTIL ? momentOf({ with: {}, value: said.UNTIL }, zone) : undefined, last = stop ? (stop.all ? keyOf(stop.shown) : dayIn(stop.at, zone)) : until, end = last < until ? last : until
  const by = (said.BYDAY ?? '').split(',').filter(Boolean), plain = by.every((one) => DAYS.includes(one)), odd = Object.keys(said).some((key) => !['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'WKST', 'BYMONTHDAY', 'BYMONTH'].includes(key))
  const same = (!said.BYMONTHDAY || Number(said.BYMONTHDAY) === Number(start.slice(8))) && (!said.BYMONTH || Number(said.BYMONTH) === Number(start.slice(5, 7)))
  const out: string[] = []
  if (odd || !same || !plain) {
    // "The second Tuesday", "the last Friday": the one kind of month people do set.
    const nth = /^(-?[1-5])(MO|TU|WE|TH|FR|SA|SU)$/.exec(by[0] ?? '')
    if (odd || !same || by.length !== 1 || !nth || said.FREQ !== 'MONTHLY') return { days: [start], known: false }
    const n = Number(nth[1]), want = DAYS.indexOf(nth[2]!) + 1, [y, m] = [Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1]
    for (let i = 0, many = 0; i < 1200 && out.length < MOST_TIMES && (walk.left -= 40) > 0; i += step) {
      const first = Date.UTC(y, m + i, 1), length = new Date(Date.UTC(y, m + i + 1, 0)).getUTCDate(), all = Array.from({ length }, (_, k) => keyOf(first + k * DAY)).filter((day) => weekdayOf(day) === want), day = n > 0 ? all[n - 1] : all.at(n)
      if (keyOf(first) > end) break
      if (!day || day < start || day > end || (count && ++many > count)) continue
      if (day >= from) out.push(day)
    }
    return { days: out, known: true }
  }
  const every = ({ DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' } as Record<string, 'day' | 'week' | 'month' | 'year'>)[said.FREQ ?? '']
  if (!every || (by.length && every !== 'week' && !(every === 'day' && step === 1))) return { days: [start], known: false }
  if (every === 'day' || every === 'week') {
    const on = by.length ? by.map((one) => DAYS.indexOf(one) + 1) : every === 'week' ? [weekdayOf(start)] : [1, 2, 3, 4, 5, 6, 7], monday = wallOf(start) - (weekdayOf(start) - 1) * DAY, days = (wallOf(end) - wallOf(start)) / DAY
    // Without a number to count to, what lies before is not walked through.
    for (let i = count ? 0 : Math.max(0, (wallOf(from) - wallOf(start)) / DAY), many = 0; i <= days && walk.left-- > 0; i++) {
      const at = wallOf(start) + i * DAY, day = keyOf(at), fits = every === 'day' ? i % step === 0 && on.includes(weekdayOf(day)) : on.includes(weekdayOf(day)) && Math.floor((at - monday) / (7 * DAY)) % step === 0
      if (!fits) continue
      if (count && ++many > count) break
      if (day >= from) { out.push(day); if (out.length >= MOST_TIMES) break }
    }
    return { days: out, known: true }
  }
  // Months without a 31st, and years without a 29th, are stepped over.
  const [y, m, d] = [Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, Number(start.slice(8))]
  for (let i = 0, many = 0; i < 1200 && walk.left-- > 0; i += step) { const at = every === 'month' ? Date.UTC(y, m + i, d) : Date.UTC(y + i, m, d), day = keyOf(at); if (day > end) break; if (Number(day.slice(8)) !== d) continue; if (count && ++many > count) break; if (day >= from) out.push(day) }
  return { days: out, known: true }
}
/** Every hour somebody is busy between two moments, by a calendar as it came. Free ones, called-off ones and broken ones are left out. */
export function busyIn(text: string, from: number, until: number, own: string): { busy: Busy[]; /** Events whose rule we could not follow: only their first time counts. */ unknown: number } {
  const events: { uid: string; start: Moment; long: number; rule?: string; skip: Set<number>; also: Moment[]; instead?: number; gone: boolean }[] = []
  let open: Line[] | undefined, inner = 0
  for (const line of linesOf(text)) {
    if (line.name === 'BEGIN') { if (line.value === 'VEVENT') { open = []; inner = 0 } else if (open) inner++; continue }
    if (line.name !== 'END') { if (open && !inner) open.push(line); continue }
    if (line.value !== 'VEVENT') { if (open) inner--; continue }
    const some = open ?? [], one = (name: string) => some.find((each) => each.name === name); open = undefined
    const first = one('DTSTART'), start = first && momentOf(first, own); if (!start || events.length >= MOST_EVENTS) continue
    const last = one('DTEND'), end = last && momentOf(last, own), long = end ? (start.zone === end.zone ? end.shown - start.shown : end.at - start.at) : one('DURATION') ? longOf(one('DURATION')!.value) : start.all ? DAY : 0
    const many = (name: string) => some.filter((each) => each.name === name).flatMap((each) => each.value.split(',').flatMap((value) => momentOf({ with: each.with, value }, own) ?? [])), rule = one('RRULE')?.value, instead = one('RECURRENCE-ID'), was = instead && momentOf(instead, own)
    events.push({ uid: one('UID')?.value ?? `${start.at}`, start, long, ...(rule ? { rule } : {}), skip: new Set(many('EXDATE').map((each) => each.at)), also: many('RDATE'), ...(was ? { instead: was.at } : {}), gone: one('STATUS')?.value.toUpperCase() === 'CANCELLED' || one('TRANSP')?.value.toUpperCase() === 'TRANSPARENT' })
  }
  // One time of a row that was moved stands in place of the one it was.
  for (const one of events) if (one.instead !== undefined) for (const each of events) if (each.rule && each.uid === one.uid) each.skip.add(one.instead)
  const busy = new Map<string, Busy>(), walk = { left: MOST_STEPS }; let unknown = 0
  for (const { uid, start, long, rule, skip, also, gone } of events) {
    if (busy.size >= MOST_TIMES || walk.left <= 0) break
    if (gone || long <= 0) continue
    const put = (shown: number, zone: string) => { if (busy.size >= MOST_TIMES || shown + long < from - 2 * DAY || shown > until + 2 * DAY || (walk.left -= 20) < 0) return; const at = fromWall(shown, zone), end = fromWall(shown + long, zone); if (!skip.has(at) && at < until && end > from && busy.size < MOST_TIMES) busy.set(`${uid} ${at}`, { id: `${uid} ${at}`, from: at, until: end, ...(start.all ? { all: true } : {}) }) }
    if (!rule) put(start.shown, start.zone)
    else { const found = daysOf(rule, keyOf(start.shown), start.zone, keyOf(wall(from, start.zone) - long - DAY), dayIn(until + DAY, start.zone), walk); if (!found.known) unknown++; for (const day of found.days) put(wallOf(day) + (start.shown - wallOf(keyOf(start.shown))), start.zone) }
    for (const one of also) put(one.shown, one.zone)
  }
  return { busy: [...busy.values()].sort((a, z) => a.from - z.from || (a.id < z.id ? -1 : 1)), unknown }
}

export const stamp = (at: number) => new Date(at).toISOString().replace(/[-:]|\.\d{3}/g, '')
const plain = (words: string) => words.replace(/[\\;,]/g, (each) => `\\${each}`).replace(/\r\n?|\n/g, '\\n')
/** No line longer than 75 bytes: the rest goes on in the next, after a space. */
export function folded(line: string): string { const out: string[] = []; let now = '', size = 0; for (const letter of line) { const code = letter.codePointAt(0)!, more = code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4; if (size + more > (out.length ? 74 : 75)) { out.push(now); now = ''; size = 0 } now += letter; size += more } return [...out, now].join('\r\n ') }
export interface Told { id: string; title: string; start: number; end: number; all?: boolean; place?: string; about?: string; /** A day of the house's clock, for one that lasts all day. */ zone?: string; off?: boolean }
export function calendarOf(events: Told[], now: number, name?: string): string {
  return toTheEnd(calendarSteps(events, now, name))
}
export const icalBites = (events: Told[], now: number, name?: string) => finishInBites(calendarSteps(events, now, name))
export function* calendarSteps(events: Told[], now: number, name?: string): Bites<string> {
  const day = (at: number, zone = 'UTC') => dayIn(at, zone).replace(/-/g, '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//outside//EN', 'METHOD:PUBLISH', ...(name ? [`X-WR-CALNAME:${plain(name)}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT15M', 'X-PUBLISHED-TTL:PT15M'] : [])].map(folded)
  for (const [n, one] of events.entries()) {
    if (n % 16 === 0) yield
    lines.push(...['BEGIN:VEVENT', `UID:${one.id}@outside`, `DTSTAMP:${stamp(now)}`, ...(one.all ? [`DTSTART;VALUE=DATE:${day(one.start, one.zone)}`, `DTEND;VALUE=DATE:${day(one.end, one.zone)}`] : [`DTSTART:${stamp(one.start)}`, `DTEND:${stamp(one.end)}`]), `SUMMARY:${plain(one.title)}`, ...(one.place ? [`LOCATION:${plain(one.place)}`] : []), ...(one.about ? [`DESCRIPTION:${plain(one.about)}`] : []), ...(one.off ? ['STATUS:CANCELLED'] : []), 'END:VEVENT'].map(folded))
  }
  lines.push('END:VCALENDAR', '')
  return lines.join('\r\n')
}
