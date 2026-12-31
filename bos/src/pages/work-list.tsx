// uihub: siso:bos-work-list
// The list page of any kind of record: search, filters that read as chips once set, views a person can save, the columns
// they want, and ticks that open one bar for work on many at once. Everything the person sets is kept in this browser.
import { useMemo, useState, type ReactNode } from 'react'
import { Bookmark, Columns3, Download, X } from 'lucide-react'
import { Button, DataTable, SearchInput, formatNumber, matches, type Column, type SortState } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import { FilterGroup, FilterMenu } from '../parts/more.tsx'
import './pages.css'

export interface ListFacet<T> {
  id: string
  name: string
  /** The value this row holds for the facet; null when it has none. */
  of: (row: T) => string | null | undefined
  /** In the order to show. Left out: every value found, by how many rows hold it. */
  options?: { value: string; label: string }[]
}
export interface BulkAction<T> { id: string; label: string; icon?: ReactNode; danger?: boolean; run: (rows: T[]) => void | Promise<void> }
interface SavedView { name: string; query: string; picks: Record<string, string>; hidden: string[] }
interface ListPrefs { views: SavedView[]; hidden: string[] }
export interface WorkListProps<T> extends BosCommon {
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  /** What it lists, for a screen reader and the file it saves: "Rentals". */
  label: string
  facets?: ListFacet<T>[]
  /** Set a facet from outside, as a link that opens the list at one stage does. */
  start?: Record<string, string>
  /** Ticks and the bar appear when there is at least one. */
  bulk?: BulkAction<T>[]
  /** Names the list in the browser's store. Left out: nothing is kept. */
  store?: string
  /** What a search reads besides the columns. */
  words?: (row: T) => (string | number | null | undefined)[]
  initialSort?: SortState
  pageSize?: number
  onOpen?: (row: T) => void
  /** Beside the search: the host's own views, a new button. */
  tools?: ReactNode
  /** Said when there are no rows at all. */
  none?: { title: ReactNode; why?: ReactNode; action?: ReactNode }
}

const read = (store?: string): ListPrefs => { try { const kept = JSON.parse(localStorage.getItem(`bos-list:${store}`) ?? 'null'); return store && kept && Array.isArray(kept.views) && Array.isArray(kept.hidden) ? kept : { views: [], hidden: [] } } catch { return { views: [], hidden: [] } } }
const cellText = <T,>(column: Column<T>, row: T) => String((column.value ? column.value(row) : (row as Record<string, unknown>)[column.id]) ?? '')
/** One cell of a CSV. A text that a spreadsheet would run as a formula is kept as text. */
export const csvCell = (text: string) => { const safe = /^[=+\-@\t]/.test(text) && Number.isNaN(Number(text)) ? `'${text}` : text; return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe }

