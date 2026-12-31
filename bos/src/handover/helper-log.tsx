// uihub: siso:bos-helper-log
// "What my helper did": grouped by day, each act in one line with cost, confidence, who allowed it, and undo while
// it can still be undone. Filter by helper and outcome. Stale proposals nobody will answer sit in one band with
// one key to close them all and an honest line about any that stayed.
import { useMemo, useState } from 'react'
import { useNow } from '../hooks/time.ts'
import { Archive, ListFilter, Undo2 } from 'lucide-react'
import { Button, Money, StatusBadge, formatNumber } from '@siso-blocks/ui'
import { Scene } from '../art/scenes.tsx'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { sayTick as sayDay } from '../charts/plot.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import {
  actionUndoState,
  closeStaleProposals,
  filterHelperLog,
  groupHelperLogByDay,
  type CloseStaleResult,
  type HelperLogEntry,
  type HelperLogOutcome,
  type StaleProposal,
} from './engine.ts'
import './handover.css'

export interface HelperLogProps extends BosCommon {
  entries: readonly HelperLogEntry[]
  /** Stale proposals collected in one band at the top. */
  staleProposals?: readonly StaleProposal[]
  /** Called to undo a single recent entry while its undo window is open. */
  onUndo?: (entry: HelperLogEntry) => void | Promise<void>
  /** Called when the user closes all stale proposals at once. */
  onCloseAllStale?: (ids: string[]) => void | Promise<CloseStaleResult | void>
  /** Deterministic clock override for tests & showroom. */
  nowMs?: number
}

const OUTCOME_TONE: Record<HelperLogOutcome, 'ok' | 'quiet' | 'warn' | 'crit'> = {
  done: 'ok',
  undone: 'quiet',
  partial: 'warn',
  refused: 'crit',
  failed: 'crit',
  stale: 'warn',
}

