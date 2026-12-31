// origin: siso build. A table as a diary, without the page: which columns stand beside each other on a day, what is in them, who is not in,
// and what a row becomes when it is put somewhere else. A row stands at its hour for as long as it takes.
import type { Box } from '../base/box.ts'
import { nameOf, rowName } from '../base/links.ts'
import type { Field, Row, Table, Tone, View } from '../base/model.ts'
import { fold } from '../base/words.ts'
import { daysOn } from '../time/hours.ts'
import { dayAt, dayKey, doneOf, empty, hourKey, list, momentAt, num, optionOf, read, say, startOf, timeIn } from '../fields/api.ts'

/** How long a row takes that says nothing about it. */
export const USUAL = 30
const MINUTE = 60_000
export const whenOf = (table: Table, view: View): Field | undefined => table.fields.find((one) => one.id === view.date) ?? table.fields.find((one) => one.type === 'date' && one.hour) ?? table.fields.find((one) => one.type === 'date')
const fieldAt = (table: Table, id?: string) => table.fields.find((one) => one.id === id)
/** What a diary can say how long a row takes with: so many minutes, or the minute it ends. */
export const longs = (table: Table, view: View) => table.fields.filter((one) => ['number', 'sum'].includes(one.type) || (one.type === 'date' && one.id !== whenOf(table, view)?.id))
export function endAt(box: Box, table: Table, view: View, row: Row, start: number): number {
  const long = fieldAt(table, view.until), value = long && read(box, table, row, long); if (!long || empty(value)) return start + USUAL * MINUTE
  if (long.type === 'date') { const end = timeIn(value) ? momentAt(value) : NaN; return end > start ? end : start + USUAL * MINUTE }
  // Through a link to several there are several: a cut and a colour take as long as both.
  const many = Array.isArray(value) ? value.reduce<number>((sum, one) => sum + num(one), 0) : num(value)
  return start + Math.max(5, Math.min(1440, many * per(long) || USUAL)) * MINUTE
}
/** A field called "Hours" counts hours. */
const per = (long: Field) => (/\b(hours?|gio)\b/.test(fold(long.name)) ? 60 : 1)
/** An hour's height in which the short ones can still be read: a quarter of an hour needs a line of text. */
export function hourOf(box: Box, table: Table, view: View, rows: Row[]): number {
  const all = rows.slice(-300).map((one) => endAt(box, table, view, one, 0) / MINUTE).sort((a, z) => a - z), short = all[Math.floor(all.length / 10)] ?? USUAL
  return Math.round(Math.max(54, Math.min(100, 24 * 60 / short)))
}
export interface Booked { row: Row; start: number; end: number; /** It has a day and no hour yet. */ loose?: boolean; title: string; line: string; tone: Tone; /** Somebody or some room is taken twice. */ clash?: boolean }
export interface Lane { key: string; name: string; person?: string; tone?: Tone; booked: Booked[]; off?: boolean; /** Not planned to be in. */ rest?: boolean; work?: { from: number; until: number } }
/** The columns of a day. People who are booked or were lately, the choices there are, the rooms there are; what is nobody's yet comes last. */
export function lanesOf(box: Box, table: Table, view: View, rows: Row[], at: number): Lane[] {
  const when = whenOf(table, view), by = fieldAt(table, view.group); if (!when) return []
  const day = dayAt(dayKey(at)), next = daysOn(day, 1), key = dayKey(at), state = [doneOf(table)?.field, ...table.fields].find((one) => one?.type === 'choice' && one.id !== by?.id), seen = new Set<string>()
  const facts = table.fields.slice(1).filter((one) => ![when.id, by?.id, state?.id, view.until].includes(one.id) && !view.hidden.includes(one.id) && !['long', 'picture', 'file', 'check', 'date', 'live'].includes(one.type))
  const mine = new Map<string, Booked[]>()
  for (const row of rows) {
    const start = momentAt(row.values[when.id]), keys = by ? list(row.values[by.id]) : ['']; if (Number.isNaN(start)) continue
    if (start > daysOn(day, -60)) for (const one of keys) seen.add(one)
    const loose = !timeIn(row.values[when.id]), end = loose ? start : endAt(box, table, view, row, start); if (start >= next || (end <= day && !(loose && start === day))) continue
    const one: Booked = { row, start, end, title: rowName(box, row.id), line: facts.map((field) => say(box, table, row, field)).filter(Boolean).slice(0, 2).join(' · '), tone: optionOf(state, state && row.values[state.id])?.tone ?? 'action', ...(loose ? { loose } : {}) }
    for (const key of keys.length ? keys : ['']) mine.set(key, [...(mine.get(key) ?? []), { ...one }])
  }
  const lane = (key: string, name: string, more: Partial<Lane> = {}): Lane => ({ key, name, booked: (mine.get(key) ?? []).sort((a, z) => a.start - z.start || a.row.order - z.row.order), ...more })
  const lanes: Lane[] = !by ? [] : by.type === 'person' ? peopleIn(box, seen, key, day, next).map(({ id, ...more }) => lane(id, nameOf(box)('person', id), { person: id, ...more }))
    : by.type === 'choice' || by.type === 'choices' ? (by.options ?? []).map((one) => lane(one.id, one.label, { tone: one.tone }))
    : by.type === 'link' ? (() => { const all = box.all('row').filter((one) => one.table === by.to && !one.bin).sort((a, z) => a.order - z.order); return (all.length > 12 ? all.filter((one) => seen.has(one.id)) : all).slice(0, 24).map((one) => lane(one.id, rowName(box, one.id))) })() : []
  // Columns of a state or a kind hold many at one time; a person, a room and a table hold one.
  if (by && !by.options?.some((one) => one.tone === 'ok')) for (const { booked } of lanes) for (const [n, one] of booked.entries()) for (const other of booked.slice(n + 1)) if (!one.loose && !other.loose && other.start < one.end) one.clash = other.clash = true
  const taken = new Set(lanes.map((one) => one.key)), left = [...mine].filter(([key]) => !taken.has(key)).flatMap(([, all]) => all)
  return left.length || !lanes.length ? [...lanes, { key: '', name: '', booked: left.sort((a, z) => a.start - z.start) }] : lanes
}
/** Whoever is in this diary, with the days off and the shifts of that day. */
function peopleIn(box: Box, seen: Set<string>, key: string, day: number, next: number) {
  const works = box.all('person').filter((one) => !one.agent && one.access !== 'guest' && (!one.left || seen.has(one.id))), some = works.filter((one) => seen.has(one.id)), told = box.all('duty').flatMap((one) => (one.told?.who && one.told.start < next && one.told.end > day ? [one.told] : []))
  return (some.length ? some : works.slice(0, 6)).map(({ id }) => {
    const own = told.filter((one) => one.who === id), hour = (at: number) => (Math.max(day, Math.min(next, at)) - day) / 3_600_000, off = box.all('leave').some((one) => one.who === id && one.state === 'yes' && one.from <= key && one.until >= key)
    return { id, ...(off ? { off } : own.length ? { work: { from: Math.min(...own.map((one) => hour(one.start))), until: Math.max(...own.map((one) => hour(one.end))) } } : told.length ? { rest: true } : {}) }
  })
}
/** What a row says once it stands at another hour, for longer, or in another column. */
export function putAt(table: Table, view: View, values: Row['values'], start: number, end: number, from?: string, key?: string): Row['values'] {
  const when = whenOf(table, view)!, long = fieldAt(table, view.until), by = fieldAt(table, view.group), out = { ...values, [when.id]: hourKey(start) }
  if (long && long.type !== 'sum') out[long.id] = long.type === 'date' ? hourKey(end) : Math.round((end - start) / MINUTE / per(long) * 100) / 100
  if (by && key !== undefined && key !== from) { const many = by.type !== 'choice', now = list(values[by.id]).filter((one) => one !== from && one !== key); out[by.id] = many ? (key ? [...now, key] : now) : key || undefined }
  return out
}
export const freshAt = (table: Table, view: View, start: number, end: number, key: string) => putAt(table, view, startOf(view), start, end, undefined, key || undefined)
/** Without a day that has an hour there is no diary: the day it stands on gets one. */
export const withHours = (table: Table, date?: string): Table['fields'] => { const field = whenOf(table, { date } as View); return !field || field.hour ? table.fields : table.fields.map((one) => (one.id === field.id ? { ...one, hour: true } : one)) }

