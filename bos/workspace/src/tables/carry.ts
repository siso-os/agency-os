// origin: siso build. One value on its way into a field of another kind: pasted, filled down, or because the field itself was
// changed. It says what cannot come along, so nobody finds out later.
import type { Box } from '../base/box.ts'
import { newId, type Choice, type Field, type Row, type Table } from '../base/model.ts'
import { TONES } from '../base/glyph-names.ts'
import { rowName } from '../base/links.ts'
import { isAmount, readNumber } from '../base/number.ts'
import { fold } from '../base/words.ts'
import { goOn } from './fill.ts'
import type { Cells } from './sheet.ts'
import { dayAt, empty, fixed, kindOf, list, makeRows, meant, num, optionOf, orderOf, read, readDay, say, setMany, type DayOrder } from '../fields/api.ts'

/** `whole`: nothing was lost on the way. */
export interface Carried { value: unknown; whole: boolean }
const LOST: Carried = { value: undefined, whole: false }, kept = (value: unknown): Carried => ({ value, whole: true })
const MOST = 100, WORDS: Field = { id: '', name: '', type: 'text' }
/** Choices that had to be made for what came in, by field. */
export type Made = Map<string, Choice[]>

/** The parts of a value that is a list: the names of people, rows, choices; else what is written, comma by comma. */
const partsOf = (box: Box, from: Field, value: unknown, words: string): string[] => (from.type === 'choice' || from.type === 'choices' ? list(value).flatMap((one) => optionOf(from, one)?.label ?? []) : from.type === 'person' ? list(value).flatMap((one) => box.one('person', one)?.name ?? []) : from.type === 'link' ? list(value).flatMap((one) => rowName(box, one) || []) : words.split(/[,\n]/).map((one) => one.trim()).filter(Boolean))
const longDay = (value: unknown) => { const at = dayAt(value); return Number.isNaN(at) ? '' : String(value).slice(0, 10) }

export function carry(box: Box, from: Field, to: Field, value: unknown, words: string, made: Made, order?: DayOrder): Carried {
  if (fixed(to)) return LOST
  if (empty(value) && value !== 0) return kept(undefined)
  if (from.id === to.id && from.type === to.type && from.to === to.to) return kept(value)
  const text = (from.type === 'date' ? longDay(value) : from.type === 'check' ? '✓' : ['number', 'percent', 'rating'].includes(from.type) || (from.type === 'money' && to.type !== 'text' && to.type !== 'long') ? String(value) : words).trim()
  switch (to.type) {
    case 'text': case 'long': return ['picture', 'file'].includes(from.type) ? LOST : kept(to.type === 'text' ? text.replace(/\s*\n\s*/g, ' ') : text)
    case 'number': case 'money': case 'percent': case 'rating': {
      const n = typeof value === 'number' || typeof value === 'boolean' ? Number(value) : from.type === 'date' || !(isAmount(text) || /^[-+]?[\d.,\s]*\d\s?\p{L}{1,8}\.?$/u.test(text)) ? NaN : readNumber(text)
      if (!Number.isFinite(n)) return LOST
      return to.type === 'rating' ? { value: Math.max(0, Math.min(5, Math.round(n))) || undefined, whole: n >= 0 && n <= 5 } : kept(n)
    }
    case 'date': { const day = ['number', 'money', 'percent', 'rating'].includes(from.type) ? undefined : readDay(text, order); return day ? kept(day) : LOST }
    case 'check': return typeof value === 'number' ? kept(value !== 0) : /^(yes|true|1|x|✓|☑|done|có|rồi|xong)$/i.test(text) ? kept(true) : /^(no|false|0|-|☐|không|chưa)$/i.test(text) ? kept(undefined) : LOST
    case 'choice': case 'choices': {
      if (from.type === 'picture' || from.type === 'file') return LOST
      const names = to.type === 'choices' || ['choices', 'person', 'link'].includes(from.type) ? partsOf(box, from, value, text) : [text], ids: string[] = []
      for (const name of to.type === 'choice' ? names.slice(0, 1) : names) {
        const more = made.get(to.id) ?? [], all = [...(to.options ?? []), ...more], one = meant(all, (choice) => choice.label, name)
        if (one) ids.push(one.id)
        else if (more.length < MOST && name.length <= 80) { const tone = from.options?.find((choice) => choice.label === name)?.tone, choice = { id: newId(), label: name, tone: tone ?? TONES[(all.length % 5) + 1]! }; made.set(to.id, [...more, choice]); ids.push(choice.id) }
      }
      const whole = ids.length === names.length
      return to.type === 'choice' ? { value: ids[0], whole } : { value: ids.length ? [...new Set(ids)] : undefined, whole }
    }
    case 'person': { if (from.type === 'person') return kept(value); const names = partsOf(box, from, value, text), ids = names.flatMap((name) => meant(box.all('person'), (one) => one.name, name)?.id ?? box.all('person').find((one) => one.email && fold(one.email) === fold(name))?.id ?? []); return ids.length ? { value: ids, whole: ids.length === names.length } : LOST }
    case 'link': { if (from.type === 'link' && from.to === to.to) return kept(value); const names = partsOf(box, from, value, text), by = rowsNamed(box, to.to), ids = names.flatMap((name) => by.get(fold(name)) ?? []); return ids.length ? { value: ids, whole: ids.length === names.length } : LOST }
    case 'email': return /^\S+@\S+\.\S+$/.test(text) ? kept(text) : LOST
    case 'url': return /^(https?:\/\/)?[^\s/]+\.[^\s]{2,}$/i.test(text) && !text.includes('@') ? kept(/^https?:/i.test(text) ? text : `https://${text}`) : LOST
    case 'phone': return /^[+\d][\d ()./-]{4,}$/.test(text) ? kept(text) : LOST
    case 'picture': case 'file': return from.type === to.type ? kept(value) : LOST
    default: return LOST
  }
}
const naming = new WeakMap<Row[], Map<string, Map<string, string[]>>>()
/** The rows of a table by what they are called. A name two rows share points at neither. */
function rowsNamed(box: Box, table = ''): Map<string, string[]> {
  const all = box.all('row')
  let by = naming.get(all); if (!by) naming.set(all, by = new Map())
  let found = by.get(table)
  if (!found) { by.set(table, found = new Map()); for (const row of all) if (row.table === table && !row.bin) { const name = fold(rowName(box, row.id)); if (name) found.set(name, found.has(name) ? [] : [row.id]) } }
  return found
}
/** The choices that were made, written into their fields. */
const keepMade = (box: Box, table: Table, made: Made) => { if (made.size) box.patch('table', table.id, { fields: (box.one('table', table.id) ?? table).fields.map((field) => { const more = made.get(field.id); return more ? { ...field, options: [...(field.options ?? []), ...more] } : field }) }) }

