// origin: siso build. What stands in words and came out of somewhere else: a sentence a rule filled in, a live value in a page. The words say
// where they came from, and whoever does not see that place gets the words without it. Pure, and asked by `server/sight.ts` alone.
import { same } from '../base/merge.ts'
import type { Doc, Job, Kind, Kinds, Row, Took, Turn } from '../base/model.ts'

type Any = Kinds[Kind]
/** Whether somebody sees one column of one row, and one other thing. */
export interface Eyes { cell(table: string, row: string, field: string): boolean; thing(of: Kind, id: string): boolean; /** What stands there instead. */ words: string }

// ---- what a rule filled in

export const tookOf = (item: Any): Took | undefined => (item as { took?: Took }).took
/** "table/row/field", or "bill/id" for a thing that is no row. */
const comes = (eyes: Eyes, { from }: Took) => from.every((one) => { const [a, b, c] = one.split('/') as [string, string, string?]; return c === undefined ? eyes.thing(a as Kind, b) : eyes.cell(a, b, c) })
/** `some` of an item without the words a rule brought from where they do not look. */
function untold<T>(of: Kind, took: Took, some: T, eyes: Eyes): T {
  const { took: _took, ...left } = some as { took?: Took }, out = left as Record<string, unknown>, mine = (one: unknown) => (one === took.words ? eyes.words : one)
  if (of === 'message' || of === 'notice' || of === 'turn') { if ('words' in out) out.words = eyes.words; if (out.ready) out.ready = { ...(out.ready as Turn['ready'])!, blanks: [] } }
  else if (of === 'row') { if (out.values) out.values = Object.fromEntries(Object.entries(out.values as Row['values']).map(([key, value]) => [key, mine(value)])) }
  else if (of === 'job') { delete out.outside; if ('title' in out) out.title = eyes.words; if (out.lines) out.lines = (out.lines as Job['lines']).map((one) => (one.words === took.words ? { ...one, words: eyes.words } : one)) }
  else if ('title' in out) out.title = mine(out.title)
  return out as T
}

// ---- live values in what somebody wrote (base/facts.ts)

const FACT = /^row\/([^/]+)\/([^=\]]+)=([^\]]*)$/, IN_WORDS = /@\[fact:(row\/[^\]]*)\]/g, NOTED = new WeakMap<object, boolean>()
const notes = (item: unknown): boolean => { if (!item || typeof item !== 'object') return false; let has = NOTED.get(item); if (has === undefined) { const text = JSON.stringify(item); NOTED.set(item, has = text.includes('"fact"') || text.includes('@[fact:row/')) } return has }
/** Every live value of a row in a thing, each put through `turn`. The same thing back when none of them changed. */
function eachFact<T>(one: T, turn: (id: string) => string): T {
  if (typeof one === 'string') return (one.includes('@[fact:row/') ? one.replace(IN_WORDS, (_, id: string) => `@[fact:${turn(id)}]`) : one) as T
  if (!one || typeof one !== 'object') return one
  if (Array.isArray(one)) { const next = one.map((each) => eachFact(each, turn)); return next.some((each, n) => each !== one[n]) ? (next as T) : one }
  const { of, id } = one as { of?: unknown; id?: unknown }
  if (of === 'fact' && typeof id === 'string') { const next = turn(id); return next === id ? one : { ...one, id: next } }
  let changed = false; const next = Object.fromEntries(Object.entries(one).map(([key, value]) => { const each = eachFact(value, turn); changed ||= each !== value; return [key, each] }))
  return changed ? (next as T) : one
}
const unsaid = (eyes: Eyes, rowsTable: (row: string) => string | undefined) => (id: string) => { const [, row, field, was] = FACT.exec(id) ?? []; if (!row || !was) return id; const at = plain(row), table = rowsTable(at); return table !== undefined && eyes.cell(table, at, plain(field!)) ? id : `row/${row}/${field}=` }
const plain = (one: string) => { try { return decodeURIComponent(one) } catch { return one } }
/** Does a page say something in a live value that is not for them? */
export const saysMore = (item: unknown, eyes: Eyes, rowsTable: (row: string) => string | undefined): boolean => notes(item) && eachFact(item, unsaid(eyes, rowsTable)) !== item

/** `some` of an item, without what came in it from places somebody does not see. */
export function without<T>(of: Kind, item: Any, some: T, eyes: Eyes, rowsTable: (row: string) => string | undefined, took = tookOf(item)): T {
  let out = took && !comes(eyes, took) ? untold(of, took, some, eyes) : some
  if (notes(out)) out = eachFact(out, unsaid(eyes, rowsTable))
  // The address of a page shows all of it to whoever has it.
  if (of === 'doc' && (out as Partial<Doc>).web && saysMore(item, eyes, rowsTable)) out = { ...out, web: { ...(out as Partial<Doc>).web!, key: '' } }
  return out
}
/** Somebody who could not read a live value wrote on around it: it stays what it was. */
export function kept<T extends Any>(was: Any, now: T): T {
  if (!notes(was) || !notes(now)) return now
  const had = new Map<string, string>(); eachFact(was, (id) => { had.set(id.slice(0, id.indexOf('=') + 1), id); return id })
  return eachFact(now, (id) => (id.endsWith('=') ? had.get(id) ?? id : id))
}
/** What the server alone writes on a thing stays as it is, whoever changes the rest. */
export function stays<T extends Any>(was: Any, now: T, key: 'took' | 'cell'): T {
  const had = (was as unknown as Record<string, unknown>)[key]
  if (same(had, (now as unknown as Record<string, unknown>)[key])) return now
  const { [key]: _gone, ...left } = now as unknown as Record<string, unknown>
  return (had === undefined ? left : { ...left, [key]: had }) as unknown as T
}