/** What is asked when somebody is booked: who comes, what for, how many. Read from the table itself and from how its rows are called. */
export interface Asks { /** The link to whoever comes. */ who?: Field; what?: Field; count?: Field; /** Between the name and the thing, as this table writes it. */ join: string }
const first = (name: string) => fold(name).split(/[\s,:]+/).filter((word) => word.length > 1)
export function asksOf(box: Box, table: Table, view: View, rows: Row[]): Asks {
  const long = fieldAt(table, view.until), state = doneOf(table)?.field.id, free = table.fields.slice(1).filter((one) => ![view.group, state, long?.id].includes(one.id)), some = rows.slice(-40), title = table.fields[0]!
  const what = free.find((one) => one.type === 'link' && long?.sum?.includes(`{${one.name}.`)) ?? free.find((one) => one.type === 'choice' && (one.options?.length ?? 0) > 1 && (one.options?.length ?? 0) < 10 && !['money', 'percent'].includes(table.fields[table.fields.indexOf(one) - 1]?.type ?? '') && !/\b(paid|pay|tra|thanh toan)\b/.test(fold(one.name)))
  // A booking is called after whoever comes: the link whose names stand in the rows' own.
  const links = free.filter((one) => one.type === 'link' && one !== what), hits = (one: Field) => some.filter((row) => list(row.values[one.id]).some((id) => { const name = fold(String(row.values[title.id] ?? '')); return first(rowName(box, id)).some((word) => name.includes(word)) })).length
  const reach = (one: Field) => box.one('table', one.to ?? '')?.fields.some((each) => each.type === 'phone' || each.type === 'email')
  const who = title.type === 'sum' ? links[0] : some.length ? links.map((one) => ({ one, n: hits(one) })).sort((a, z) => z.n - a.n).find(({ n }) => n * 3 >= some.length)?.one : links.find(reach)
  const count = free.find((one) => one.type === 'number' && /\b(seats?|guests?|people|persons?|party|covers|khach|nguoi)\b/.test(fold(one.name)))
  const joins = some.map((row) => /^[^,:]{2,24}([,:]) /.exec(String(row.values[title.id] ?? ''))?.[1]).filter(Boolean)
  return { who, what, count, join: joins.filter((one) => one === ':').length * 2 > joins.length ? ': ' : ', ' }
}
/** What a booking is called: whoever comes, and what for. */
export const calledFor = (who: string, what: string[], join: string) => [who.trim(), what.join(' + ').toLowerCase()].filter(Boolean).join(join)
/** How long the ones here take, for one that has not said. */
export function usualOf(box: Box, table: Table, view: View, rows: Row[]): number {
  const all = rows.slice(-60).map((one) => endAt(box, table, view, one, 0) / MINUTE).sort((a, z) => a - z)
  return Math.max(15, Math.round((all[Math.floor(all.length / 2)] ?? USUAL) / 15) * 15)
}

