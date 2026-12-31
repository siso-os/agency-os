// uihub: siso:bos-workspace-picker
// Choose a business or branch: emblems, last used first, unread work counts, search when there are many,
// windowed rendering for large lists, and a create-new action.
import { useMemo, useState, type ReactNode } from 'react'
import { ChevronRight, LogOut, Plus, Search } from 'lucide-react'
import { Button, Input, formatNumber } from '@siso-blocks/ui'
import { Emblem, Scene, type EmblemTone } from '../art/index.ts'
import { BosFrame, MoreRow, useWindow } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import {
  AccessErrorBanner,
  BrandMark,
  BusyIcon,
  DefaultRingBackdrop,
  brandLetters,
  classifyAccessError,
  type AccessError,
  type AccessPageShared,
} from './shell.tsx'
import './access.css'

export interface WorkspaceOption {
  id: string
  name: string
  /** Short line under the name, e.g. branch city or role. */
  note?: string
  mark?: ReactNode
  tone?: EmblemTone
  /** Unread or waiting work count; hidden when 0. */
  unread?: number
  /** Higher values sort first as most recently used. */
  lastUsedMs?: number
  /** Label shown next to the most recently used workspace. */
  lastUsedLabel?: string
}

export interface WorkspacePickerProps extends BosCommon, AccessPageShared {
  workspaces: WorkspaceOption[]
  /** Account currently signed in. */
  accountEmail?: string
  title?: string
  /** Automatically true when there are 6 or more workspaces. */
  searchable?: boolean
  onSelect?: (id: string) => Promise<void>
  onCreate?: () => void
  onSignOut?: () => void
}

export function WorkspacePicker({
  brand,
  behind,
  workspaces,
  accountEmail,
  title,
  searchable,
  error: externalError,
  busy: externalBusy,
  onSelect,
  onCreate,
  onSignOut,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: WorkspacePickerProps) {
  const t = useBosT()
  const [query, setQuery] = useState('')
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [localError, setLocalError] = useState<AccessError | null>(null)

  const activeError = externalError ?? localError
  const isBusy = Boolean(externalBusy || pendingId)
  const showSearch = searchable ?? workspaces.length >= 6

  const sorted = useMemo(() => {
    const copy = [...workspaces]
    copy.sort((a, b) => (b.lastUsedMs ?? 0) - (a.lastUsedMs ?? 0))
    return copy
  }, [workspaces])

  const lastId = sorted[0]?.lastUsedMs ? sorted[0].id : null
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return sorted
    return sorted.filter((ws) => ws.name.toLowerCase().includes(q) || (ws.note?.toLowerCase().includes(q) ?? false))
  }, [sorted, query])

  const { shown, total, step, showMore, hasMore } = useWindow(filtered, 8)

  const handleSelect = async (id: string) => {
    if (!onSelect || isBusy || readOnly) return
    setLocalError(null)
    setPendingId(id)
    try {
      await onSelect(id)
      if (typeof window !== 'undefined' && window.innerWidth <= 640) {
        window.scrollTo?.({ top: 0 })
      }
    } catch (err) {
      setLocalError(classifyAccessError(err, 'generic'))
    } finally {
      setPendingId(null)
    }
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('accPick.label')} height={500}>{() => (
      <main className={['bos bos-acc-page', className].filter(Boolean).join(' ')} data-layout="centre">
        <DefaultRingBackdrop behind={behind} />
        <section className="bos-acc-card bos-acc-card-wide">
          <BrandMark brand={brand} />

          <div className="bos-acc-head">
            <h1>{title ?? t('accPick.title')}</h1>
            {accountEmail ? <p dir="auto">{t('accPick.signedInAs', { email: accountEmail })}</p> : null}
          </div>

          <div className="bos-acc-stack">
            <AccessErrorBanner error={activeError} onRetry={onRetry} />

            {showSearch && workspaces.length > 0 ? (
              <div className="bos-acc-search-wrap">
                <Search className="bos-acc-search-icon" aria-hidden="true" />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('accPick.searchPlaceholder')}
                  aria-label={t('accPick.search')}
                  className="h-[42px] rounded-[10px] pl-9 pr-3 text-sm max-sm:h-[46px] max-sm:text-base"
                />
              </div>
            ) : null}

            {!workspaces.length ? (
              <div className="bos-acc-ws-empty">
                <Scene name="empty" width={116} />
                <b>{t('accPick.empty')}</b>
                <p>{t('accPick.emptyHint')}</p>
              </div>
            ) : !filtered.length ? (
              <div className="bos-acc-ws-empty">
                <Scene name="search" width={104} />
                <p>{t('accPick.noMatch')}</p>
              </div>
            ) : (
              <>
                <ul className="bos-acc-ws-list">
                  {shown.map((ws) => {
                    const isLast = ws.id === lastId
                    const unread = ws.unread ?? 0
                    const loadingRow = pendingId === ws.id
                    return (
                      <li key={ws.id}>
                        <button
                          type="button"
                          className="bos-acc-ws-row"
                          disabled={isBusy || readOnly}
                          onClick={() => void handleSelect(ws.id)}
                        >
                          {ws.mark ?? <Emblem shape="circle" mark={brandLetters(ws.name)} tone={ws.tone ?? 'action'} size={38} />}
                          <span className="bos-acc-ws-meta">
                            <span className="bos-acc-ws-name" dir="auto">{ws.name}</span>
                            <span className="bos-acc-ws-sub">
                              {isLast ? <span className="bos-acc-ws-last">{ws.lastUsedLabel ?? t('accPick.lastUsed')}</span> : null}
                              {ws.note ? <span dir="auto">{ws.note}</span> : null}
                            </span>
                          </span>
                          {unread > 0 ? (
                            <span className="bos-acc-ws-unread" aria-label={t('accPick.unread', { count: unread })}>
                              {formatNumber(unread)}
                            </span>
                          ) : <span />}
                          {loadingRow ? <BusyIcon /> : <ChevronRight className="bos-acc-ws-arrow" aria-hidden="true" />}
                        </button>
                      </li>
                    )
                  })}
                </ul>
                {hasMore ? <MoreRow shown={shown.length} total={total} step={step} onMore={showMore} /> : null}
              </>
            )}

            {onCreate && !readOnly ? (
              <Button
                type="button"
                variant="outline"
                className="h-[42px] w-full justify-center gap-2 rounded-[10px] text-sm font-medium max-sm:h-[46px]"
                disabled={isBusy}
                onClick={onCreate}
              >
                <Plus aria-hidden="true" />
                <span>{t('accPick.create')}</span>
              </Button>
            ) : null}
          </div>

          {onSignOut && !readOnly ? (
            <div className="bos-acc-ws-foot" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="bos-acc-back" onClick={onSignOut}>
                <LogOut aria-hidden="true" />
                <span>{t('accPick.signOut')}</span>
              </button>
            </div>
          ) : null}
        </section>
      </main>
    )}</BosFrame>
  )
}
