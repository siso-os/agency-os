// origin: siso build. What a table's fields mean: how each kind is said, compared, tested, grouped, added up and worked out. Every
// view (grid, board, calendar, gallery, timeline, form, chart, a table inside a page) asks here.
import { formatCount, formatNumber, digitsOf, getLocale, getRegion, intlLocale, dateFormat, numberFormat } from '@siso-blocks/ui'
import { heldNext, nextDay } from './comes.ts'
import { dayIn } from '../calendar/times.ts'
import { toTheEnd, throughAll, worked as inBites, type Bites } from '../base/bites.ts'
import type { Box } from '../base/box.ts'
import { newId, type Choice, type Field, type FieldType, type Row, type Table, type Test, type Tone, type View } from '../base/model.ts'
import { rowName } from '../base/href.ts'
import { readNumber } from '../base/number.ts'
import { clock, daysTo, fold } from '../base/words.ts'
import { hm } from '../time/hours.ts'
import { mineOf } from '../base/teams.ts'
import { givenTo } from './given.ts'
import { Broken, gives, repath, workOut, type Fault, type Plain, type Value } from './formula.ts'
import { living } from './live.ts'
import { addedWords, isAdded, isCount, levelOf, ownLevel, readAdded, standOf, stockOf } from '../stock/stock.ts'

export const isNumber = (type: FieldType) => ['number', 'money', 'percent', 'rating', 'sum', 'live'].includes(type)
/** Worked out, never written by hand. */
export const fixed = (field: Field) => field.type === 'sum' || field.type === 'live'
export const num = (value: unknown): number => { const n = typeof value === 'number' ? value : typeof value === 'string' ? readNumber(value) : NaN; return Number.isFinite(n) ? n : 0 }
export const list = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : value ? [String(value)] : [])
export const empty = (value: unknown) => value === undefined || value === null || value === '' || value === false || (Array.isArray(value) && !value.length)