export function HelperLog({
  entries,
  staleProposals = [],
  onUndo,
  onCloseAllStale,
  nowMs: fixedNowMs,
  readOnly,
  status,
  why,
  onRetry,
  className,
}: HelperLogProps) {
  const t = useBosT()
  const [helperFilter, setHelperFilter] = useState('all')
  const [outcomeFilter, setOutcomeFilter] = useState<HelperLogOutcome | 'all'>('all')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [staleResult, setStaleResult] = useState<CloseStaleResult | null>(null)
  const [closingStale, setClosingStale] = useState(false)

  const tickNow = useNow(1000, fixedNowMs == null && entries.some((e) => e.undoUntilMs != null && e.undoUntilMs > Date.now())), now = fixedNowMs ?? tickNow

  const helpers = useMemo(() => [...new Set(entries.map((e) => e.helper))].sort(), [entries])
  const filtered = useMemo(
    () => filterHelperLog(entries, { helper: helperFilter, outcome: outcomeFilter }),
    [entries, helperFilter, outcomeFilter],
  )
  const win = useWindow(filtered, 25)
  const days = useMemo(() => groupHelperLogByDay(win.shown), [win.shown])

  const handleCloseAllStale = async () => {
    if (readOnly || closingStale || !staleProposals.length) return
    setClosingStale(true)
    try {
      const localResult = closeStaleProposals(staleProposals)
      const returned = onCloseAllStale ? await onCloseAllStale(localResult.closedIds) : undefined
      setStaleResult(returned ?? localResult)
    } finally {
      setClosingStale(false)
    }
  }

  const handleUndo = async (entry: HelperLogEntry) => {
    if (readOnly || busyId || !onUndo) return
    setBusyId(entry.id)
    try {
      await onUndo(entry)
    } finally {
      setBusyId(null)
    }
  }

  const openStaleCount = staleResult ? staleResult.remaining.length : staleProposals.length

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('ho.log.label')} height={280}>
      {() => (
        <section className={['bos bos-ho', className].filter(Boolean).join(' ')} aria-label={t('ho.log.label')}>
          <header className="bos-ho-head">
            <h3 className="bos-ho-title">{t('ho.log.label')}</h3>
            <span className="bos-ho-muted bos-ho-num">{formatNumber(filtered.length)}</span>
          </header>

          {openStaleCount > 0 ? (
            <div className="bos-ho-log-stale" role="status">
              <span className="bos-ho-banner-text">
                <Archive size={15} aria-hidden="true" />
                <span>
                  {staleResult
                    ? `${t('ho.log.closedStale', { closed: formatNumber(staleResult.closedIds.length) })} ${t('ho.log.stayedStale', { left: formatNumber(staleResult.remaining.length), reason: staleResult.firstReason ?? '—' })}`
                    : t('ho.log.staleBand', { count: formatNumber(staleProposals.length) })}
                </span>
              </span>
              {!readOnly && !staleResult ? (
                <Button size="sm" variant="outline" disabled={closingStale} onClick={() => void handleCloseAllStale()}>
                  {t('ho.log.closeAllStale', { count: formatNumber(staleProposals.length) })}
                </Button>
              ) : null}
            </div>
          ) : staleResult ? (
            <div className="bos-ho-banner" data-tone="ok" role="status">
              <span className="bos-ho-banner-text">
                {t('ho.log.closedStale', { closed: formatNumber(staleResult.closedIds.length) })}
              </span>
            </div>
          ) : null}

          <div className="bos-ho-log-filters">
            <ListFilter size={15} aria-hidden="true" />
            <select
              className="bos-ho-select"
              aria-label={t('ho.log.filterHelper')}
              value={helperFilter}
              onChange={(e) => setHelperFilter(e.target.value)}
            >
              <option value="all">{t('ho.log.allHelpers')}</option>
              {helpers.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
            <select
              className="bos-ho-select"
              aria-label={t('ho.log.filterOutcome')}
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value as HelperLogOutcome | 'all')}
            >
              <option value="all">{t('ho.log.allOutcomes')}</option>
              {(['done', 'undone', 'partial', 'refused', 'failed', 'stale'] as const).map((o) => (
                <option key={o} value={o}>{t(`ho.log.outcome.${o}`)}</option>
              ))}
            </select>
            {(helperFilter !== 'all' || outcomeFilter !== 'all') ? (
              <Button size="sm" variant="ghost" onClick={() => { setHelperFilter('all'); setOutcomeFilter('all') }}>
                {t('ho.log.clearFilters')}
              </Button>
            ) : null}
          </div>

          {!days.length ? (
            <div className="bos-ho-empty">
              <Scene name="empty" width={112} />
              <p>{t('ho.log.empty')}</p>
            </div>
          ) : (
            <>
              {days.map((group) => (
                <div key={group.day} className="bos-ho-log-day">
                  <div className="bos-ho-log-day-head">
                    <span>{sayDay(group.day)}</span>
                    <span className="bos-ho-num">
                      {t('ho.log.dayCost', { amount: '' }).trim()} <Money value={group.totalCostMinor} />
                    </span>
                  </div>
                  <ul className="bos-ho-log-list">
                    {group.entries.map((entry) => {
                      const undo = actionUndoState(entry.undoUntilMs, now)
                      const canUndoNow = !readOnly && entry.outcome === 'done' && undo.canUndo && Boolean(onUndo)
                      return (
                        <li key={entry.id} className="bos-ho-log-row" data-entry={entry.id}>
                          <span className="bos-ho-log-time">{entry.time}</span>
                          <div className="bos-ho-log-mid">
                            <span className="bos-ho-log-summary"><Trunc>{entry.summary}</Trunc></span>
                            <span className="bos-ho-log-meta">
                              <span>{entry.helper}</span>
                              <span>{t('ho.log.allowedBy', { who: entry.allowedBy })}</span>
                              {entry.confidence != null ? (
                                <span>{t('ho.log.sure', { pct: Math.round(entry.confidence * 100) })}</span>
                              ) : null}
                            </span>
                          </div>
                          <div className="bos-ho-log-end">
                            <span className="bos-ho-muted bos-ho-num"><Money value={entry.costMinor} /></span>
                            <StatusBadge tone={OUTCOME_TONE[entry.outcome]}>
                              {t(`ho.log.outcome.${entry.outcome}`)}
                            </StatusBadge>
                            {canUndoNow ? (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busyId === entry.id}
                                onClick={() => void handleUndo(entry)}
                              >
                                <Undo2 size={13} aria-hidden="true" />
                                {t('ho.log.undoLeft', { time: undo.label })}
                              </Button>
                            ) : null}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
              {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
            </>
          )}
        </section>
      )}
    </BosFrame>
  )
}
