// origin: a partner's way of writing in batches, set on the box. Which products have no words yet, and how far a batch is: read from the box, nothing kept twice.
import type { Box } from '../../base/box.ts'
import type { Copy, Field, Job, Row, Table } from '../../base/model.ts'
import type { Good } from '../../till/goods.ts'
import { check, factText, passes, runs, type Found } from './check.ts'

type Look = Pick<Box, 'one' | 'all'>
/** Where the words and the facts of a product stand. */
export interface Place { row: Row; table: Table; words?: Field; facts: Field[]; name: string }
const blank = (value: unknown) => value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)
export function placeOf(box: Look, id: string): Place | undefined {
  const row = box.one('row', id), table = row && box.one('table', row.table), sell = table?.sell; if (!row || !table || !sell || row.bin) return
  const words = table.fields.find((one) => one.id === sell.words), facts = (sell.facts ?? []).flatMap((id) => table.fields.find((one) => one.id === id) ?? [])
  return words || facts.length ? { row, table, facts, name: String(row.values[table.fields[0]!.id] ?? '').trim(), ...(words ? { words } : {}) } : undefined
}
export const lacksOf = ({ row, words, facts }: Place): Field[] => [...(words ? [words] : []), ...facts].filter((one) => blank(row.values[one.id]))
export interface Todo { good: Good; lacks: Field[]; /** Somebody writes it already. */ with?: Copy }
export function toWrite(box: Look, goods: readonly Good[], first: readonly string[] = []): Todo[] {
  const open = new Map(box.all('copy').filter((one) => !one.channel && (one.state === 'todo' || one.state === 'asks')).map((one) => [one.good, one])), place = new Map(first.map((id, n) => [id, n]))
  return goods.flatMap((good): Todo[] => { const at = placeOf(box, good.id), lacks = at ? lacksOf(at) : [], mine = open.get(good.id); return !at || !lacks.length || mine?.state === 'asks' ? [] : [{ good, lacks, ...(mine ? { with: mine } : {}) }] })
    .sort((a, b) => Number(!!a.with) - Number(!!b.with) || (place.get(a.good.id) ?? 1e9) - (place.get(b.good.id) ?? 1e9) || a.good.name.localeCompare(b.good.name))
}
export interface Other { id: string; name: string; /** One product in several colours or sizes says the same of itself. */ family?: string; runs: Set<string> }
const familyOf = ({ row, table }: Place): string | undefined => { const value = table.sell?.family ? row.values[table.sell.family] : undefined; return value ? `${table.id} ${String(value)}` : undefined }
/** The words of everything that is sold, cut into runs once: a new text is held against them. */
export function othersOf(box: Look, goods: readonly Good[]): Other[] {
  const fixed = box.one('house', 'house')?.copyRules?.fixedLines
  return goods.flatMap(({ id, name }) => { const at = placeOf(box, id), text = at?.words ? factText(at.words, at.row.values[at.words.id]) : ''; const family = at && familyOf(at); return text ? [{ id, name, ...(family ? { family } : {}), runs: runs(text, fixed) }] : [] })
}
export function foundIn(box: Look, one: Pick<Copy, 'good' | 'words' | 'facts' | 'seo'>, others: readonly Other[] = []): Found[] {
  const at = placeOf(box, one.good), family = at && familyOf(at), rules = box.one('house', 'house')?.copyRules
  return at ? check(one, { table: at.table, row: at.row, others: others.filter((each) => each.id !== one.good && (!family || each.family !== family)), ...(rules ? { rules } : {}) }) : []
}

export type BatchState = 'waits' | 'writing' | 'check' | 'done' | 'stopped'
export interface Batch { id: string; name: string; by: string; at: number; copies: Copy[]; job?: Job; state: BatchState; /** Written, and nothing stops it; or already said yes to. */ passed: number; fix: number }
export function batchesOf(box: Look, others: readonly Other[] = []): Batch[] {
  const by = new Map<string, Copy[]>(); for (const one of box.all('copy')) if (one.batch) by.set(one.batch, [...(by.get(one.batch) ?? []), one])
  return [...by].map(([id, copies]): Batch => {
    const job = copies.map((one) => one.job && box.one('job', one.job)).find((one): one is Job => !!one), many = (state: Copy['state']) => copies.filter((one) => one.state === state).length, asks = copies.filter((one) => one.state === 'asks'), clean = asks.filter((one) => passes(foundIn(box, one, others))).length
    const state: BatchState = many('todo') + many('no') ? (job?.state === 'stopped' || job?.state === 'done' ? 'stopped' : job?.state === 'running' || copies.length > many('todo') + many('no') ? 'writing' : 'waits') : asks.length ? 'check' : 'done'
    return { id, name: copies[0]!.called ?? '', by: copies[0]!.by, at: Math.min(...copies.map((one) => one.at)), copies, state, passed: many('yes') + clean, fix: many('no') + asks.length - clean, ...(job ? { job } : {}) }
  }).sort((a, b) => b.at - a.at)
}

/** Only work reviewed personally counts towards a finished queue. */
export function reviewedCopy(box: Look, person: string) {
  return box.all('copy').some(one => !one.channel && one.said?.by === person)
}