export interface Spread { top: number; left: number; end: number; right: number }
/** What came of it: the block that was written and how many cells could not be read. */
export interface Laid extends Spread { lost: number; added: number; /** The rows that were written, in that order. */ rows: string[] }

/** A row as it will be, with what it was: enough of them to judge a paste by. */
export interface PastedRow { row?: Row; values: Row['values']; /** The places in it that keep what they had, and why. */ left: Map<number, PasteIssue>; /** The places that get a value. */ put: Set<number> }
const SHOWN = 8
type Reason = 'outside' | 'fixed' | 'denied' | 'invalid' | 'repeated' | 'limit'
export interface PasteIssue { row: number; column: number; field?: Field; text: string; why: Reason }
export interface PasteRights { may: (row: Row | undefined, field: Field) => boolean; shape: boolean }
export type PastePlan = ReturnType<typeof planPaste>

/** Stage once. No row or choice reaches the box until the person accepts the plan. */
export function planPaste(box: Box, table: Table, fields: Field[], order: Row[], at: Spread, cells: string[][], ours: Cells | undefined, start: Record<string, unknown>, most = 20_000, rights?: PasteRights) {
  const size = cells.reduce((wide, line) => Math.max(wide, line.length), 0)
  const tall = at.end - at.top + 1, wide = at.right - at.left + 1
  const height = cells.length && tall % cells.length === 0 ? tall : cells.length
  const downs = Math.min(most, height), overs = size && wide % size === 0 ? wide : size
  const destinations = fields.slice(at.left, at.left + overs), right = at.left + destinations.length - 1
  const columns = destinations.map((field, n) => ({ field, source: n % size, name: ours?.fields[n % size]?.name }))
  const choices: Made = new Map(), dates = new Map<number, DayOrder>(), visited = new Set<string>()
  const changed = new Map<string, Row['values']>(), fresh: Row['values'][] = []
  const issues: PasteIssue[] = [], counts: Record<Reason, number> = { outside: 0, fixed: 0, denied: 0, invalid: 0, repeated: 0, limit: 0 }
  const stamp = box.edits, me = box.me
  let accepted = 0, lost = 0, used = false
  const shown: PastedRow[] = []
  const issue = (why: Reason, down: number, over: number, text: string, many = 1) => {
    lost += many
    counts[why] += many
    if (issues.length < 50) issues.push({ row: down + 1, column: over + 1, field: destinations[over], text, why })
  }
  for (let down = 0; down < height; down++) {
    const n = down % cells.length, line = cells[n]!
    if (down >= downs) { if (line.length) issue('limit', down, 0, line[0]!, line.length); continue }
    const row = order[at.top + down], repeated = row && visited.has(row.id)
    if (row) visited.add(row.id)
    const next = { ...(row ? row.values : start) }, before = accepted, put = new Set<number>(), had = issues.length
    for (let over = 0; over < destinations.length; over++) {
      const from = over % size, to = destinations[over]!, text = line[from]
      if (text === undefined) continue
      if (repeated) { issue('repeated', down, over, text); continue }
      if (fixed(to)) { issue('fixed', down, over, text); continue }
      if (rights && !rights.may(row, to)) { issue('denied', down, over, text); continue }
      if (to.type === 'date' && !dates.has(from)) dates.set(from, orderOf(cells.slice(0, downs).map(one => one[from] ?? '')))
      const source = ours?.fields[from] ?? WORDS, raw = ours?.rows[n]?.[from]
      const field = ours && ours.table !== table.id ? { ...source, id: '' } : source
      const prior = choices.get(to.id)
      const { value, whole } = carry(box, field, to, raw === undefined ? text : raw, text, choices, dates.get(from))
      const added = choices.get(to.id) !== prior
      // Never replace an existing value with a partial match or create choices for a skipped cell.
      if (!whole || (added && rights && !rights.shape)) {
        if (added) { if (prior) choices.set(to.id, prior); else choices.delete(to.id) }
        issue(whole ? 'denied' : 'invalid', down, over, text)
        continue
      }
      next[to.id] = value
      put.add(over)
      accepted++
    }
    if (line.length > destinations.length) issue('outside', down, destinations.length, line[destinations.length]!, line.length - destinations.length)
    if (shown.length < SHOWN && line.length) shown.push({ row, values: next, put, left: new Map(issues.slice(had).map((one) => [one.column - 1, one])) })
    if (accepted > before) { if (row) changed.set(row.id, next); else fresh.push(next) }
  }
  const extraRows = height - downs, extraColumns = Math.max(0, size - destinations.length)
  // A new choice is a new state or kind for everybody ("Hanoi" pasted into Stage): never made without a look.
  const options = [...choices.values()].reduce((n, list) => n + list.length, 0)
  const review = !!lost || !!options || !!extraRows || !!extraColumns || accepted > 100 || downs > 20
  const current = () => !used && !box.still && box.me === me && box.edits === stamp
  function apply(): Laid | undefined {
    if (!current()) return
    used = true
    return box.together(() => {
      keepMade(box, table, choices)
      setMany(box, changed)
      const made = fresh.length ? makeRows(box, box.one('table', table.id) ?? table, fresh) : []
      return { rows: [...changed.keys(), ...made.map(one => one.id)], top: at.top, left: at.left, end: at.top + downs - 1, right, lost, added: fresh.length }
    }, { separate: true })
  }
  /** The table with its new choices already in it, to draw the rows by. */
  const soon: Table = { ...table, fields: table.fields.map((field) => choices.has(field.id) ? { ...field, options: [...(field.options ?? []), ...choices.get(field.id)!] } : field) }
  const made = destinations.flatMap((field) => choices.get(field.id)?.map((one) => ({ field: field.name, label: one.label })) ?? [])
  return { shown, soon, made, columns, height, size, extraRows, extraColumns, most, counts, issues, lost, accepted, review, current, apply,
    updated: changed.size, added: fresh.length, options }
}