export function WorkList<T>({ rows, columns, rowKey, label, facets = [], start, bulk = [], store, words, initialSort, pageSize = 25, onOpen, tools, none, status, why, onRetry, readOnly, className }: WorkListProps<T>) {
  const t = useBosT()
  const [prefs, setPrefs] = useState(() => read(store))
  const [query, setQuery] = useState(''), [picks, setPicks] = useState<Record<string, string>>(start ?? {})
  const [ticked, setTicked] = useState<Set<string>>(new Set()), [busy, setBusy] = useState(''), [naming, setNaming] = useState(false)
  const keep = (next: ListPrefs) => { setPrefs(next); if (store) try { localStorage.setItem(`bos-list:${store}`, JSON.stringify(next)) } catch { /* a private window: it lasts until the page goes */ } }

  const choices = useMemo(() => facets.map((facet) => {
    const counts = new Map<string, number>()
    for (const row of rows) { const value = facet.of(row); if (value != null && value !== '') counts.set(value, (counts.get(value) ?? 0) + 1) }
    const options = (facet.options ?? [...counts].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([value]) => ({ value, label: value }))).map((option) => ({ ...option, count: counts.get(option.value) ?? 0 }))
    return { facet, options: options.filter((option) => option.count || picks[facet.id] === option.value) }
  }), [facets, rows, picks])
  const active = choices.flatMap(({ facet, options }) => { const value = picks[facet.id]; return value ? [{ facet, value, label: options.find((option) => option.value === value)?.label ?? value }] : [] })
  const those = useMemo(() => rows.filter((row) => facets.every((facet) => !picks[facet.id] || facet.of(row) === picks[facet.id]) && (!query.trim() || matches(query, ...(words?.(row) ?? []), ...columns.map((column) => cellText(column, row))))), [rows, facets, picks, query, words, columns])
  const cols = useMemo(() => columns.filter((column, index) => !index || !prefs.hidden.includes(column.id)), [columns, prefs.hidden])
  const chosen = useMemo(() => those.filter((row) => ticked.has(rowKey(row))), [those, ticked, rowKey])
  const set = (id: string, value: string) => setPicks((now) => { const next = { ...now }; if (value) next[id] = value; else delete next[id]; return next })
  const clear = () => { setPicks({}); setQuery('') }
  const same = (view: SavedView) => view.query === query && JSON.stringify(Object.entries(view.picks).sort()) === JSON.stringify(Object.entries(picks).sort())
  const wear = (view: SavedView) => { setQuery(view.query); setPicks(view.picks); keep({ ...prefs, hidden: view.hidden }) }
  const file = (some: T[]) => {
    const text = [cols.map((column) => csvCell(typeof column.header === 'string' ? column.header : column.id)), ...some.map((row) => cols.map((column) => csvCell(cellText(column, row))))].map((line) => line.join(',')).join('\r\n')
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(['﻿', text], { type: 'text/csv;charset=utf-8' })); link.download = `${label}.csv`; link.click(); URL.revokeObjectURL(link.href)
  }
  const act = async (action: BulkAction<T>) => { setBusy(action.id); try { await action.run(chosen); setTicked(new Set()) } finally { setBusy('') } }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={label} height={360}>{() => (
      <div className={['bos bos-worklist', className].filter(Boolean).join(' ')}>
        <div className="bos-list-bar">
          <SearchInput value={query} onValueChange={setQuery} label={t('list.search')} placeholder={t('list.search')} />
          {choices.some((choice) => choice.options.length > 0) ? <FilterMenu count={active.length} onClear={() => setPicks({})}>{choices.filter((choice) => choice.options.length).map(({ facet, options }) => <FilterGroup key={facet.id} name={facet.name} options={options} value={picks[facet.id] ?? ''} onValueChange={(value) => set(facet.id, value)} />)}</FilterMenu> : null}
          <FilterMenuColumns columns={columns} hidden={prefs.hidden} onHidden={(hidden) => keep({ ...prefs, hidden })} label={t('list.columns')} />
          <span className="bos-list-tools">{tools}</span>
        </div>
        {prefs.views.length || active.length || query ? <div className="bos-list-chips">
          {prefs.views.map((view) => <span key={view.name} className="bos-list-view" data-on={same(view) || undefined}><button type="button" aria-pressed={same(view)} onClick={() => (same(view) ? clear() : wear(view))}><Bookmark aria-hidden="true" />{view.name}</button>{same(view) ? <button type="button" aria-label={t('list.forget', { name: view.name })} title={t('list.forget', { name: view.name })} onClick={() => keep({ ...prefs, views: prefs.views.filter((one) => one !== view) })}><X aria-hidden="true" /></button> : null}</span>)}
          {active.map(({ facet, label: said }) => <button key={facet.id} type="button" className="bos-list-chip" onClick={() => set(facet.id, '')} aria-label={t('list.drop', { name: facet.name })}><span>{facet.name}</span><b>{said}</b><X aria-hidden="true" /></button>)}
          {store && !readOnly && (active.length || query) && !prefs.views.some(same) ? naming
            ? <form className="bos-list-name" onSubmit={(event) => { event.preventDefault(); const name = String(new FormData(event.currentTarget).get('name') ?? '').trim(); if (name) keep({ ...prefs, views: [...prefs.views.filter((view) => view.name !== name), { name, query, picks, hidden: prefs.hidden }] }); setNaming(false) }}><input name="name" autoFocus maxLength={40} aria-label={t('list.name')} placeholder={t('list.name')} onKeyDown={(event) => { if (event.key === 'Escape') setNaming(false) }} /><Button size="sm" type="submit">{t('list.save')}</Button></form>
            : <button type="button" className="bos-list-save" onClick={() => setNaming(true)}><Bookmark aria-hidden="true" />{t('list.keep')}</button> : null}
        </div> : null}
        <DataTable phoneSort="list" rows={those} columns={cols} rowKey={rowKey} label={label} pageSize={pageSize} maxHeight="none" initialSort={initialSort} onOpen={onOpen} onClearFilters={clear}
          select={bulk.length && !readOnly ? { keys: ticked, onChange: setTicked } : undefined} empty={rows.length ? { title: t('list.nothing'), action: <Button size="sm" variant="outline" onClick={clear}>{t('list.clear')}</Button> } : none} />
        {chosen.length ? <div className="bos-list-bulk" role="region" aria-label={t('list.many')}>
          <b>{t('list.chosen', { count: chosen.length, n: formatNumber(chosen.length) })}</b>
          {bulk.map((action) => <Button key={action.id} size="sm" variant={action.danger ? 'destructive' : 'secondary'} disabled={!!busy} data-bulk={action.id} onClick={() => void act(action)}>{action.icon}{action.label}</Button>)}
          <Button size="sm" variant="secondary" data-bulk="file" onClick={() => file(chosen)}><Download aria-hidden="true" />{t('list.file')}</Button>
          <button type="button" className="bos-list-drop" aria-label={t('list.none')} onClick={() => setTicked(new Set())}><X aria-hidden="true" /></button>
        </div> : null}
      </div>
    )}</BosFrame>
  )
}

function FilterMenuColumns<T>({ columns, hidden, onHidden, label }: { columns: Column<T>[]; hidden: string[]; onHidden: (hidden: string[]) => void; label: string }) {
  return (
    <details className="bos-list-columns" onKeyDown={(event) => { if (event.key === 'Escape') event.currentTarget.open = false }} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false }}>
      <summary aria-label={label} title={label}><Columns3 aria-hidden="true" /></summary>
      <div role="group" aria-label={label}>{columns.slice(1).map((column) => <label key={column.id}><input type="checkbox" checked={!hidden.includes(column.id)} onChange={(event) => onHidden(event.target.checked ? hidden.filter((id) => id !== column.id) : [...hidden, column.id])} />{column.header}</label>)}</div>
    </details>
  )
}
