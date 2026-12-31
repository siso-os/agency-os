import { hiddenFigure, POSITION } from '../agents/figures.ts'
// origin: siso build. How an agent speaks of things: by the name on the page, or by an address like row/abc. A name that fits several
// is never guessed at, and what is wrong is answered with what would have been right.
import { theirs } from '../base/theirs.ts'
import type { Box } from '../base/box.ts'
import { throughAll, throughFound, TooMuch, worked, type Bites } from '../base/bites.ts'
import { nameOf, rowName } from '../base/links.ts'
import { KINDS, type Field, type Kind, type Kinds, type Person, type Row, type Table, type Test } from '../base/model.ts'
import { fold } from '../base/words.ts'
import { fixed, dayKey, empty, list, read, readAs } from '../fields/values.ts'
import { roomName } from '../talk/rooms.ts'
import { daysOn } from '../time/hours.ts'

/** Said to the agent as it stands: what is wrong, and what to say instead. */
export class Wrong extends Error {}
/** Said to whoever asked, in plain words. Anything else is a fault of ours. */
export const saysNo = (error: unknown): error is Error => error instanceof Wrong || error instanceof TooMuch
const SAME: Record<string, Kind> = { page: 'doc', event: 'day', invoice: 'bill', checklist: 'list', automation: 'rule', task: 'row', whiteboard: 'board', customer: 'thread' }
/** "row/abc" is ['row', 'abc']. */
export function addressOf(said: string): [Kind, string] | null { const found = /^#?\/?([a-z]+)\/(.+)$/.exec(said.trim()); const of = found && (SAME[found[1]!] ?? found[1]); return of && (KINDS as readonly string[]).includes(of) ? [of as Kind, found![2]!] : null }
export const people = (box: Box) => new Map(box.all('person').map((one) => [one.id, one]))
/** What a thing is called, whatever kind it is. */
export function called(box: Box, of: Kind, id: string): string {
  if (of === 'row') return rowName(box, id)
  if (of === 'room') { const room = box.one('room', id); return room ? roomName(room, box.me, people(box)) : '' }
  if (of === 'round') { const round = box.one('round', id); return box.one('list', round?.list ?? id.split('.')[0])?.name ?? '' }
  if (of === 'order') { const order = box.one('order', id); return order ? [order.who, order.number].filter(Boolean).join(' ') : '' }
  if (of === 'bill') { const bill = box.one('bill', id); return bill ? [bill.who, bill.number].filter(Boolean).join(' ') : '' }
  if (of === 'make') return box.one('make', id)?.number ?? ''
  if (of === 'thread') return box.one('thread', id)?.who.name ?? ''
  if (of === 'card') return nameOf(box)('card', id)
  const one = box.one(of, id) as { name?: string; title?: string } | undefined
  return one?.name ?? one?.title ?? ''
}
/** One thing out of many: its address, its name, or the only one whose name holds the words. */
export function pick<T extends { id: string }>(all: T[], name: (one: T) => string, said: unknown, what: string, of: Kind): T {
  const words = String(said ?? '').trim().replace(/^[#@]/, ''), at = addressOf(words)
  const say = (some: T[]) => some.slice(0, 12).map((one) => `${name(one) || 'no name'} (${of}/${one.id})`).join(', ') + (some.length > 12 ? ` and ${some.length - 12} more` : '')
  if (!words) throw new Wrong(`Say which ${what}${all.length ? `: ${say(all)}` : ''}.`)
  if (at && at[0] === of) { const one = all.find((other) => other.id === at[1]); if (one) return one; throw new Wrong(`There is no ${words}. It may have been taken away.`) }
  const key = fold(words), just = all.find((one) => one.id === words), same = all.filter((one) => fold(name(one)) === key), near = same.length ? same : all.filter((one) => fold(name(one)).includes(key))
  if (just) return just
  if (near.length === 1) return near[0]!
  throw new Wrong(near.length ? `“${words}” could be ${say(near)}. Say which by its address.` : `There is no ${what} called “${words}”.${all.length ? ` There ${all.length === 1 ? 'is' : 'are'} ${say(all)}.` : ''}`)
}
export const tables = (box: Box) => [...box.all('table')].sort((a, z) => a.order - z.order)
export const tableBy = (box: Box, said: unknown): Table => pick(tables(box), (one) => one.name, said, 'table', 'table')
export function personBy(box: Box, said: unknown): Person { return /^(me|myself|self)$/i.test(String(said).trim()) ? box.one('person', box.me)! : pick(box.all('person').filter((one) => !one.left || addressOf(String(said).trim())?.[1] === one.id), (one) => one.name, said, 'person', 'person') }
export function rowBy(box: Box, said: unknown, table?: Table): Row {
  const at = addressOf(String(said ?? '')), one = at?.[0] === 'row' ? box.one('row', at[1]) : undefined
  if (one && !one.bin && (!table || one.table === table.id)) return one
  const same = table && namedIn(box, table, String(said ?? '')); if (same?.length === 1 && !box.one('row', String(said).trim())) return box.one('row', same[0])!
  return box.one('row', pick(namesIn(box, table), (row) => row.name, said, table?.one || 'row', 'row').id)!
}
/** What the rows of a table are called, or all rows. Only that is held of them. */
interface Named { id: string; name: string }
function namesIn(box: Box, table?: Table): Named[] {
  const kept = namesKept(box, table), over = box.changed('row'); if (!over.size) return kept
  // What was made or named in this very question comes over what was read for it.
  const old = new Set(kept.map((one) => one.id)), now = (id: string): Named | [] => { const row = over.get(id); return row && !row.bin && (!table || row.table === table.id) ? { id, name: rowName(box, id) } : [] }
  return [...kept.flatMap((one) => (over.has(one.id) ? now(one.id) : one)), ...[...over.keys()].flatMap((id) => (old.has(id) ? [] : now(id)))]
}
const byName = new WeakMap<readonly Named[], Map<string, string[]>>()
/** Those of a table that are called exactly this. */
export function namedIn(box: Box, table: Table, name: string): string[] {
  const kept = namesKept(box, table), key = fold(name.trim()), over = box.changed('row')
  let all = byName.get(kept); if (!all) { byName.set(kept, (all = new Map())); for (const one of kept) { const as = fold(one.name), had = all.get(as); if (had) had.push(one.id); else all.set(as, [one.id]) } }
  return [...(all.get(key) ?? []).filter((id) => !over.has(id)), ...[...over].flatMap(([id, row]) => (row && !row.bin && row.table === table.id && fold(rowName(box, id)) === key ? id : []))]
}
/** An order or an invoice by what it is called: whose it is and its number. The index of words says which can be meant. */
export function paperBy<K extends 'order' | 'bill'>(box: Box, of: K, said: unknown): Kinds[K] {
  const words = String(said ?? '').trim().replace(/^[#@]/, ''), at = addressOf(words), just = at ? (at[0] === of ? box.one(of, at[1]) : undefined) : words ? box.one(of, words) : undefined
  if (just) return just
  const read = (as: string, some?: readonly string[]) => worked(box, `${as} ${of}`, function* (): Bites<Named[]> {
    const out: Named[] = [], take = (one: Kinds[K]) => { out.push({ id: one.id, name: `${one.who} ${one.number}`.trim() }) }
    if (some) yield* throughFound(box, of, some, take); else yield* throughAll(box, of, {}, take)
    return box.looksUp(of) ? out.sort((a, z) => (a.id < z.id ? -1 : 1)) : out
  })
  const key = fold(words), found = words && at?.[0] !== of ? read(`called ${key}`, key.split(/\s+/)) : []
  return box.one(of, pick(at?.[0] === of || found.some((one) => fold(one.name).includes(key) && words) ? found : read('names of'), (one) => one.name, said, of, of).id)!
}
const namesKept = (box: Box, table?: Table) => worked(box, `names of rows ${table?.id ?? ''}`, function* (): Bites<{ id: string; name: string }[]> {
  const out: { id: string; name: string }[] = []
  yield* throughAll(box, 'row', table ? { table: table.id, kept: true } : { kept: true }, (row) => { if (!row.bin && (!table || row.table === table.id)) out.push({ id: row.id, name: rowName(box, row.id) }) })
  return out
}, true)
export function fieldBy(table: Table, said: string): Field {
  const key = fold(said.trim()), one = table.fields.find((field) => field.id === said || fold(field.name) === key)
  if (!one) throw new Wrong(`${table.name} has no “${said}”. It has ${table.fields.map((field) => field.name).join(', ')}.`)
  return one
}

/** Several in one line stand apart by commas, unless one of them is known by the whole of it: "Female, spayed". */
const several = (given: unknown, known: (one: string) => boolean = () => false) => (Array.isArray(given) ? given.map(String) : String(given).includes(',') && known(String(given).trim()) ? [String(given)] : String(given).split(',')).map((one) => one.trim()).filter(Boolean)
/** What an agent wrote for a field, as the field keeps it. Nothing (null or "") empties it. */
export function readValue(box: Box, table: Table, field: Field, given: unknown): unknown {
  if (given === null || given === undefined || given === '') return undefined
  const no = (why: string): never => { throw new Wrong(`${table.name}, ${field.name}: ${why}`) }
  switch (field.type) {
    case 'sum': case 'live': return no('it is worked out from the other fields and cannot be written.')
    case 'picture': case 'file': return no('files are put in by a person.')
    case 'person': return several(given).map((one) => personBy(box, one).id)
    case 'link': { const to = box.one('table', field.to); return to ? several(given, (whole) => namesIn(box, to).some((row) => fold(row.name) === fold(whole))).map((one) => rowBy(box, one, to).id) : no('the table it points at is gone.') }
    case 'choice': case 'choices': {
      const found = several(given, (whole) => !!field.options?.some((one) => fold(one.label) === fold(whole))).map((one) => { const id = readAs(box, { ...field, type: 'choice' }, one); return (id as string | undefined) ?? no(`“${one}” is not one of ${(field.options ?? []).map((choice) => choice.label).join(', ')}.`) })
      return field.type === 'choices' ? found : found.length === 1 ? found[0] : no('it takes one.')
    }
    case 'check': return typeof given === 'boolean' ? given : readAs(box, field, String(given))
    case 'date': { const said = String(given).trim().replace(/^(today|tomorrow)\b,?(?:\s+at\b)?/i, (day) => dayKey(daysOn(Date.now(), Number(!/^today/i.test(day))))); return readAs(box, field, said) ?? no(`“${given}” is not a day. Write it as ${field.hour ? '2026-12-24 14:30' : '2026-12-24'}.`) }
    case 'number': case 'money': case 'percent': case 'rating': return typeof given === 'number' && Number.isFinite(given) ? given : (readAs(box, field, String(given)) ?? no(`“${given}” is not a number.`))
    default: return String(given)
  }
}
/** A field's value as an agent reads it: days as 2026-12-24, figures bare, names in full. */
export function plain(box: Box, table: Table, row: Row, field: Field): string {
  if (hiddenFigure(box, table, field, row)) return POSITION
  const value = read(box, table, row, field)
  if (empty(value) && value !== 0) return field.type === 'check' ? 'no' : ''
  if (field.type === 'check') return 'yes'
  if (field.type === 'choice' || field.type === 'choices') return list(value).map((id) => field.options?.find((one) => one.id === id)?.label ?? '').filter(Boolean).join(', ')
  if (field.type === 'person') return list(value).map((id) => nameOf(box)('person', id)).join(', ')
  if (field.type === 'link') return list(value).map((id) => `${rowName(box, id)} (row/${id})`).join(', ')
  return Array.isArray(value) ? value.map(String).join(', ') : String(value)
}
/** The same, on one line when asked, and fenced when somebody outside wrote it. */
const WRITTEN = new Set<string>(['text', 'long', 'email', 'phone', 'url', 'address'])
export function readsAs(box: Box, table: Table, row: Row, field: Field, short?: (words: string) => string): string {
  const said = plain(box, table, row, field), one = short ? short(said) : said
  return row.outside && WRITTEN.has(field.type) ? theirs(one) : one
}
/** How a field is told to an agent: its name, and what may stand in it. */
export const fieldWords = (box: Box, field: Field) => `${field.name} (${field.type === 'choice' || field.type === 'choices' ? `${field.type === 'choices' ? 'any of' : 'one of'} ${(field.options ?? []).map((one) => one.label).join(', ')}` : field.type === 'link' ? `rows of ${box.one('table', field.to)?.name ?? '?'}` : fixed(field) ? 'worked out' : box.all('table').some((one) => one.stock?.field === field.id) ? 'number that minds itself: 12 is counted now, "+12 delivery" came in, "-3 broken" went out' : field.type === 'check' ? 'yes or no' : field.type === 'long' ? 'long text' : field.type === 'date' ? `day${field.hour ? ' and hour' : ''}${field.due ? ', the deadline' : ''}` : field.type})`
/** "Only such rows", as it is said: a field by its name, how, and a value the way a person writes it. */
export const testsOf = (box: Box, table: Table, given: unknown): Test[] => (Array.isArray(given) ? given : []).map((one) => { const { field, is, value } = one as { field: string; is: Test['is']; value?: unknown }, on = fieldBy(table, field)
  // Yes and no: "Paid is no" and "Paid is not yes" are the same rows, and with nothing said it is about yes.
  if (on.type === 'check' && (is === 'is' || is === 'not')) return { field: on.id, is: (value === undefined || !!readValue(box, table, on, value)) === (is === 'is') ? 'filled' as const : 'empty' as const }
  if (value === undefined && ['is', 'not', 'has', 'over', 'under'].includes(is)) throw new Wrong(`Say what ${on.name} ${is === 'not' ? 'is not' : is === 'has' ? 'has' : is === 'is' ? 'is' : `is ${is}`}, as value. Nothing in it at all is empty.`)
  return { field: on.id, is, ...(value === undefined || ['empty', 'filled', 'soon', 'late', 'mine', 'short'].includes(is) ? {} : { value: is === 'has' ? String(value) : on.type === 'sum' ? (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : value) : ['choice', 'choices', 'person', 'link'].includes(on.type) && Array.isArray(value) ? value.flatMap((each) => readValue(box, table, on, each) ?? []) : readValue(box, table, on, value) }) } })
