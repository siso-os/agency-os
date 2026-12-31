// origin: siso build. Filter a table by column: one button (an icon at the end of the table's head until it is
// used, ./dense.css; it took a row of its own above every table until) that opens the
// fields (words to find, values to tick, a from–to range for numbers, money and dates), a chip for each filter that is on
// (tap it to drop that one) and "Xoá lọc" for all of them. The fields open in the page, under the bar, the same on a phone
// and a laptop: no overlay to dismiss and nothing hidden behind a hover. The rules are in ./table-filters.ts.
import { useId, type ReactNode } from 'react'
import { ListFilter, X } from 'lucide-react'
import { formatNumber } from '@siso-blocks/ui'
import { useLayerT } from './layer-words.ts'
import { choices, describe, isActive, type FilterKind } from './table-filters.ts'
import type { ColumnFilterState } from './table-memory.ts'
import './data-table-filter.css'

export interface FilterItem { id: string; name: string; kind: FilterKind; values: readonly (string | number | null | undefined)[] }
export type Filters = Record<string, ColumnFilterState>

export function ColumnFilterBar({ items, filters, onChange, onClear, open, onToggle }: {
  items: FilterItem[]; filters: Filters; onChange: (id: string, next: ColumnFilterState) => void; onClear: () => void
  open: boolean; onToggle: () => void
}) {
  const t = useLayerT()
  const panel = useId()
  const on = items.filter((item) => isActive(filters[item.id]))
  const words = { from: t('dt.from'), to: t('dt.to'), blank: t('dt.blank') }
  return (
    <div className="desk-dtf" data-open={open || undefined} data-quiet={!open && !on.length ? '' : undefined}>
      <div className="desk-dtf-bar">
        <button type="button" className="kit-dt-link desk-dtf-toggle" aria-expanded={open} aria-controls={panel} title={t('dt.filters')} onClick={onToggle}>
          <ListFilter size={16} aria-hidden="true" /><span>{on.length ? t('dt.filtersN', { n: on.length }) : t('dt.filters')}</span>
        </button>
        {on.map((item) => (
          <button key={item.id} type="button" className="desk-dtf-chip" aria-label={t('dt.remove', { col: item.name })} onClick={() => onChange(item.id, {})}>
            <span className="desk-dtf-chip-text"><b>{item.name}</b> {describe(filters[item.id]!, item.kind, words)}</span>
            <X size={14} aria-hidden="true" />
          </button>
        ))}
        {on.length ? <button type="button" className="kit-dt-link" onClick={onClear}>{t('dt.clear')}</button> : null}
      </div>
      {open ? (
        <div id={panel} className="desk-dtf-panel" role="group" aria-label={t('dt.panel')}>
          {items.map((item) => <Field key={item.id} item={item} value={filters[item.id] ?? {}} onChange={(next) => onChange(item.id, next)} />)}
        </div>
      ) : null}
    </div>
  )
}

function Field({ item, value, onChange }: { item: FilterItem; value: ColumnFilterState; onChange: (next: ColumnFilterState) => void }) {
  const t = useLayerT()
  const id = useId()
  let body: ReactNode
  if (item.kind === 'text') {
    body = <input id={id} className="desk-dtf-input" type="search" value={value.text ?? ''} placeholder={t('dt.contains')} onChange={(e) => onChange({ text: e.target.value })} />
  } else if (item.kind === 'select') {
    const pick = value.pick ?? []
    const flip = (v: string) => onChange({ pick: pick.includes(v) ? pick.filter((p) => p !== v) : [...pick, v] })
    body = (
      <div className="desk-dtf-picks" role="group" aria-labelledby={`${id}-name`}>
        {choices(item.values).map((c) => (
          <label key={c.value} className="desk-dtf-pick">
            <input type="checkbox" checked={pick.includes(c.value)} onChange={() => flip(c.value)} />
            <span>{c.value || t('dt.blank')} <span className="desk-dtf-count">{formatNumber(c.count)}</span></span>
          </label>
        ))}
      </div>
    )
  } else {
    const date = item.kind === 'date'
    const set = (key: 'min' | 'max', v: string) => onChange({ ...value, [key]: v })
    body = (
      <div className="desk-dtf-range">
        <input className="desk-dtf-input" type={date ? 'date' : 'text'} inputMode={date ? undefined : 'decimal'} placeholder={t('dt.min')} value={value.min ?? ''} onChange={(e) => set('min', e.target.value)} aria-label={`${item.name}: ${t('dt.min')}`} />
        <input className="desk-dtf-input" type={date ? 'date' : 'text'} inputMode={date ? undefined : 'decimal'} placeholder={t('dt.max')} value={value.max ?? ''} onChange={(e) => set('max', e.target.value)} aria-label={`${item.name}: ${t('dt.max')}`} />
      </div>
    )
  }
  return (
    <div className="desk-dtf-field" data-kind={item.kind}>
      {item.kind === 'select' ? <span id={`${id}-name`} className="desk-dtf-name">{item.name}</span>
        : item.kind === 'text' ? <label htmlFor={id} className="desk-dtf-name">{item.name}</label>
        : <span className="desk-dtf-name">{item.name}</span>}
      {body}
    </div>
  )
}
