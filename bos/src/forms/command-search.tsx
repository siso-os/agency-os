// uihub: siso:bos-command-search
// Unified search across places, records, and actions. Composes ../parts/search-best.tsx CommandPalette (which wraps
// ui/src/command/arc.tsx). Enforces two rules: only items this person may open are shown, and record/document lookups
// fire only when the query contains a digit (so plain letters never hammer invoice/quote/waybill endpoints).
import { useMemo, useState, type ReactNode } from 'react'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import { CommandPalette } from '../parts/search-best.tsx'
import './forms.css'

export type SearchKind = 'place' | 'action' | 'record'

export interface SearchEntry {
  id: string
  kind: SearchKind
  label: string
  description?: string
  keywords?: string[]
  icon?: ReactNode
  shortcut?: string
  /** Required permission/module key; omitted means visible to everyone. */
  module?: string
  /** Codes or phone numbers for digit matching. */
  codes?: string[]
}

/** True when a query contains at least one ASCII digit. */
export const hasDigit = (query: string): boolean => /\d/.test(query)

/** Filter entries strictly to modules the current user is allowed to open. */
export function filterAllowedEntries(
  entries: readonly SearchEntry[],
  allowedModules?: ReadonlySet<string>,
): SearchEntry[] {
  if (!allowedModules) return [...entries]
  return entries.filter((e) => !e.module || allowedModules.has(e.module))
}

/** True only when a query holds a digit AND the person has access to at least one record module. */
export function shouldQueryRecords(
  query: string,
  allowedModules?: ReadonlySet<string>,
  recordModules?: readonly string[],
): boolean {
  if (!hasDigit(query)) return false
  if (!allowedModules || !recordModules?.length) return true
  return recordModules.some((m) => allowedModules.has(m))
}

export interface CommandSearchProps extends BosCommon {
  entries: readonly SearchEntry[]
  /** Modules this signed-in person is allowed to access. */
  allowedModules?: ReadonlySet<string>
  /** Modules whose remote lookup only triggers when the query contains a digit. */
  recordModules?: readonly string[]
  /** Fired only when `shouldQueryRecords` is true (query has a digit and user has access). */
  onSearchRecords?: (query: string) => void
  onSelect?: (entry: SearchEntry) => void
  onClose?: () => void
  searching?: boolean
  autoFocus?: boolean
}

export function CommandSearch({
  entries,
  allowedModules,
  recordModules,
  onSearchRecords,
  onSelect,
  onClose,
  searching = false,
  autoFocus = false,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: CommandSearchProps) {
  const t = useBosT()
  const [query, setQuery] = useState('')

  const allowed = useMemo(() => filterAllowedEntries(entries, allowedModules), [entries, allowedModules])
  const visible = useMemo(() => {
    const withDigits = hasDigit(query)
    return allowed.filter((e) => (e.kind === 'record' ? withDigits : true))
  }, [allowed, query])

  const groupLabel = (kind: SearchKind) =>
    kind === 'place' ? t('cmd.groupPlaces') : kind === 'action' ? t('cmd.groupActions') : t('cmd.groupRecords')

  const items = useMemo(
    () =>
      visible.map((e) => ({
        id: e.id,
        label: e.label,
        description: e.description,
        group: groupLabel(e.kind),
        keywords: [...(e.keywords ?? []), ...(e.codes ?? [])],
        icon: e.icon,
        shortcut: e.shortcut,
      })),
    [visible, t],
  )

  const handleQuery = (next: string) => {
    setQuery(next)
    if (onSearchRecords && shouldQueryRecords(next, allowedModules, recordModules)) {
      onSearchRecords(next)
    }
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('cmd.label')} height={260}>{() => (
      <div className={['bos bos-cmd', className].filter(Boolean).join(' ')}>
        <CommandPalette
          items={items}
          label={t('cmd.label')}
          placeholder={t('cmd.placeholder')}
          emptyTitle={t('cmd.empty')}
          emptyHint={t('cmd.digitHint')}
          autoFocus={autoFocus}
          onClose={onClose}
          onQueryChange={handleQuery}
          onSelect={(item) => {
            if (readOnly) return
            const found = allowed.find((e) => e.id === item.id)
            if (found) onSelect?.(found)
          }}
          footer={
            <div className="bos-cmd-foot">
              <span>{searching ? t('cmd.searching') : hasDigit(query) ? t('cmd.noAccess') : t('cmd.digitHint')}</span>
            </div>
          }
        />
      </div>
    )}</BosFrame>
  )
}
