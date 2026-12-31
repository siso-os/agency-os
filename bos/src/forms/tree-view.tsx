// uihub: siso:bos-tree-view
// Keyboard-navigable generic tree view (ArrowRight expand, ArrowLeft collapse/parent, ArrowDown/Up visible rows,
// Home/End). Orphans and loops (including multi-node cycles) become roots via tree-engine.ts so zero nodes vanish.
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { ChevronDown, ChevronRight, Folder, FolderOpen } from 'lucide-react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import { buildTree, visibleRows, type TreeItem } from './tree-engine.ts'
import './forms.css'

export interface TreeViewProps extends BosCommon {
  items: readonly TreeItem[]
  selectedId?: string | null
  onSelect?: (id: string) => void
  defaultExpanded?: readonly string[]
  label?: string
}

export function TreeView({
  items,
  selectedId = null,
  onSelect,
  defaultExpanded,
  label,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: TreeViewProps) {
  const t = useBosT()
  const tree = useMemo(() => buildTree(items), [items])
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(defaultExpanded ?? tree.roots))
  const [activeId, setActiveId] = useState<string | null>(selectedId ?? tree.roots[0] ?? null)
  const rowRefs = useRef(new Map<string, HTMLLIElement>())

  const hadRepair = useMemo(
    () => items.some((n) => (n.parentId ?? null) !== (tree.parentOf.get(n.id) ?? null)),
    [items, tree],
  )
  const rows = useMemo(() => visibleRows(tree, expanded), [tree, expanded])
  const focusRow = (id: string) => {
    setActiveId(id)
    rowRefs.current.get(id)?.focus()
  }

  const toggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLLIElement>, idx: number) => {
    const row = rows[idx]
    if (!row) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      const next = rows[idx + 1]
      if (next) focusRow(next.id)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      const prev = rows[idx - 1]
      if (prev) focusRow(prev.id)
    } else if (e.key === 'Home') {
      e.preventDefault()
      if (rows[0]) focusRow(rows[0].id)
    } else if (e.key === 'End') {
      e.preventDefault()
      const last = rows[rows.length - 1]
      if (last) focusRow(last.id)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      if (row.hasChildren && !row.expanded) {
        setExpanded((prev) => new Set(prev).add(row.id))
      } else if (row.hasChildren && row.expanded) {
        const child = rows[idx + 1]
        if (child && child.parentId === row.id) focusRow(child.id)
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      if (row.hasChildren && row.expanded) {
        setExpanded((prev) => {
          const next = new Set(prev)
          next.delete(row.id)
          return next
        })
      } else if (row.parentId) {
        focusRow(row.parentId)
      }
    } else if ((e.key === 'Enter' || e.key === ' ') && !readOnly && !row.item.disabled) {
      e.preventDefault()
      onSelect?.(row.id)
    }
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={label ?? t('trv.label')} height={200}>{() => (
      <div className={['bos bos-trv', className].filter(Boolean).join(' ')}>
        {hadRepair ? <p className="bos-trv-note">{t('trv.rootNote')}</p> : null}
        {!rows.length ? (
          <p style={{ margin: 0, color: 'var(--sys-ink-muted)' }}>{t('trv.empty')}</p>
        ) : (
          <ul className="bos-trv-list" role="tree" aria-label={label ?? t('trv.label')}>
            {rows.map((row, idx) => {
              const isSelected = selectedId === row.id
              const isActive = (activeId ?? rows[0]?.id) === row.id
              return (
                <li
                  key={row.id}
                  ref={(el) => { if (el) rowRefs.current.set(row.id, el); else rowRefs.current.delete(row.id) }}
                  role="treeitem"
                  aria-level={row.depth + 1}
                  aria-expanded={row.hasChildren ? row.expanded : undefined}
                  aria-selected={isSelected}
                  tabIndex={isActive ? 0 : -1}
                  className="bos-trv-row"
                  data-active={isActive}
                  style={{ paddingInlineStart: 8 + row.depth * 20 }}
                  onKeyDown={(e) => onKeyDown(e, idx)}
                  onClick={() => {
                    setActiveId(row.id)
                    if (!readOnly && !row.item.disabled) onSelect?.(row.id)
                  }}
                >
                  {row.hasChildren ? (
                    <button
                      type="button"
                      className="bos-trv-toggle"
                      tabIndex={-1}
                      aria-label={row.expanded ? t('trv.collapse', { name: row.item.label }) : t('trv.expand', { name: row.item.label })}
                      onClick={(e) => { e.stopPropagation(); toggle(row.id) }}
                    >
                      {row.expanded ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
                    </button>
                  ) : (
                    <span className="bos-trv-spacer" aria-hidden="true" />
                  )}
                  {row.hasChildren ? (
                    row.expanded ? <FolderOpen size={15} aria-hidden="true" /> : <Folder size={15} aria-hidden="true" />
                  ) : null}
                  <span className="bos-trv-label">{row.item.label}</span>
                  {row.item.count != null ? <span className="bos-trv-count">{formatNumber(row.item.count)}</span> : null}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    )}</BosFrame>
  )
}
