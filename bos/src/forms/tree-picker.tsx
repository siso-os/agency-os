// uihub: siso:bos-tree-picker
// Searchable tree picker with tri-state branch checkboxes (or single select), removable path chips, and cycle/orphan safety.
import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, X } from 'lucide-react'
import { Button, Input, formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import { buildTree, checkState, pathOf, searchTree, toggleSelection, visibleRows, type TreeItem } from './tree-engine.ts'
import './forms.css'

export interface TreePickerProps extends BosCommon {
  items: readonly TreeItem[]
  value: readonly string[]
  onChange: (ids: string[]) => void
  single?: boolean
  defaultExpanded?: readonly string[]
  label?: string
}

export function TreePicker({
  items,
  value,
  onChange,
  single = false,
  defaultExpanded,
  label,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: TreePickerProps) {
  const t = useBosT()
  const tree = useMemo(() => buildTree(items), [items])
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(defaultExpanded ?? tree.roots))
  const found = useMemo(() => searchTree(tree, query), [tree, query])
  const selected = useMemo(() => new Set(value), [value])
  const rows = useMemo(() => visibleRows(tree, expanded, found?.visible ?? null), [tree, expanded, found])

  const flip = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const choose = (id: string) => {
    if (readOnly) return
    onChange(single ? (selected.has(id) ? [] : [id]) : [...toggleSelection(tree, selected, id)])
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={label ?? t('trp.label')} height={240}>{() => (
      <div className={['bos bos-trp', className].filter(Boolean).join(' ')}>
        <div className="bos-trp-chips">
          {value.length === 0 ? <span style={{ fontSize: 12, color: 'var(--sys-ink-muted)' }}>{t('trp.none')}</span> : null}
          {value.map((id) => {
            const p = pathOf(tree, id)
            return (
              <span key={id} className="bos-tag-chip">
                <span>{p}</span>
                {!readOnly ? (
                  <button type="button" aria-label={t('trp.remove', { name: p })} onClick={() => choose(id)}>
                    <X size={13} aria-hidden="true" />
                  </button>
                ) : null}
              </span>
            )
          })}
          {!readOnly && value.length > 1 ? (
            <Button size="sm" variant="outline" onClick={() => onChange([])}>{t('trp.clear')}</Button>
          ) : null}
        </div>
        {!readOnly ? (
          <Input
            type="search"
            aria-label={t('trp.search')}
            placeholder={t('trp.search')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        ) : null}
        <ul className="bos-trv-list" role="tree" aria-multiselectable={!single} aria-label={label ?? t('trp.label')}>
          {rows.map((row) => {
            const state = single ? (selected.has(row.id) ? 'on' : 'off') : checkState(tree, selected, row.id)
            return (
              <li
                key={row.id}
                role="treeitem"
                aria-level={row.depth + 1}
                aria-expanded={row.hasChildren ? row.expanded : undefined}
                aria-selected={state === 'on'}
                className="bos-trv-row"
                style={{ paddingInlineStart: 8 + row.depth * 20 }}
              >
                {row.hasChildren ? (
                  <button
                    type="button"
                    className="bos-trv-toggle"
                    disabled={!!found}
                    aria-label={row.expanded ? t('trv.collapse', { name: row.item.label }) : t('trv.expand', { name: row.item.label })}
                    onClick={() => flip(row.id)}
                  >
                    {row.expanded ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
                  </button>
                ) : (
                  <span className="bos-trv-spacer" aria-hidden="true" />
                )}
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minInlineSize: 0, cursor: readOnly ? 'default' : 'pointer' }}>
                  <input
                    className="bos-trp-check"
                    type={single ? 'radio' : 'checkbox'}
                    name={single ? 'bos-trp-pick' : undefined}
                    checked={state === 'on'}
                    disabled={readOnly || row.item.disabled}
                    ref={(el) => { if (el && !single) el.indeterminate = state === 'some' }}
                    onChange={() => choose(row.id)}
                  />
                  <span className="bos-trv-label" data-hit={found?.hits.has(row.id) || undefined}>{row.item.label}</span>
                </label>
                {row.item.count != null ? <span className="bos-trv-count">{formatNumber(row.item.count)}</span> : null}
              </li>
            )
          })}
          {found && found.hits.size === 0 ? (
            <li style={{ padding: 10, fontSize: 13, color: 'var(--sys-ink-muted)' }}>{t('trp.noMatch')}</li>
          ) : null}
        </ul>
      </div>
    )}</BosFrame>
  )
}
