// uihub: arc:sortable-data-table (Arc's sortable table look and sort header; rebuilt for the kit's list screens)
// The list screen's table: sort by any column (Vietnamese order, numbers by value), search across the columns with or
// without accent marks, a header that stays put while the rows scroll, a row that opens in place (chevron, the source app's
// App 1 inline expand) or opens a drawer (the first cell is the button), pages of `pageSize` rows, and a row for each
// state that says why: loading (skeleton rows at the real height), empty, nothing matches (clear the filters), could
// not load (retry), stale (shown above, rows kept). Every action is a real button; with `onOpen`, a pointer may also press
// anywhere on the row (not on a control inside it, and not while picking text), and the first cell stays the way in by key.
// Phones (under 480 px): each row is a card, the first cell its title and every other cell a "header: value" line, so no
// column sits off-screen in a sideways scroll; the sortable headers become chips above the cards. Each cell carries its
// header as a label that only shows there (and its value in a `display: contents` box), so 480 px and up is unchanged.
// A column may take a place in that phone row instead (`phone`): 'end' on the title's line at the right, 'sub' a muted
// line under the title, both without the label and whatever the column's priority; the cell carries `data-phone` and
// holds its content directly, so an empty one is `:empty` and takes no room. A list that places every column it shows
// reads as a list of two-line rows on a phone, not a pile of cards. Loading rows draw as two-bar cards there too.
// The stacked phone view follows arc:comparison-table's idea; the CSS is in data-table.css.
// Above ~1,000 rows page on the server and pass `total`: the table pages the rows it is given, says how many of the whole
// list are here, and never says "nothing matches" about rows it has not seen.
// `stickyStart` keeps the first column in view while a wide table scrolls sideways.
import { Fragment, useMemo, useState, type MouseEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from 'lucide-react'
import { Pagination } from '../arc/pagination/pagination.tsx'
import { Select } from '../select/select.tsx'
import { SkeletonRows } from '../skeleton/shapes.tsx'
import { StateNotice, type NoticeKind } from '../state-notice/state-notice.tsx'
import { formatNumber, matches } from '../format/format.ts'
import './data-table.css'
import { useKitT } from '../i18n/kit.ts'
import { useFits } from './use-fits.ts'


export interface Column<T> {
  id: string
  header: ReactNode
  /** The plain value: sorts and searches. Defaults to row[id]. */
  value?: (row: T) => string | number | null | undefined
  /** How the cell looks; defaults to the value. */
  cell?: (row: T) => ReactNode
  /** Numbers and money: right-aligned, tabular figures. */
  numeric?: boolean
  sortable?: boolean
  /** CSS width ('9rem', 120). */
  width?: string | number
  /** 1 always shown, 2 hidden under 640 px, 3 hidden under 900 px (least needed first). */
  priority?: 1 | 2 | 3
  /** Its place in a phone row (under 480 px), shown whatever its priority: 'end' on the title's line at the right, 'sub'
   *  a muted line under the title, 'menu' (a "…" button) at the far right, level with the whole row, all without the
   *  header label; a placed cell with nothing in it takes no room. 'line' and 'named' share one muted line, "How many 12 ·
   *  5 Jan · Mai": 'line' is the value alone, 'named' has its header before it. Left out: a "header: value" line of its
   *  own. The first column is the title and takes no place. */
  phone?: 'end' | 'sub' | 'menu' | 'line' | 'named'
}

export type SortState = { id: string; dir: 'asc' | 'desc' } | null
export type TableState = 'ready' | 'loading' | 'error'

export interface DataTableProps<T> {
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  /** What the table lists, for screen readers ("Hoá đơn hôm nay"). */
  label: string
  state?: TableState
  /** Error row: what failed and why; `onRetry` adds the Thử lại button. */
  error?: { title: ReactNode; why?: ReactNode }
  onRetry?: () => void
  /** Shown above the rows when the data is old (the rows stay). */
  stale?: ReactNode
  /** Empty row when there are no rows at all. */
  empty?: { title: ReactNode; why?: ReactNode; action?: ReactNode }
  /** Free-text search across every column's value. */
  query?: string
  /** Any other filter (a segment, a period). */
  filter?: (row: T) => boolean
  /** Shown in the "nothing matches" row. */
  onClearFilters?: () => void
  initialSort?: SortState
  /** Inline expand: the detail drawn under the row. */
  expand?: (row: T) => ReactNode
  /** Open the row elsewhere (a drawer): the first cell becomes its button. */
  onOpen?: (row: T) => void
  /** Keep native modified clicks when a plain click previews the row. */
  rowHref?: (row: T) => string
  /** Let an adjacent preview navigate the same sorted, filtered rows across local pages. */
  renderWindow?: (visible: T[], reveal: (index: number) => void, render: (open: (row: T) => void, active?: string | null) => ReactNode) => ReactNode
  /** The row whose drawer is open. */
  activeKey?: string | null
  pageSize?: number
  /** Render window controls after filtering and sorting the entire result. */
  pageControls?: (page: number, pages: number, go: (page: number) => void) => ReactNode
  /** Totals row under the body (cells aligned to columns, `null` for an empty cell). */
  totals?: Partial<Record<string, ReactNode>>
  /** The scroll box height; the header sticks inside it. */
  maxHeight?: string
  density?: 'compact' | 'comfortable'
  /** Ticks at the front of each row, for work on many at once. The keys are `rowKey`'s. */
  select?: { keys: ReadonlySet<string>; onChange: (keys: Set<string>) => void; label?: string }
  /** How many rows the whole list has, when `rows` holds only the ones loaded so far. */
  total?: number
  /** Keeps the first column in view while the others scroll sideways (a wide price or stock list). */
  stickyStart?: boolean
  /** How a phone sorts it: 'heads', its headings as chips over the rows, or 'list', one choice in their place, once there are more than a few rows. */
  phoneSort?: 'heads' | 'list'
  className?: string
}

const CONTROL = 'a, button, input, select, textarea, label, summary, [role="button"], [role="menuitem"], [contenteditable]'
/** A press on the row itself: not on a control inside it, nor beside one in its cell (a near miss), and not the end of picking text. */
export function onRowItself(event: MouseEvent<HTMLTableRowElement>) {
  const target = event.target as Element, cell = target.closest('td')
  if (event.defaultPrevented || target.closest(CONTROL) || (cell && !cell.querySelector('.kit-dt-open') && cell.querySelector(CONTROL))) return false
  return event.currentTarget.contains(target) && !window.getSelection()?.toString()
}

/** A tick box that can stand half way: some of the rows, not all. */
function Tick({ checked, some, label, onChange }: { checked: boolean; some?: boolean; label: string; onChange: (checked: boolean) => void }) {
  return <label className="kit-dt-tick"><input type="checkbox" checked={checked} ref={(box) => { if (box) box.indeterminate = !checked && !!some }} aria-label={label} onChange={(event) => onChange(event.target.checked)} /></label>
}

const collator = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' })

function compare(a: unknown, b: unknown) {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return collator.compare(String(a), String(b))
}

export function DataTable<T>({
  rows, columns, rowKey, label, state = 'ready', error, onRetry, stale, empty, query = '', filter, onClearFilters,
  initialSort = null, expand, onOpen: openRow, activeKey: activeRow, rowHref, renderWindow, pageSize = 50, pageControls, totals, maxHeight = 'min(70vh, 640px)',
  density = 'compact', select, total, stickyStart, phoneSort = 'heads', className,
}: DataTableProps<T>) {
  const t = useKitT()
  const [sort, setSort] = useState<SortState>(initialSort)
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<Set<string>>(() => new Set())

  const valueOf = (column: Column<T>, row: T) => (column.value ? column.value(row) : (row as Record<string, unknown>)[column.id] as string | number | null | undefined)

  const visible = useMemo(() => {
    let list = filter ? rows.filter(filter) : rows
    if (query.trim()) list = list.filter((row) => matches(query, ...columns.map((column) => valueOf(column, row))))
    if (sort) {
      const column = columns.find((entry) => entry.id === sort.id)
      if (column) {
        const sign = sort.dir === 'asc' ? 1 : -1
        list = [...list].sort((a, b) => sign * compare(valueOf(column, a), valueOf(column, b)))
      }
    }
    return list
    // valueOf only reads columns
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, filter, query, sort, columns, t])

  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize))
  const current = Math.min(page, pageCount)
  const pageRows = visible.slice((current - 1) * pageSize, current * pageSize)
  const partly = total != null && total > rows.length ? t('table.loadedOf', { loaded: formatNumber(rows.length), all: formatNumber(total) }) : ''
  const span = columns.length + (expand ? 1 : 0) + (select ? 1 : 0)
  const pick = (keys: string[], on: boolean) => { const next = new Set(select!.keys); for (const key of keys) { if (on) next.add(key); else next.delete(key) } select!.onChange(next) }
  const allKeys = select ? visible.map(rowKey) : [], ticked = select ? allKeys.filter((key) => select.keys.has(key)).length : 0
  const placeOf = (column: Column<T>, index: number) => (index > 0 ? column.phone : undefined)
  const phoneRow = columns.some((column, index) => placeOf(column, index) === 'menu') ? 'menu' : columns.some((column, index) => placeOf(column, index)) ? '' : undefined
  /** What the columns of the one muted line say of this row; an empty one is left out. */
  const inLine = columns.filter((column, index) => placeOf(column, index) === 'line' || placeOf(column, index) === 'named')
  const lineOf = (row: T) => inLine.flatMap((column) => { const says = column.cell ? column.cell(row) : valueOf(column, row); return says === null || says === undefined || says === '' || says === '—' || says === false ? [] : [<span key={column.id}>{column.phone === 'named' ? <>{column.header} </> : null}{says}</span>] })
  // The link of a row is read out, so it stands on the first column that has something to say. A tick box before it says nothing, and a control inside a link is no link at all.
  const named = rowHref ? columns.findIndex((column) => column.value || (rows[0] && column.id in (rows[0] as object))) : 0, opensAt = named < 0 ? 0 : named

  const toggleSort = (id: string) => {
    setSort((now) => (now?.id !== id ? { id, dir: 'asc' } : now.dir === 'asc' ? { id, dir: 'desc' } : null))
    setPage(1)
  }
  // Where a phone has no room for a row of headings, one choice says what the list is sorted by (.kit-dt-by).
  const byName = phoneSort === 'list' && rows.length > 7 ? columns.filter((column) => column.sortable && typeof column.header === 'string') : []
  const sortTo = (next: SortState) => { setSort(next); setPage(1) }
  const toggleOpen = (key: string) => setOpen((now) => {
    const next = new Set(now)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })

  const notice = (kind: NoticeKind, title: ReactNode, why?: ReactNode, action?: ReactNode) => (
    <tr className="kit-dt-state"><td colSpan={span}><StateNotice kind={kind} title={title} why={why} action={action} /></td></tr>
  )

  const fits = useFits()
  const render = (onOpen = openRow, activeKey = activeRow) => {
    let body: ReactNode
    if (state === 'loading') {
      body = <SkeletonRows rows={Math.min(pageSize, 8)} columns={span} rowHeight={density === 'compact' ? 44 : 52} />
    } else if (state === 'error') {
      body = notice('error', error?.title ?? t('table.error.title'), error?.why ?? t('table.error.why'),
        onRetry ? <button type="button" className="kit-dt-link" onClick={onRetry}>{t('table.retry')}</button> : undefined)
    } else if (!rows.length) {
      body = notice('empty', empty?.title ?? t('table.empty.title'), empty?.why, empty?.action)
    } else if (!visible.length) {
      body = notice('no-results', t('table.noResults.title'), <>{query ? t('table.noResults.query', { query }) : t('table.noResults.filters')}{partly ? ` ${partly}` : ''}</>,
        onClearFilters ? <button type="button" className="kit-dt-link" onClick={onClearFilters}>{t('table.clearFilters')}</button> : undefined)
    } else {
      body = pageRows.map((row, n) => {
        const key = rowKey(row)
        const isOpen = open.has(key)
        return (
          <Fragment key={key}>
            <tr className="kit-dt-row" data-look-at={renderWindow ? (current - 1) * pageSize + n : undefined} data-open={isOpen || undefined} data-active={activeKey === key || undefined} data-phone-row={phoneRow} data-ticked={select?.keys.has(key) || undefined}
              data-opens={onOpen ? '' : undefined} onClick={onOpen ? (event) => { if (!onRowItself(event)) return
                if (rowHref && (event.ctrlKey || event.metaKey || event.shiftKey)) window.open(rowHref(row), '_blank', 'noopener')
                else onOpen(row) } : undefined}>
              {select ? <td className="kit-dt-select"><Tick checked={select.keys.has(key)} label={select.label ?? t('table.pick')} onChange={(on) => pick([key], on)} /></td> : null}
              {expand ? (
                <td className="kit-dt-expand">
                  <button type="button" className="kit-dt-chevron" aria-expanded={isOpen} aria-label={isOpen ? t('table.collapseRow') : t('table.expandRow')} onClick={() => toggleOpen(key)}>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </td>
              ) : null}
              {columns.map((column, index) => {
                const content = column.cell ? column.cell(row) : (valueOf(column, row) ?? '—')
                const place = placeOf(column, index)
                const shown = index === opensAt && onOpen && rowHref ? <a className="kit-dt-open" href={rowHref(row)} onClick={event => {
                  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
                  event.preventDefault()
                  onOpen(row)
                }}>{content}</a> : index === opensAt && onOpen ? <button type="button" className="kit-dt-open" onClick={() => onOpen(row)}>{content}</button> : content
                if (place) {
                  return <td key={column.id} className="kit-dt-cell" data-numeric={column.numeric || undefined} data-priority={column.priority ?? 1} data-phone={place}>{shown}</td>
                }
                return (
                  <td key={column.id} className="kit-dt-cell" data-numeric={column.numeric || undefined} data-priority={column.priority ?? 1} data-lead={index === 0 || undefined}>
                    {index > 0 ? <span className="kit-dt-label">{column.header}</span> : null}
                    <div className="kit-dt-value">
                      {shown}
                    </div>
                  </td>
                )
              })}
              {inLine.length ? <td className="kit-dt-cell kit-dt-line" data-phone="sub">{lineOf(row)}</td> : null}
            </tr>
            {expand && isOpen ? (
              <tr className="kit-dt-detail"><td colSpan={span}><div className="kit-dt-detail-inner">{expand(row)}</div></td></tr>
            ) : null}
          </Fragment>
        )
      })
    }

    const from = visible.length ? (current - 1) * pageSize + 1 : 0
    const to = Math.min(current * pageSize, visible.length)

    return (
      <div className={['kit-dt', className].filter(Boolean).join(' ')} data-density={density} data-phone-sort={phoneSort} data-sticky={stickyStart || undefined} data-before={(select ? 1 : 0) + (expand ? 1 : 0) || undefined}>
        {stale ? <StateNotice kind="stale" title={t('table.stale')} why={stale} /> : null}
        <div ref={fits} className="kit-dt-scroll" style={{ maxHeight }} tabIndex={0} role="region" aria-label={label}>
          {state === 'ready' && byName.length ? (
            <div className="kit-dt-by" data-sorted={sort ? '' : undefined}>
              <label title={t('table.sortBy')}>
                <span className="sr-only">{t('table.sortBy')}</span>
                <Select className="kit-dt-order" value={sort?.id ?? ''} onChange={(event) => sortTo(event.target.value ? { id: event.target.value, dir: 'asc' } : null)}>
                  <option value="">{t('table.asItCame')}</option>
                  {byName.map((column) => <option key={column.id} value={column.id}>{column.header as string}</option>)}
                </Select>
                <ArrowUpDown size={16} aria-hidden="true" />
              </label>
              {sort ? <button type="button" className="kit-dt-turn" aria-label={t(sort.dir === 'asc' ? 'table.upwards' : 'table.downwards')} onClick={() => sortTo({ id: sort.id, dir: sort.dir === 'asc' ? 'desc' : 'asc' })}>{sort.dir === 'asc' ? <ArrowUp size={16} aria-hidden="true" /> : <ArrowDown size={16} aria-hidden="true" />}</button> : null}
            </div>
          ) : null}
          <table className="kit-dt-table" aria-busy={state === 'loading' || undefined}>
            <caption className="sr-only">{label}</caption>
            <thead>
              <tr>
                {select ? <th className="kit-dt-select" scope="col"><Tick checked={ticked > 0 && ticked === allKeys.length} some={ticked > 0} label={t('table.pickAll')} onChange={(on) => pick(allKeys, on)} /></th> : null}
                {expand ? <th className="kit-dt-expand" scope="col"><span className="sr-only">{t('table.openRow')}</span></th> : null}
                {columns.map((column, index) => {
                  const dir = sort?.id === column.id ? sort.dir : null
                  return (
                    <th
                      key={column.id}
                      scope="col"
                      data-numeric={column.numeric || undefined}
                      data-priority={column.priority ?? 1}
                      data-sortable={column.sortable || undefined}
                      data-lead={index === 0 || undefined}
                      style={column.width != null ? { width: column.width } : undefined}
                      aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : undefined}
                    >
                      {column.sortable ? (
                        <button type="button" className="kit-dt-sort" onClick={() => toggleSort(column.id)}>
                          {column.header}
                          {dir === 'asc' ? <ArrowUp size={14} aria-hidden="true" /> : dir === 'desc' ? <ArrowDown size={14} aria-hidden="true" /> : <ArrowUpDown size={14} className="kit-dt-sort-idle" aria-hidden="true" />}
                        </button>
                      ) : column.header}
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>{body}</tbody>
            {totals && state === 'ready' && visible.length ? (
              <tfoot>
                <tr>
                  {select ? <td className="kit-dt-select" /> : null}
                  {expand ? <td className="kit-dt-expand" /> : null}
                  {columns.map((column, index) => {
                    const sum = totals[column.id] ?? null
                    return (
                      <td key={column.id} data-numeric={column.numeric || undefined} data-priority={column.priority ?? 1} data-lead={index === 0 || undefined} data-blank={sum == null || undefined}>
                        {index > 0 && sum != null ? <span className="kit-dt-label">{column.header}</span> : null}
                        <div className="kit-dt-value">{sum}</div>
                      </td>
                    )
                  })}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
        {state === 'ready' && visible.length > 0 ? (
          // data-whole: every row stands there already, for a host that does not want the number said again.
          <div className="kit-dt-foot" data-whole={(pageCount === 1 && visible.length === rows.length && !partly) || undefined}>
            <span className="kit-dt-count">{t('table.count', { from: formatNumber(from), to: formatNumber(to), total: formatNumber(visible.length), count: visible.length })}{visible.length !== rows.length ? t('table.filteredFrom', { all: formatNumber(rows.length) }) : ''}{partly ? ` · ${partly}` : ''}</span>
            {pageCount > 1 ? pageControls ? pageControls(current, pageCount, setPage) : <Pagination page={current} pageCount={pageCount} onPageChange={setPage} label={t('table.pagesOf', { label })} /> : null}
          </div>
        ) : null}
      </div>
    )
  }
  return renderWindow ? renderWindow(state === 'ready' ? visible : [], at => setPage(Math.floor(at / pageSize) + 1), render) : render()
}