const named = (table: Table, name: string) => { const said = fold(name.trim()); return table.fields.find((one) => fold(one.name) === said) }
/** The rows of a table whose `field` points at each row. */
const pointing = new WeakMap<Row[], Map<string, Map<string, Row[]>>>()
export function pointers(all: Row[], field: Field): Map<string, Row[]> {
  let by = pointing.get(all); if (!by) pointing.set(all, by = new Map())
  let found = by.get(field.id)
  if (!found) { by.set(field.id, found = new Map()); for (const row of all) if (!row.bin) for (const id of list(row.values[field.id])) { const some = found.get(id); if (some) some.push(row); else found.set(id, [row]) } }
  return found
}
/** The rows `name` leads to from this one: through one of its links, or back from a table that links here. */
function reached(box: Box, table: Table, row: Row | null, name: string): { table: Table; rows: Row[] } | undefined {
  const link = named(table, name), to = link?.type === 'link' ? box.one('table', link.to) : undefined
  if (link && to) return { table: to, rows: row ? list(row.values[link.id]).flatMap((id) => { const one = box.one('row', id); return one && !one.bin ? [one] : [] }) : [] }
  const said = fold(name.trim()), other = box.all('table').find((one) => fold(one.name) === said && one.fields.some((field) => field.type === 'link' && field.to === table.id)), back = other?.fields.find((field) => field.type === 'link' && field.to === table.id)
  return other && back ? { table: other, rows: row ? (pointers(box.all('row'), back).get(row.id) ?? []) : [] } : undefined
}
/** What a formula reads for a name: a figure, a day, yes or no, else words. */
function plain(box: Box, table: Table, row: Row, field: Field): Plain {
  const value = read(box, table, row, field), fault = field.type === 'sum' ? worked?.faults.get(`${row.id} ${field.id}`) : undefined
  // What is wrong further down is wrong here too: a sum with a hole in it would look right.
  if (fault) throw new Broken(fault.why === 'circle' ? fault : { why: 'above', at: field.name })
  if (field.type === 'sum') return Array.isArray(value) ? value.join(', ') : (value as Plain)
  if (field.type === 'check') return !!value
  if (empty(value)) return null
  return isNumber(field.type) ? num(value) : field.type === 'date' ? String(value).slice(0, 10) : say(box, table, row, field)
}
function lookIn(box: Box, table: Table, row: Row, path: string, self: Field): Value | undefined {
  const own = named(table, path)
  if (own && own.id !== self.id && own.type !== 'link') return plain(box, table, row, own)
  const whole = reached(box, table, row, path)
  if (whole) return whole.rows.map((one) => rowName(box, one.id))
  const dot = path.indexOf('.'), there = dot > 0 ? reached(box, table, row, path.slice(0, dot)) : undefined, field = there && named(there.table, path.slice(dot + 1))
  return there && field ? there.rows.map((one) => plain(box, there.table, one, field)) : undefined
}
/** Every name a formula in this table may use. */
export function namesFor(box: Box, table: Table, self?: string): string[] {
  const at = (name: string, to?: Table) => (to ? [name, ...to.fields.filter((one) => one.type !== 'picture' && one.type !== 'file').map((one) => `${name}.${one.name}`)] : [name])
  return [...table.fields.filter((one) => one.id !== self && one.type !== 'picture' && one.type !== 'file').flatMap((one) => at(one.name, one.type === 'link' ? box.one('table', one.to) : undefined)), ...box.all('table').filter((one) => one.id !== table.id && one.fields.some((field) => field.type === 'link' && field.to === table.id)).flatMap((one) => at(one.name, one))]
}
/** What a field holds, as a formula and a column see it. */
export function kindOf(box: Box, table: Table, field: Field, deep = 0): 'figure' | 'words' | 'day' | 'yes' {
  if (field.type !== 'sum') return isNumber(field.type) ? 'figure' : field.type === 'date' ? 'day' : field.type === 'check' ? 'yes' : 'words'
  return deep > 4 ? 'figure' : gives(field.sum ?? '', (path) => { const own = named(table, path); if (own && own.type !== 'link') return own.id === field.id ? 'figure' : kindOf(box, table, own, deep + 1); const dot = path.indexOf('.'), there = dot > 0 ? reached(box, table, null, path.slice(0, dot))?.table : undefined, other = there && named(there, path.slice(dot + 1)); return there && other ? kindOf(box, there, other, deep + 1) : 'words' })
}
/** Rewrite all rule placeholders in one pass, including nested branches. */
export function renamedWords(steps: readonly import('../base/model.ts').Act[], label: (old: string) => string | undefined) {
  const swapWords = (words: string) => words.replace(/\{([^{}]+)\}/g, (all, said: string) => {
    const next = label(said.trim())
    return next === undefined ? all : '{' + next + '}'
  })
  const swapActs = (acts: readonly import('../base/model.ts').Act[]): import('../base/model.ts').Act[] => acts.map((act) => (
    act.do === 'if' ? { ...act, yes: swapActs(act.yes), ...(act.no ? { no: swapActs(act.no) } : {}) }
      : act.do === 'each' ? { ...act, then: swapActs(act.then) }
      : act.do === 'wait' && act.for.is === 'until' ? { ...act, for: { ...act.for, ...(act.for.met ? { met: swapActs(act.for.met) } : {}), ...(act.for.else ? { else: swapActs(act.for.else) } : {}) } }
      : 'words' in act ? { ...act, words: swapWords(act.words) } : act
  ))
  return swapActs(steps)
}
/** A field or a table under a new name, and every formula that used the old one with it. */
export function rename(box: Box, table: Table, name: string, field?: Field) {
  const was = fold(field?.name ?? table.name), is = (one?: string) => one !== undefined && fold(one) === was
  box.together(() => {
    for (const other of box.all('table')) {
      const fields = other.fields.map((one) => {
        const at = one.sum && repath(one.sum, (head, tail) => {
          const there = reached(box, other, null, head)?.table.id === table.id
          if (field) return [other.id === table.id && is(head) ? name : head, there && is(tail) ? name : tail].filter((part) => part !== undefined).join('.')
          return [there && is(head) && !named(other, head) ? name : head, tail].filter((part) => part !== undefined).join('.')
        })
        return at === one.sum ? one : { ...one, sum: at }
      }), mine = other.id === table.id
      if (mine || fields.some((one, n) => one !== other.fields[n])) box.patch('table', other.id, { ...(mine && !field ? { name } : {}), fields: mine && field ? fields.map((one) => (one.id === field.id ? { ...one, name } : one)) : fields })
    }
    if (field) for (const rule of box.all('rule')) {
      if (!('table' in rule.when) || rule.when.table !== table.id) continue
      const then = renamedWords(rule.then, key => is(key) ? name : undefined)
      if (JSON.stringify(then) !== JSON.stringify(rule.then)) box.patch('rule', rule.id, { then })
    }
  })
}
/** Worked-out values, kept until a row, a table or the hour changes. While one is being worked out it reads as nothing, so a circle ends. */
let worked: { rows: Row[]; tables: Table[]; hour: number; values: Map<string, Value>; faults: Map<string, Fault>; busy: Set<string> } | null = null
const moving = new WeakMap<Table[], boolean>()
/** With a live field anywhere a formula may lean on it, and that is another figure every minute. */
const hourOf = (tables: Table[]) => { let live = moving.get(tables); if (live === undefined) moving.set(tables, live = tables.some((one) => one.fields.some((field) => field.type === 'live'))); return Math.floor(Date.now() / (live ? 60_000 : 3_600_000)) }
export function read(box: Box, table: Table, row: Row, field: Field): unknown {
  if (field.type === 'live') return living(box, row, field).value
  if (field.type === 'number' && table.stock?.field === field.id) { const value = row.values[field.id]; return box.one('row', row.id) === row ? levelOf(box, table, row) : isAdded(value) ? value : ownLevel(row, field.id) }
  // A number that was counted, and is not a shelf's any more, is what it was counted at.
  if (field.type !== 'sum') { const value = row.values[field.id]; return isCount(value) ? ownLevel(row, field.id) : value }
  const rows = box.all('row'), tables = box.all('table'), hour = hourOf(tables)
  if (worked?.rows !== rows || worked.tables !== tables || worked.hour !== hour) worked = { rows, tables, hour, values: new Map(), faults: new Map(), busy: new Set() }
  const { values, faults, busy } = worked, key = `${row.id} ${field.id}`, kept = box.one('row', row.id) === row, had = kept ? values.get(key) : undefined
  if (had !== undefined) return had
  if (kept && busy.has(key)) throw new Broken({ why: 'circle', at: field.name })
  if (!field.sum?.trim()) return null
  if (kept) busy.add(key)
  const value = workOut(field.sum, (path) => lookIn(box, table, row, path, field), (fault) => { if (kept || !box.one('row', row.id)) faults.set(key, fault) })
  busy.delete(key)
  if (kept) values.set(key, value)
  return value
}
/** Why a worked-out field shows nothing, when that is not simply because nothing is there. */
export function faultIn(box: Box, table: Table, row: Row, field: Field): Fault | undefined { if (field.type !== 'sum') return undefined; read(box, table, row, field); return worked?.faults.get(`${row.id} ${field.id}`) }
export const money = (value: number | null | undefined, currency = 'USD', /** The house's own money needs no more than its sign. */ own = currency === getRegion().currency, /** Even when there are none. */ cents = false) => (value == null || !Number.isFinite(value) ? '—' : numberFormat(intlLocale(getLocale()), { style: 'currency', currency, ...(own ? { currencyDisplay: 'narrowSymbol' as const } : {}), ...(Number.isInteger(value) && !cents ? { maximumFractionDigits: 0 } : { minimumFractionDigits: digitsOf(currency), maximumFractionDigits: digitsOf(currency) }) }).format(value))
export const dayWords = (value: unknown, long = false): string => { const at = Date.parse(String(value ?? '').slice(0, 10)); return Number.isNaN(at) ? '' : dateFormat(intlLocale(getLocale()), { day: 'numeric', month: long ? 'long' : 'short', timeZone: 'UTC', ...(new Date(at).getUTCFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }).format(at) }
export const dayKey = (at: number) => { const day = new Date(at); return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}` }
/** Local midnight of a day key, so "today" is the reader's today. */
export const dayAt = (value: unknown): number => { const found = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? '')); return found ? new Date(Number(found[1]), Number(found[2]) - 1, Number(found[3])).getTime() : NaN }
/** The hour of a date that has one: "14:30". */
export const timeIn = (value: unknown): string => /^\d{4}-\d{2}-\d{2}T(\d{2}:\d{2})/.exec(String(value ?? ''))?.[1] ?? ''
/** The very minute of it, on the clock here; its midnight when it has no hour. */
export const momentAt = (value: unknown): number => { const at = dayAt(value), [h, m] = timeIn(value).split(':').map(Number); return m === undefined || Number.isNaN(at) ? at : new Date(at).setHours(h!, m) }
/** A minute as a date with its hour keeps it. */
export const hourKey = (at: number) => { const one = new Date(at); return `${dayKey(at)}T${String(one.getHours()).padStart(2, '0')}:${String(one.getMinutes()).padStart(2, '0')}` }
/** Another day, at the hour it was. */
export const onDay = (value: unknown, day: string) => { const time = timeIn(value); return time ? `${day}T${time}` : day }
export const optionOf = (field: Field | undefined, id: unknown): Choice | undefined => field?.options?.find((one) => one.id === id)
/** An amount in a currency; the house's own is said short ("$40", not "US$40"). */
export const cash = (box: Box, value: number, currency?: string, cents = false) => { const own = box.one('house', 'house')?.currency; return money(value, currency ?? own, !currency || currency === own, cents) }
/** A figure added up over a column, said the way its field says one. */
export const figureWords = (box: Box, field: Field, n: number): string => (field.type === 'live' && (field.live ?? 'hours') === 'hours' ? hm(Math.round(n * 60)) : field.type === 'live' ? cash(box, Math.round(n), field.currency) : field.type === 'money' || field.currency ? cash(box, Math.round(n * 100) / 100, field.currency) : formatCount(n))
/** A value as words. */
export function say(box: Box, table: Table, row: Row, field: Field): string {
  const value = read(box, table, row, field)
  if (empty(value) && value !== 0) return ''
  switch (field.type) {
    case 'money': return cash(box, num(value), field.currency)
    case 'percent': return `${formatCount(num(value), 3)}%`
    case 'number': return isAdded(value) ? addedWords(value) : formatCount(num(value), 3)
    case 'sum': return typeof value === 'number' ? (field.currency ? cash(box, value, field.currency) : formatCount(value)) : value === true ? '✓' : Array.isArray(value) ? value.filter((one) => one !== null).join(', ') : /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? dayWords(value) : String(value)
    case 'live': return figureWords(box, field, num(value))
    case 'date': return timeIn(value) ? `${dayWords(value)}, ${clock(momentAt(value))}` : dayWords(value)
    case 'choice': case 'choices': return list(value).map((one) => optionOf(field, one)?.label).filter(Boolean).join(', ')
    case 'person': return list(value).map((one) => box.one('person', one)?.name).filter(Boolean).join(', ')
    case 'link': return list(value).map((one) => rowName(box, one)).filter(Boolean).join(', ')
    case 'check': return value ? '✓' : ''
    case 'file': return list(value).map((one) => box.one('file', one)?.name ?? '').join(', ')
    default: return String(value)
  }
}
/** The choice that means finished: the last one in green. */
export const doneOf = (table: Table) => { const field = table.fields.find((one) => one.type === 'choice' && one.options?.some((choice) => choice.tone === 'ok')), done = field?.options?.filter((one) => one.tone === 'ok').at(-1); return field && done ? { field, done } : null }
export const isDone = (table: Table, row: Row) => { const done = doneOf(table); return !!done && row.values[done.field.id] === done.done.id }

function passes(box: Box, table: Table, row: Row, test: Test): boolean {
  const field = table.fields.find((one) => one.id === test.field)
  if (!field) return true
  const value = read(box, table, row, field), wanted = test.value
  switch (test.is) {
    case 'empty': return empty(value)
    case 'filled': return !empty(value)
    case 'mine': return list(value).includes(box.me)
    case 'team': { const mine = mineOf(box, box.me); return list(value).some((one) => mine.has(one)) }
    case 'soon': { const off = daysTo(dayAt(value)); return off >= 0 && off <= num(wanted ?? 7) }
    case 'short': return stockOf(table)?.field === field.id && standOf(box, table, row).order
    case 'late': return daysTo(dayAt(value)) < 0 && !isDone(table, row)
    case 'over': return kindOf(box, table, field) === 'day' ? dayAt(value) > dayAt(wanted) : num(value) > num(wanted)
    case 'under': return kindOf(box, table, field) === 'day' ? dayAt(value) < dayAt(wanted) : num(value) < num(wanted)
    case 'has': return fold(say(box, table, row, field)).includes(fold(String(wanted ?? '')))
    case 'is': case 'not': { const same = Array.isArray(wanted) ? !wanted.length || list(value).some((one) => wanted.includes(one)) : empty(wanted) || String(value ?? '').slice(0, field.type === 'date' ? String(wanted).length : undefined) === String(wanted); return test.is === 'is' ? same : Array.isArray(wanted) && !wanted.length ? true : !same }
  }
}
/** Where a value stands among others of every kind: figures, then days, then words, then yes and no. */
type Rank = readonly [kind: number, value: number | string]
const rankOf = (box: Box, table: Table, field: Field) => {
  const kind = kindOf(box, table, field), places = field.type === 'choice' ? new Map(field.options?.map((one, n) => [one.id, n])) : null
  return (row: Row): Rank | null => {
    const value = read(box, table, row, field)
    if (field.type === 'check') return [0, value ? 1 : 0]
    if (value !== false && empty(value)) return null
    if (places) { const at = places.get(String(value)); return at === undefined ? null : [0, at] }
    // A formula may give a figure here and words there, whatever its column is said to hold.
    if (typeof value === 'number') return [0, value]
    if (typeof value === 'boolean') return [3, value ? 1 : 0]
    if (kind === 'day' || (field.type === 'sum' && typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value))) { const at = momentAt(value); return Number.isNaN(at) ? [2, String(value)] : [1, at] }
    if (kind === 'figure' && field.type !== 'sum') return [0, num(value)]
    const words = say(box, table, row, field)
    return words ? [2, words] : null
  }
}
const sorters = new Map<string, Intl.Collator>()
/** Words in this language's own order, and "Room 2" before "Room 10". */
const sorter = () => { const lang = intlLocale(getLocale()); let one = sorters.get(lang); if (!one) sorters.set(lang, one = new Intl.Collator(lang, { numeric: true })); return one }
/** Does a row answer to these tests, all of them or any? */
export const fits = (box: Box, table: Table, row: Row, tests: Test[], any?: boolean) => !tests.length || (any ? tests.some((test) => passes(box, table, row, test)) : tests.every((test) => passes(box, table, row, test)))
/** The rows a view shows, in its order. */
export function rowsOf(box: Box, table: Table, view: View, all: Row[], asked = ''): Row[] {
  return toTheEnd(rowsInBites(box, table, view, all, asked))
}
export function* rowsInBites(box: Box, table: Table, view: View, all?: Row[], asked = ''): Bites<Row[]> {
  const said = fold(asked).split(/\s+/).filter(Boolean), shown: Row[] = []
  const take = (row: Row) => {
    if ((all || !row.erased) && row.table === table.id && !row.bin && fits(box, table, row, view.tests, view.any) && (!said.length || (() => { const text = fold(table.fields.map((field) => say(box, table, row, field)).join(' ')); return said.every((word) => text.includes(word)) })())) shown.push(row)
  }
  if (all) {
    for (const [n, row] of all.entries()) { if (n % 100 === 0) yield; take(row) }
  } else yield* throughAll(box, 'row', { table: table.id, keep: true }, take)
  const by = view.sort.flatMap((one) => { const field = table.fields.find((other) => other.id === one.field); return field ? [{ of: rankOf(box, table, field), down: one.down ? -1 : 1, empty: one.empty === 'first' ? -1 : 1 }] : [] })
  if (!by.length) return shown.sort((a, z) => a.order - z.order)
  // Each value is read once, not at every comparison. What is empty stands last whichever way it is sorted, unless the view says first.
  const words = sorter(), ranked = []
  for (const [n, row] of shown.entries()) {
    if (n % 100 === 0) yield
    ranked.push({ row, ranks: by.map((one) => one.of(row)) })
  }
  ranked.sort((a, z) => {
    for (let n = 0; n < by.length; n++) {
      const x = a.ranks[n]!, y = z.ranks[n]!, { down, empty: last } = by[n]!
      if (x === null || y === null) { if (x !== y) return x === null ? last : -last; continue }
      const off = x[0] !== y[0] ? x[0] - y[0] : typeof x[1] === 'number' && typeof y[1] === 'number' ? x[1] - y[1] : words.compare(String(x[1]), String(y[1]))
      if (off) return off * down
    }
    return a.row.order - z.row.order
  })
  return ranked.map((one) => one.row)
}
export interface Group { id: string; label: string; choice?: Choice; person?: string; rows: Row[]; /** What a row made in it starts with. */ start?: unknown }
export function groupsOf(box: Box, table: Table, field: Field | undefined, rows: Row[], none: string, keepEmpty = true): Group[] {
  if (!field) return [{ id: '', label: '', rows }]
  const by = new Map<string, Row[]>(), left: Row[] = [], keyed = !['choice', 'choices', 'person', 'link', 'check'].includes(field.type), starts = new Map<string, unknown>()
  for (const row of rows) {
    const value = keyed ? read(box, table, row, field) : row.values[field.id], keys = empty(value) ? [] : !keyed ? list(value) : [field.type === 'date' ? String(value).slice(0, 7) : say(box, table, row, field)]
    if (!keys.length) { left.push(row); continue }
    for (const key of new Set(keys)) { const some = by.get(key); if (some) some.push(row); else { by.set(key, [row]); starts.set(key, value) } }
  }
  const options: Omit<Group, 'rows'>[] = field.type === 'person' ? box.all('person').map((one) => ({ id: one.id, label: one.name, person: one.id })) : field.type === 'check' ? [{ id: 'true', label: '✓', start: true }] : field.type === 'choice' || field.type === 'choices' ? (field.options ?? []).map((choice) => ({ id: choice.id, label: choice.label, choice })) : field.type === 'link' ? [...by.keys()].map((id) => ({ id, label: rowName(box, id) })) : field.type === 'date' ? [...by.keys()].sort().map((id) => ({ id, label: monthWords(id), start: dayKey(Date.now()).startsWith(id) ? dayKey(Date.now()) : `${id}-01` })) : [...by.keys()].map((id) => ({ id, label: id, start: starts.get(id) })).sort((a, z) => (typeof a.start === 'number' && typeof z.start === 'number' ? a.start - z.start : sorter().compare(a.label, z.label)))
  const groups = options.map((one) => ({ ...one, rows: by.get(one.id) ?? [] })), known = new Set(options.map((one) => one.id))
  // A choice or a person that is not there any more: its rows are not lost with it.
  for (const [id, some] of by) if (!known.has(id)) left.push(...some.filter((row) => list(row.values[field.id]).every((one) => !known.has(one))))
  return [...groups.filter((one) => one.rows.length || (keepEmpty && field.type === 'choice')), ...(left.length ? [{ id: '', label: none, rows: [...new Set(left)] }] : [])]
}
const monthWords = (key: string) => dateFormat(intlLocale(getLocale()), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(`${key}-01`))
/** The colour a row takes: that of the first rule it answers to. */
export const tintOf = (box: Box, table: Table, view: View, row: Row): Tone | undefined => view.tints?.find((one) => one.tests.length && fits(box, table, row, one.tests, one.any))?.tone
/** The fields a view shows, in its order. The first field always leads. */
export function fieldsIn(table: Table, view: View): Field[] {
  const at = new Map((view.order ?? []).map((id, n) => [id, n])), [first, ...rest] = table.fields
  return first ? [first, ...rest.map((field, n) => ({ field, n: at.get(field.id) ?? 100 + n })).sort((a, z) => a.n - z.n).map((one) => one.field).filter((field) => !view.hidden.includes(field.id))] : []
}
/** The views somebody has of a table: everybody's, and those that are only theirs. */
export const viewsOf = (table: Table, me: string): View[] => table.views.filter((one) => !one.own || one.own === me)

export const makeRow = (box: Box, table: Table, values: Record<string, unknown> = {}): Row => makeRows(box, table, [values])[0]!
/** Many at once: the last place is looked up one time. */
export function makeRows(box: Box, table: Table, all: Record<string, unknown>[], id?: string): Row[] {
  const further = (most: number, one: Row) => (one.table === table.id && one.order > most ? one.order : most)
  const kept = inBites(box, `last place in ${table.id}`, function* (): Bites<number> { let most = 0; yield* throughAll(box, 'row', { table: table.id, kept: true }, (one) => { most = further(most, one) }); return most }, true)
  const now = Date.now(), last = [...box.changed?.('row').values() ?? []].reduce((most, one) => (one ? further(most, one) : most), kept), first = doneOf(table)?.field ?? table.fields.find((one) => one.type === 'choice')
  return box.together(() => all.map((values, n) => box.put('row', { id: id ?? newId(), table: table.id, order: last + 1 + n, values: { ...(first?.options?.[0] && !(first.id in values) ? { [first.id]: first.options[0].id } : {}), ...values }, by: box.me, at: now, made: now })))
}
export const setValue = (box: Box, row: Row, field: string, value: unknown) => { const now = box.one('row', row.id) ?? row; setValues(box, now, { ...now.values, [field]: value }) }
/** The next one of a row that comes back is named after the first and its day: two who finish it at once, or one twice, make one. */
export const nextId = (row: string, day: string) => `${row.replace(/\.\d{4}-\d{2}-\d{2}$/, '')}.${day}`
/** All of a row's values. Whoever is given the row by it hears of it. */
export function setValues(box: Box, row: Row, values: Row['values']) {
  const tell = givenTo(box, [[box.one('row', row.id) ?? row, values]])
  if (!tell) return putValues(box, row, values)
  box.together(() => { putValues(box, row, values); tell() })
}
/** Finished, one that comes back (`Row.again`) stands there again for its next day, today at the earliest (`tables/comes.ts`). */
function putValues(box: Box, row: Row, values: Row['values']) {
  const table = box.one('table', row.table), done = table && doneOf(table), again = row.again, over = !!again && !!done && row.values[done.field.id] !== done.done.id && values[done.field.id] === done.done.id
  if (!over) return void box.patch('row', row.id, { values, at: Date.now(), by: box.me })
  const days = table.fields.filter((one) => one.type === 'date'), date = days.find((one) => one.due) ?? days.find((one) => one.hour) ?? days.at(-1), was = String((date && values[date.id]) || again.start).slice(0, 10), today = dayIn(Date.now(), getRegion().timeZone ?? ''), day = nextDay(again, was, today), held = day && heldNext(row.notBefore, was, day)
  box.together(() => { box.patch('row', row.id, { values, at: Date.now(), by: box.me, again: undefined }); if (day && date && !box.one('row', nextId(row.id, day))) box.patch('row', makeRows(box, table, [{ ...values, ...Object.fromEntries(days.filter((one) => one.hour && String(values[one.id] ?? '').slice(0, 10) === was).map((one) => [one.id, onDay(values[one.id], day)])), [date.id]: onDay(values[date.id], day), [done.field.id]: done.field.options?.[0]?.id }], nextId(row.id, day))[0]!.id, { again, ...(held ? { notBefore: held } : {}), ...(row.body ? { body: row.body } : {}) }) })
}
/** Many rows at one time. `finish`: a row this completes may come round again, as it does when it is done by hand. */
export const setMany = (box: Box, all: Map<string, Row['values']>, finish = true) => box.together(() => { const now = Date.now(), tell = givenTo(box, [...all].flatMap(([id, values]) => { const row = box.one('row', id); return row ? [[row, values] as const] : [] })); for (const [id, values] of all) { const row = box.one('row', id); if (!row) continue; if (row.again && finish) putValues(box, row, values); else if (!sameValues(row.values, values)) box.patch('row', id, { values, at: now, by: box.me }) } tell?.() })
const sameValues = (was: Row['values'], now: Row['values']) => { const keys = Object.keys(now); return keys.length === Object.keys(was).length && keys.every((key) => was[key] === now[key]) }
/** The values a new row starts with so it stays in the view it was made in. */
export const startOf = (view: View): Record<string, unknown> => Object.fromEntries(view.tests.flatMap((test) => (test.is === 'is' && !empty(test.value) ? [[test.field, Array.isArray(test.value) ? test.value[0] : test.value]] : [])))
const exact = (text: string) => text.normalize('NFC').trim().toLowerCase()
/** The one meant by some words: written just so, marks and all ("Hoá" is not "Hoa"); else the only one that reads the same without them. */
export const meant = <T,>(all: T[], name: (one: T) => string, text: string): T | undefined => { const said = exact(text), just = all.find((one) => exact(name(one)) === said); if (just) return just; const near = all.filter((one) => fold(name(one)) === fold(text.trim())); return near.length === 1 ? near[0] : undefined }
export type DayOrder = 'dmy' | 'mdy'
const NUMBERS = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/
/** "26" is 2026, "87" is 1987. */
const yearOf = (said: string) => { const n = Number(said); return said.length > 2 ? n : n + (n > (new Date().getFullYear() + 20) % 100 ? 1900 : 2000) }
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** 12/23/2026 can only be the month first. One such day settles a whole column; none, and it is day first unless this reader is American. */
export function orderOf(all: string[]): DayOrder {
  for (const one of all) { const found = NUMBERS.exec(one.trim()); if (found && Number(found[1]) > 12) return 'dmy'; if (found && Number(found[2]) > 12) return 'mdy' }
  return typeof navigator !== 'undefined' && navigator.language === 'en-US' && getLocale() === 'en' ? 'mdy' : 'dmy'
}
/** A day that exists: the 31st of February is nothing. */
const dayOf = (year: number, month: number, date: number) => { const day = new Date(year, month - 1, date); return day.getMonth() === month - 1 && day.getDate() === date ? dayKey(day.getTime()) : undefined }
const HOURS = /(?:^|[\sT,])(\d{1,2})(?:[:h.](\d{2}))?(?::\d{2}(?:\.\d+)?)?\s*(am|pm|h)?(?:Z|[+-]\d{2}:?\d{2})?$/i
/** A day with its hour behind it: "14:30", "2:30 pm", "9h". Without an hour it is the day alone. */
export function readHour(text: string, order: DayOrder = 'dmy'): string | undefined {
  const said = text.trim(), found = HOURS.exec(said), rest = found ? said.slice(0, found.index).trim().replace(/,$/, '') : said, day = readDay(rest || said, order)
  if (!found || !rest || !day || (!found[2] && !found[3])) return readDay(said, order)
  const half = /am|pm/i.test(found[3] ?? ''), h = (half ? Number(found[1]) % 12 : Number(found[1])) + (/pm/i.test(found[3] ?? '') ? 12 : 0), m = Number(found[2] ?? 0)
  return h < 24 && m < 60 ? `${day}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` : undefined
}
export function readDay(text: string, order = orderOf([text])): string | undefined {
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(text), found = NUMBERS.exec(text)
  if (iso) return dayOf(Number(iso[1]), Number(iso[2]), Number(iso[3]))
  if (found) return order === 'mdy' ? dayOf(yearOf(found[3]!), Number(found[1]), Number(found[2])) : dayOf(yearOf(found[3]!), Number(found[2]), Number(found[1]))
  // The month in words, English or Vietnamese, before the day or behind it. Without a year it is this one.
  const said = fold(text).replace(/\b(ngay|nam|of)\b/g, ' ').replace(/^\s*(?:\p{L}+day|mon|tue|wed|thu|fri|sat|sun),?\s+/u, ''), viet = /^\s*(\d{1,2})\s+(?:thg|thang)\s*(\d{1,2})(?:[\s,]+(\d{4}))?\s*$/.exec(said), named = /^\s*(\d{1,2})(?:st|nd|rd|th)?[\s.-]+([a-z]{3,9})\.?(?:[\s,.-]+(\d{4}|\d{2}))?(?:\s.*)?$/.exec(said), first = /^\s*([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:[\s,]+(\d{4}))?(?:\s.*)?$/.exec(said), now = String(new Date().getFullYear())
  if (viet) return dayOf(Number(viet[3] ?? now), Number(viet[2]), Number(viet[1]))
  const word = named?.[2] ?? first?.[1], month = word ? MONTHS.indexOf(word.slice(0, 3)) + 1 : 0
  if (month) return dayOf(yearOf(named?.[3] ?? first?.[3] ?? now), month, Number(named?.[1] ?? first?.[2]))
  return undefined
}
/** Read typed or pasted words as a field's kind. What cannot be read is nothing, never a nought that looks like a figure. */
export function readAs(box: Box, field: Field, words: string, order?: DayOrder): unknown {
  const text = words.trim()
  if (!text) return undefined
  const several = <T,>(all: T[], name: (one: T) => string, id: (one: T) => string) => text.split(',').flatMap((part) => { const one = meant(all, name, part); return one ? [id(one)] : [] })
  const added = field.type === 'number' && /^[+\-−–]/.test(text) && box.all('table').some((one) => stockOf(one)?.field === field.id) ? readAdded(text, readNumber) : undefined; if (added) return added
  if (['number', 'money', 'percent', 'rating'].includes(field.type)) { const n = readNumber(text); return Number.isFinite(n) ? n : undefined }
  if (field.type === 'check') return /^(yes|true|1|x|✓|có)$/i.test(text)
  if (field.type === 'date') return field.hour ? readHour(text, order) : readDay(text, order)
  if (field.type === 'choice') return meant(field.options ?? [], (one) => one.label, text)?.id
  if (field.type === 'choices') return several(field.options ?? [], (one) => one.label, (one) => one.id)
  if (field.type === 'person') return several(box.all('person'), (one) => one.name, (one) => one.id)
  if (field.type === 'link') return several(box.all('row').filter((one) => one.table === field.to && !one.bin), (one) => rowName(box, one.id), (one) => one.id)
  return text
}
