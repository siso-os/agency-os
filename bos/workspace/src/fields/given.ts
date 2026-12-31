// origin: siso build. Whoever is given a row hears of it, wherever it was given: on the row's page, in a table, on a board, many in one go.
import type { Box } from '../base/box.ts'
import { rowName } from '../base/href.ts'
import { newId, type Row, type Table } from '../base/model.ts'
import { doneOf, isDone, list } from './values.ts'

/** The field that says whose it is: the one the table hands its rows out by, else the first person of a table whose rows get finished. */
const ownerOf = (table: Table) => (table.assignment ? table.fields.find((one) => one.id === (table.assignment as { field: string }).field) : doneOf(table) ? table.fields.find((one) => one.type === 'person') : undefined)

/** The house has its own rule for it, with its own words: that one speaks, and nobody hears it twice. */
const ruled = (box: Box, table: string, field: string) => box.all('rule').some(({ on, when, then }) => on && when.is === 'becomes' && when.table === table && when.field === field && then.some((act) => act.do === 'tell'))

/** One line for each of them, however many rows they were given; nothing when nobody is. What an agent does is told by its own job. Ask it before the rows change. */
export function givenTo(box: Box, all: Iterable<readonly [Row, Row['values']]>): (() => void) | undefined {
  if (box.one('person', box.me)?.agent) return undefined
  const got = new Map<string, Row[]>()
  for (const [row, values] of all) {
    const table = box.one('table', row.table), field = table && ownerOf(table)
    if (!field || isDone(table, { ...row, values }) || ruled(box, table.id, field.id)) continue
    const had = new Set(list(row.values[field.id]))
    for (const id of list(values[field.id])) { const who = had.has(id) || id === box.me ? undefined : box.one('person', id); if (who && !who.left && !who.agent) got.set(id, [...(got.get(id) ?? []), row]) }
  }
  return got.size ? () => {
    const vi = box.one('house', 'house')?.lang === 'vi'
    for (const [to, rows] of got) {
      const name = rowName(box, rows[0]!.id), more = rows.length - 1
      const words = vi ? `giao cho bạn: ${name}${more ? ` và ${more} việc nữa` : ''}` : `gave you ${name}${more ? ` and ${more} more` : ''}`
      box.put('notice', { id: newId(), to, by: box.me, at: Date.now(), words, on: { of: 'row', id: rows[0]!.id } })
    }
  } : undefined
}