/** Immediate programmatic paste. Interactive pastes review the same plan first. */
export function lay(box: Box, table: Table, fields: Field[], order: Row[], at: Spread, cells: string[][], ours: Cells | undefined, start: Record<string, unknown>, most = 20_000): Laid {
  const plan = planPaste(box, table, fields, order, at, cells, ours, start, most)
  return plan.apply() ?? { ...at, rows: [], added: 0, lost: plan.accepted + plan.lost }
}
/** A block pulled further by its corner: down, up or to the side. */
export function pull(box: Box, table: Table, fields: Field[], order: Row[], from: Spread, to: Spread, same: boolean) {
  const changed = new Map<string, Row['values']>(), made: Made = new Map()
  const set = (row: Row, field: string, value: unknown) => changed.set(row.id, { ...(changed.get(row.id) ?? row.values), [field]: value })
  if (to.end > from.end || to.top < from.top) for (let n = from.left; n <= from.right; n++) {
    const field = fields[n]!, up = to.top < from.top, many = up ? from.top - to.top : to.end - from.end
    if (fixed(field)) continue
    goOn(order.slice(from.top, from.end + 1).map((row) => (field.type === 'number' ? read(box, table, row, field) : row.values[field.id])), many, up, same || ['choice', 'choices', 'person', 'link', 'check', 'rating', 'picture', 'file'].includes(field.type)).forEach((value, k) => { const row = order[up ? from.top - 1 - k : from.end + 1 + k]; if (row) set(row, field.id, value) })
  } else for (let n = from.top; n <= from.end; n++) {
    const row = order[n]!, back = to.left < from.left, seen = fields.slice(from.left, from.right + 1), figures = seen.every((one) => one.type === seen[0]!.type), values = goOn(seen.map((one) => read(box, table, row, one)), back ? from.left - to.left : to.right - from.right, back, same || !figures || seen.length < 2)
    values.forEach((value, k) => { const field = fields[back ? from.left - 1 - k : from.right + 1 + k], source = seen[back ? seen.length - 1 - (k % seen.length) : k % seen.length]!; if (!field || fixed(field)) return; const { value: next, whole } = carry(box, source, field, value, say(box, table, { ...row, values: { ...row.values, [source.id]: value } }, source), made); if (whole) set(row, field.id, next) })
  }
  box.together(() => { keepMade(box, table, made); setMany(box, changed) })
}

