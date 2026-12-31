// origin: siso build. The rows a list showed, in the order they stood there, for the page of one of them: its arrows, its count and its way
// back follow the list it was opened from, with that list's filter, search and groups. Held in this window only, and never stored.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Box } from '../base/box.ts'
import type { Row, Table, View } from '../base/model.ts'
import { before } from '../base/turn.ts'
import { partsOf, to } from '../base/words.ts'
import { groupsOf, momentAt, rowsOf, viewsOf } from '../fields/api.ts'

let last: { list: string; rows: readonly Row[] } | undefined
const nameOf = (table: Table, view: View) => `${table.id}/${view.id}`
/** Says what stands in a list and in which order. Nothing for a list that says it by itself, nor for a small one inside another page. */
export function useShown(table: Table, view: View, rows: readonly Row[] | undefined) {
  const list = nameOf(table, view)
  useEffect(() => { if (rows) last = { list, rows } }, [list, rows])
}
/** The rows of a view in the order they stand on the screen: a board by its columns, a calendar by its days. */
export function standing(box: Box, table: Table, view: View, rows: Row[]): Row[] {
  if (view.kind === 'calendar' || view.kind === 'diary') return inTime(table, view, rows)
  const field = view.kind === 'board' || view.kind === 'timeline' ? table.fields.find((one) => one.id === view.group) : undefined
  return field ? [...new Set(groupsOf(box, table, field, rows, '', view.kind === 'board').flatMap((one) => one.rows))] : rows
}
/** A calendar is read by its days, whatever the view sorts by. What has no day does not stand in it. */
function inTime(table: Table, view: View, rows: readonly Row[]): Row[] {
  const field = table.fields.find((one) => one.id === view.date) ?? table.fields.find((one) => one.type === 'date')
  return field ? rows.map((row) => ({ row, at: momentAt(row.values[field.id]) })).filter((one) => !Number.isNaN(one.at)).sort((a, z) => a.at - z.at).map((one) => one.row) : []
}

export interface Stood { view: View; /** The way back to the list. */ href: string; at: number; many: number; prev?: string; next?: string }
/** Where a row stood in the list it was opened from. It keeps its place there when a change takes it out of the filter, so a list of what is left
 *  to do can be worked through one after the other. Opened from elsewhere, it is the table's first view. */
export function useStood(box: Box, table: Table, row: Row, all: Row[]): Stood {
  const views = viewsOf(table, box.me), first = views[0] ?? table.views[0]!
  const [came] = useState(() => {
    const hash = before()?.hash ?? '', [page, id, at] = partsOf(hash), view = at === undefined ? first : views.find((one) => one.id === at)
    if (page !== 'tables' || id !== table.id || !view) return
    const ids = last?.list === nameOf(table, view) ? [...new Set(last.rows.map((one) => one.id))] : undefined
    return { hash, view: view.id, ids: ids?.includes(row.id) ? ids : undefined }
  })
  const view = views.find((one) => one.id === came?.view) ?? first, seat = useRef<string[]>([])
  const ids = useMemo(() => {
    const now = came?.ids?.filter((id) => { const one = box.one('row', id); return id === row.id || (!!one && !one.bin) }) ?? rowsOf(box, table, view, all).map((one) => one.id)
    return now.includes(row.id) ? seat.current = now : seat.current
  }, [came, box, table, view, all, row.id])
  const at = ids.indexOf(row.id)
  return { view, href: came?.hash ?? to('tables', table.id), at, many: ids.length, ...(at >= 0 ? { prev: ids[at - 1], next: ids[at + 1] } : {}) }
}
