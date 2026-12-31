// origin: siso build., then the desk. The released kit's DataTable
// (@siso-blocks/ui), with these the desk rules on top:
//  1. A table the server refused is not an "error" row. Its error row would say the page broke, under the page's own
//     refusal (the walk's rule refusal-twice), and offer "Thử lại", which cannot help (refusal-retry). So when the error
//     is a refusal (status 403, or the kit's forbidden words from noticeForStatus(403)), the table yields to
//     RefusedNotice, which RefusalScope draws once per page.
//  2. A search answered by the server (`searched`: the words the rows were asked for) that found nothing says so and
//     names the search, in the kit's own words ("Không có kết quả cho “…”."), then the page's own why, instead of the
//     first-use empty title: the kit's no-results state only follows its own client-side `query` (the walk's rule
//     search-unnamed).
//  3. Every table sorts and filters by column. A column with a `value` (or, with none, a field of the row named
//     by its id, as the kit reads it) sorts by a click on its name unless the page says `sortable: false` (the kit made
//     each page opt in, so most columns never sorted; a column with no header, an action or a tick box, never does). A bar above the table
//     filters by column: words to find, values to tick, a from–to range (./data-table-filter.tsx; `filter: false` keeps
//     one column out, `filter: 'select'` and the like name its kind when the rows alone do not say). The sort and the
//     filters are remembered per person and table (./table-memory.ts). A table that shows one page of a list the server
//     holds says `serverPaged`: it must not sort or filter that one page and call it the list, so it does neither unless
//     the screen answers a sort itself (`onSortChange`, with `sort` the order it is asked for).
//  4. On a phone every table is cards (./data-table-phone.css): the kit's card rules, which it applies under 480 px,
//     hold here up to 767 px, so a large phone or one turned sideways never scrolls a table sideways (War-Room 2).
//  5. A table that opens a record (`onOpen`) opens it by a click anywhere on the row, not only on the name (the kit's
//     button, which stays for the keyboard). A cell with its own control keeps its clicks, and so does selected text. The kit
//     puts that button in the first cell; a table that starts with a column of ticks says which one holds it (`openIn`).
// Everything else is the kit's table, unchanged. Exported from ../index.ts in place of the release's DataTable ("a named
// export here wins over the release's").
import { useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { DataTable as KitDataTable, RowOpen, noticeForStatus, useKitT, type Column, type DataTableProps, type SortState } from '@siso-blocks/ui'
import { RefusedNotice } from './refusal.tsx'
import { ColumnFilterBar, type FilterItem } from './data-table-filter.tsx'
import './data-table-phone.css' // every desk table is cards up to 767 px, not only under the kit's 480 px
import { filterKind, isActive, MIN_ROWS_FOR_FILTERS, passes, type Cell, type FilterKind } from './table-filters.ts'
import { loadTableMemory, saveTableMemory, tableMemoryKey, type ColumnFilterState, type TableMemory } from './table-memory.ts'
import { usePickedSort } from './use-picked-sort.ts'

export type DeskTableError = { title: ReactNode; why?: ReactNode; kind?: string; status?: number }
/** A kit column; `filter` names its filter kind ('text', 'select', 'number', 'date') or `false` to leave it out. */
export type DeskColumn<T> = Column<T> & { filter?: FilterKind | false }
export type DeskTableProps<T> = Omit<DataTableProps<T>, 'error' | 'columns'> & {
  columns: DeskColumn<T>[]
  error?: DeskTableError
  searched?: string
  /** The rows are one page of a longer list the server holds: no sort or filter of this page alone (see rule 3). */
  serverPaged?: boolean
  /** The screen sorts the list itself and is told when the person picks a column (with `serverPaged`, turns sorting on). */
  onSortChange?: (sort: SortState) => void
  /** The order the screen starts the table in when it owns the sort (`onSortChange`): see useTableSort. */
  sort?: SortState
  /** Show the column-filter bar (default: yes, unless `serverPaged`). */
  columnFilters?: boolean
  /** What names this table's remembered choices (default: its label); `false` remembers nothing. */
  memoryKey?: string | false
  /** Optional custom persistence (e.g., server-saved per-person memory) overriding browser localStorage. */
  memory?: { load: () => TableMemory; save: (next: TableMemory) => void }
  /** With `onOpen`: the id of the column whose cell opens the record (default: the first; a tick cannot sit in a button). */
  openIn?: string
}

/** True when a table's error is a refusal: a 403, or the kit's forbidden title (noticeForStatus(403)). */
export const isRefusal = (error?: DeskTableError) => !!error && (error.status === 403 || error.title === noticeForStatus(403).title)

export function DataTable<T>(props: DeskTableProps<T>) {
  if (props.state === 'error' && isRefusal(props.error)) return <RefusedNotice why={props.error?.why} className={props.className} />
  return <SortedTable {...props} />
}

const valueOf = <T,>(column: Column<T>, row: T): Cell => (column.value ? column.value(row) : (row as Record<string, unknown>)[column.id] as Cell)
const NONE: Record<string, ColumnFilterState> = {}
const primitive = (v: unknown) => typeof v === 'string' || typeof v === 'number'
/** A column has something to sort and filter by: a `value`, or (as the kit reads a column with none) a field of the row named by its id. */
const hasCells = <T,>(c: Column<T>, rows: readonly T[]) => !!c.value || rows.slice(0, 50).some((r) => primitive((r as Record<string, unknown> | null)?.[c.id]))
const canFilter = <T,>(c: DeskColumn<T>, rows: readonly T[]) => c.filter !== false && (hasCells(c, rows) || !!c.filter) && typeof c.header === 'string' && !!c.header

/** Rule 5, for a table with `openIn` (else the kit's own row does it): a click on a row, off its name, its controls and any
 *  selected text, presses the row's own open button. */
function openRow(e: MouseEvent<HTMLElement>) {
  if (!(e.target instanceof Element) || e.defaultPrevented) return
  const cell = e.target.closest('.kit-dt-cell'), row = cell?.closest('.kit-dt-row')
  const open = row?.querySelector<HTMLElement>('.kit-dt-open')
  if (!cell || !open || open.contains(e.target) || window.getSelection()?.toString()) return
  if (!cell.contains(open) && cell.querySelector('a, button, input, select, textarea, label')) return
  open.click()
}

/** The kit opens a row pressed anywhere off a control. A press beside the control of a cell (a missed button) opens nothing. */
function keepCell(e: MouseEvent<HTMLElement>) {
  const cell = e.target instanceof Element ? e.target.closest('.kit-dt-cell') : null
  const own = 'a, button, input, select, textarea, label'
  if (cell && !cell.querySelector('.kit-dt-open') && cell.querySelector(own) && !(e.target as Element).closest(own)) e.preventDefault()
}

function SortedTable<T>(props: DeskTableProps<T>) {
  const { error, searched, serverPaged, onSortChange, sort: ownedSort, columnFilters, memoryKey, memory: customMemory, columns: given, filter: pageFilter, onClearFilters, initialSort, openIn, ...rest } = props
  const t = useKitT()
  const term = searched?.trim()
  const owned = !!onSortChange // the screen answers the sort (the server's), and remembers it
  const sorts = !serverPaged || owned
  const filters = columnFilters ?? !serverPaged
  const key = customMemory || memoryKey === false || (serverPaged && !filters) ? null : tableMemoryKey(memoryKey ?? props.label)

  // A column with a header and something to sort by sorts unless the page said not to (an action or a tick box has neither).
  const columns = useMemo(() => given.map((c) => ({ ...c, sortable: c.sortable ?? (sorts && !!c.header && hasCells(c, rest.rows)) })), [given, sorts, rest.rows])
  const [memory, setMemory] = useState<TableMemory>(() => (customMemory ? customMemory.load() : key ? loadTableMemory(key) : {}))
  const latest = useRef(memory)
  const start = useRef<SortState>(null)
  if (start.current === null) {
    const remembered = owned ? ownedSort : memory.sort
    const known = remembered && columns.some((c) => c.id === remembered.id)
    start.current = remembered === undefined || (remembered && !known) ? initialSort ?? null : remembered
  }
  const remember = (next: TableMemory) => { latest.current = next; setMemory(next); if (customMemory) customMemory.save(next); else if (key) saveTableMemory(key, next) }

  const root = useRef<HTMLDivElement>(null)
  usePickedSort(root, columns, start.current, { sorts, expands: rest.expand ? 1 : 0 }, (next) => { if (owned) onSortChange!(next); else remember({ ...latest.current, sort: next }) })

  // Column filters.
  const [open, setOpen] = useState(false)
  const set = (filters && memory.filters) || NONE
  const filterable = useMemo(() => (filters ? columns.filter((c) => canFilter(c, rest.rows)) : []), [columns, filters, rest.rows])
  // What each filterable column holds, read off the rows once per set of rows (its kind of filter, the values to pick from).
  const cells = useMemo(() => filterable.map((c) => {
    const values = rest.rows.map((r) => valueOf(c, r))
    return { c, values, kind: filterKind(values, c.numeric, c.filter || undefined) }
  }), [filterable, rest.rows])
  const rowFilter = useMemo(() => {
    const on = cells.filter(({ c }) => isActive(set[c.id]))
    if (!on.length) return pageFilter
    return (row: T) => (!pageFilter || pageFilter(row)) && on.every(({ c, kind }) => passes(set[c.id]!, kind, valueOf(c, row)))
  }, [cells, set, pageFilter])
  const anyOn = cells.some(({ c }) => isActive(set[c.id]))
  const items: FilterItem[] = cells.filter(({ c }) => open || isActive(set[c.id]))
    .map(({ c, values, kind }) => ({ id: c.id, name: c.header as string, kind, values }))
  const change = (id: string, next: ColumnFilterState) => {
    const all = { ...set, [id]: next }
    if (!isActive(next)) delete all[id]
    remember({ ...latest.current, filters: all })
  }
  const clearAll = () => { remember({ ...latest.current, filters: {} }); onClearFilters?.() }
  const bar = filterable.length && props.state !== 'loading' && props.state !== 'error' && rest.rows.length > 0 && (rest.rows.length >= MIN_ROWS_FOR_FILTERS || anyOn)
    ? <ColumnFilterBar items={items} filters={set} onChange={change} onClear={clearAll} open={open} onToggle={() => setOpen((v) => !v)} /> : null

  // The search named first; the page's own why (what the list holds, when it is filled) after it.
  const empty = term && !rest.rows.length
    ? { title: t('table.noResults.query', { query: term }), why: props.empty?.why, action: props.empty?.action } : props.empty
  const { onOpen } = rest
  const drawn = !onOpen || !openIn ? columns : columns.map((c) => (c.id !== openIn ? c
    : { ...c, cell: (r: T) => <RowOpen onOpen={() => onOpen(r)}>{c.cell ? c.cell(r) : valueOf(c, r) ?? '—'}</RowOpen> }))
  return (
    <div ref={root} className="desk-dt" onClickCapture={onOpen && !openIn ? keepCell : undefined} onClick={onOpen && openIn ? openRow : undefined} data-opens={rest.onOpen ? '' : undefined} data-few={!owned && !anyOn && props.state !== 'loading' && rest.rows.length < MIN_ROWS_FOR_FILTERS ? '' : undefined}>
      {bar}
      <KitDataTable<T> phoneSort="list" {...rest} onOpen={openIn ? undefined : onOpen} columns={drawn} initialSort={start.current} filter={rowFilter} empty={empty}
        onClearFilters={anyOn ? clearAll : onClearFilters} error={error ? { title: error.title, why: error.why } : undefined} />
    </div>
  )
}