export interface Turned { field: Field; values: Map<string, unknown>; /** The first few, before beside after. */ seen: { id: string; name: string; was: unknown; words: string; now: unknown; whole: boolean }[]; many: number; lost: number }
/** What a field's values become when it is another kind. Nothing is written yet. */
export function turn(box: Box, table: Table, was: Field, now: Field): Turned {
  const rows = box.all('row').filter((row) => row.table === table.id), made: Made = new Map(), values = new Map<string, unknown>(), seen: Turned['seen'] = []
  let many = 0, lost = 0
  if (fixed(now)) return { field: now, values, seen, many, lost }
  const plain: Field = was.type === 'live' ? { ...was, type: was.live === 'hours' ? 'number' : 'money' } : was.type === 'sum' ? { ...was, type: ({ figure: was.currency ? 'money' : 'number', day: 'date', yes: 'check', words: 'text' } as const)[kindOf(box, table, was)] } : was
  const words = rows.map((row) => say(box, table, row, was)), order = now.type === 'date' ? orderOf(words) : undefined, bad: Turned['seen'] = []
  rows.forEach((row, n) => {
    const from = read(box, table, row, was)
    if (empty(from) && from !== 0) { values.set(row.id, undefined); return }
    const { value, whole } = carry(box, plain.type === was.type ? { ...plain, id: `${plain.id}-` } : plain, now, plain.type === 'number' ? num(from) : Array.isArray(from) && was.type === 'sum' ? words[n] : from, words[n]!, made, order)
    values.set(row.id, value); many += 1; if (!whole) lost += 1
    if (row.bin) return
    const one = { id: row.id, name: rowName(box, row.id), was: from, words: words[n]!, now: value, whole }
    if (!whole) { if (bad.length < 3) bad.push(one) } else if (seen.length < 5) seen.push(one)
  })
  const more = made.get(now.id)
  // Those that cannot come are shown too: they are what somebody has to know about.
  return { field: more ? { ...now, options: [...(now.options ?? []), ...more] } : now, values, seen: [...seen.slice(0, 5 - Math.min(2, bad.length)), ...bad].slice(0, 5), many, lost }
}
/** Which filters, sorts and groups still make sense for the new kind. */
export function keepTurned(box: Box, table: Table, was: Field, turned: Turned) {
  const { field, values } = turned, now = box.one('table', table.id) ?? table, groups = ['choice', 'choices', 'person', 'link', 'check'].includes(field.type), ids = new Set(field.options?.map((one) => one.id)), stays = (test: { field: string; is: string; value?: unknown }) => test.field !== was.id || test.is === 'empty' || test.is === 'filled' || (field.type.startsWith('choice') && was.type.startsWith('choice') && list(test.value).every((one) => ids.has(one)))
  box.together(() => {
    box.patch('table', table.id, { fields: now.fields.map((one) => (one.id === was.id ? field : one)), views: now.views.map((view) => ({ ...view, tests: view.tests.filter(stays), ...(view.tints ? { tints: view.tints.map((tint) => ({ ...tint, tests: tint.tests.filter(stays) })).filter((tint) => tint.tests.length) } : {}), ...(!groups && view.group === was.id ? { group: view.within?.[0], within: view.within?.slice(1) } : !groups && view.within?.includes(was.id) ? { within: view.within.filter((one) => one !== was.id) } : {}) })) })
    // A field that is worked out keeps nothing of its own: what stood in the rows stays there, out of sight.
    if (!fixed(field)) setMany(box, new Map(box.all('row').flatMap((row) => (values.has(row.id) ? [[row.id, { ...row.values, [field.id]: values.get(row.id) }] as const] : []))), false)
  })
}
