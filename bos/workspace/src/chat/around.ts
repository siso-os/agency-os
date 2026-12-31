// origin: siso build. What the helper beside a page is told of it: the page, the rows somebody ticked, and what the filters say. Each is one line
// a person can read and take away; what they took away is told to nobody. Pure.
import type { Box } from '../base/box.ts'
import { nameOf, rowName } from '../base/links.ts'
import type { Row, Table, View } from '../base/model.ts'
import { pageName } from '../base/title.ts'
import { textOf } from '../docs/door.ts'
import { plain } from '../hands/names.ts'
import { rowsOf, viewsOf } from '../fields/values.ts'

type Test = View['tests'][number]
export interface Near { id: string; is: 'page' | 'picked' | 'filter'; words: string }
export interface Picked { table: string; ids: ReadonlySet<string> }
/** What goes along with a question: `found` stands before everything that was looked for, `rows` are the ones on the page. */
export interface Told { found: { title: string; words: string; href: string }[]; rows: Set<string> }
/** So many rows, and so many letters: a page is a hint, and no copy of the house. */
export const MOST_ROWS = 40, MOST_WORDS = 6_000

const here = (box: Box, path: string[]): { table: Table; view?: View; row?: Row } | undefined => {
  const table = path[0] === 'tables' ? box.one('table', path[1]) : undefined; if (!table) return undefined
  if (path[2] === 'row') return { table, row: box.one('row', path[3]) }
  const views = viewsOf(table, box.me); return { table, view: views.find((one) => one.id === path[2]) ?? views[0] }
}
const valueOf = (box: Box, table: Table, test: Test) => { const field = table.fields.find((one) => one.id === test.field); return [test.value].flat().filter((one) => one !== undefined && one !== '').map((one) => field?.options?.find((each) => each.id === one)?.label ?? box.one('person', String(one))?.name ?? String(one)).join(', ') }
const idOf = (test: Test) => `filter ${test.field} ${test.is}`
/** `says`: how a filter is called ("is", "is not"). `label`: what the place is called where the page has no name of its own. */
export function nearOf(box: Box, path: string[], label: string, picked: Picked | undefined, says: { picked: (n: number) => string; filter: (test: Test, date: boolean) => string }): Near[] {
  const at = here(box, path), name = pageName(box, path, label); if (!name) return []
  const ids = at && !at.row && picked?.table === at.table.id ? [...picked.ids].filter((id) => box.one('row', id)) : []
  return [{ id: 'page', is: 'page', words: name }, ...(ids.length ? [{ id: 'picked', is: 'picked' as const, words: ids.length === 1 ? rowName(box, ids[0]!) || says.picked(1) : says.picked(ids.length) }] : []), ...(at?.view?.tests ?? []).flatMap((test): Near[] => { const field = at!.table.fields.find((one) => one.id === test.field); return field ? [{ id: idOf(test), is: 'filter', words: [field.name, says.filter(test, field.type === 'date'), valueOf(box, at!.table, test)].filter(Boolean).join(' ') }] : [] })]
}
const lineOf = (box: Box, table: Table, row: Row) => table.fields.map((field) => { const value = plain(box, table, row, field); return value ? `${field.name}: ${value}` : '' }).filter(Boolean).join(' · ')
/** Without the page nothing is told. Without the ticks it is every row of the view, without a filter also those it hides. */
export function toldOf(box: Box, path: string[], all: Near[], gone: ReadonlySet<string>, picked: Picked | undefined, href: string): Told {
  const page = all.find((one) => one.id === 'page'); if (!page || gone.has('page')) return { found: [], rows: new Set() }
  const told = (words: string, rows: Row[] = []): Told => ({ found: [{ title: page.words, words: words.slice(0, MOST_WORDS), href }], rows: new Set(rows.map((one) => one.id)) })
  const at = here(box, path)
  if (at?.row) return told(lineOf(box, at.table, at.row), [at.row])
  if (at?.view) {
    const { table, view } = at, ticked = all.some((one) => one.is === 'picked') && !gone.has('picked') ? picked : undefined, rows = box.all('row').filter((one) => one.table === table.id && !one.bin)
    const those = ticked ? rows.filter((one) => ticked.ids.has(one.id)) : rowsOf(box, table, { ...view, tests: view.tests.filter((test) => !gone.has(idOf(test))) }, rows)
    const says = all.filter((one) => one.is !== 'page' && !gone.has(one.id)).map((one) => one.words).join(', ')
    return told([`${those.length}${says ? ` (${says})` : ''}`, ...those.slice(0, MOST_ROWS).map((one) => lineOf(box, table, one))].join('\n'), those)
  }
  return told(path[0] === 'docs' ? textOf(box.one('doc', path[1])?.body ?? [], nameOf(box)) : '')
}
