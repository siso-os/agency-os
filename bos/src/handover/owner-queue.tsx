// uihub: siso:bos-owner-queue
// "Only you can": everything stuck on the owner, oldest and dearest first, each with one decision and what it holds up.
// Answered in place with keyboard (J, K, Y, N) and an 8-second undo window. Never says "All clear" when a source failed.
import { useCallback, useMemo, useRef, useState } from 'react'
import { useAfter, useNow } from '../hooks/time.ts'
import { Check, RefreshCw, TriangleAlert, Undo2, X } from 'lucide-react'
import { Button, Money, StatusBadge, formatNumber } from '@siso-blocks/ui'
import { Scene } from '../art/scenes.tsx'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import {
  handoverMeterSummary,
  ownerQueueSummary,
  rankOwnerQueue,
  type HandoverMeterWeek,
  type QueueItem,
  type UnreadableSource,
} from './engine.ts'
import './handover.css'

export interface OwnerQueueProps extends BosCommon {
  /** Pending items waiting on the owner; pass null if the queue itself could not be read. */
  items: readonly QueueItem[] | null
  /** Sources that failed to load; never shows "All clear" while non-empty. */
  unreadableSources?: readonly UnreadableSource[]
  /** Retry reading a failed source. */
  onRetrySource?: (sourceId: string) => void
  /** Called with item and its version when the owner approves (Y) or refuses (N). */
  onDecide?: (item: QueueItem, verdict: 'approve' | 'refuse', version?: string) => void | 'ok' | 'conflict' | 'refused' | Promise<'ok' | 'conflict' | 'refused'>
  /** Called when the owner clicks Undo inside the 8-second window. */
  onUndo?: (item: QueueItem, verdict: 'approve' | 'refuse') => void | Promise<void>
  /** Weekly meter comparing work done by hand vs by helpers. */
  meter?: HandoverMeterWeek
  /** Override clock for deterministic tests. */
  undoSeconds?: number
}

interface PendingUndo {
  item: QueueItem
  verdict: 'approve' | 'refuse'
  expiresAtMs: number
}

export function OwnerQueue({
  items,
  unreadableSources = [],
  onRetrySource,
  onDecide,
  onUndo,
  meter,
  undoSeconds = 8,
  readOnly,
  status,
  why,
  onRetry,
  className,
}: OwnerQueueProps) {
  const t = useBosT()
  const [activeIndex, setActiveIndex] = useState(0)
  const [pendingUndo, setPendingUndo] = useState<PendingUndo | null>(null)
  const [hiddenIds, setHiddenIds] = useState<string[]>([])
  const [conflictNote, setConflictNote] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const nowMs = useNow(250, pendingUndo !== null)
  const containerRef = useRef<HTMLDivElement>(null)

  const visibleItems = useMemo(() => {
    if (items == null) return null
    const hidden = new Set(hiddenIds)
    return rankOwnerQueue(items.filter((item) => !hidden.has(item.id)))
  }, [items, hiddenIds])

  const summary = useMemo(() => ownerQueueSummary(visibleItems, unreadableSources), [visibleItems, unreadableSources])
  const win = useWindow(visibleItems ?? [], 8)
  const meterInfo = useMemo(() => (meter ? handoverMeterSummary(meter) : null), [meter])

  useAfter(pendingUndo, pendingUndo ? pendingUndo.expiresAtMs - Date.now() : 0, () => setPendingUndo(null))

  const safeActive = visibleItems && visibleItems.length > 0 ? Math.min(activeIndex, visibleItems.length - 1) : 0

  const handleDecide = useCallback(async (item: QueueItem, verdict: 'approve' | 'refuse') => {
    if (readOnly || busyId || !onDecide) return
    setConflictNote(null)
    setBusyId(item.id)
    try {
      const result = await onDecide(item, verdict, item.version)
      if (result === 'conflict') {
        setConflictNote(t('ho.queue.conflict'))
        return
      }
      if (result === 'refused') return
      setHiddenIds((prev) => [...prev, item.id])
      const now = Date.now()
      setPendingUndo({ item, verdict, expiresAtMs: now + undoSeconds * 1000 })
    } finally {
      setBusyId(null)
    }
  }, [busyId, onDecide, readOnly, t, undoSeconds])

  const handleUndo = useCallback(async () => {
    if (!pendingUndo) return
    const target = pendingUndo
    setPendingUndo(null)
    setHiddenIds((prev) => prev.filter((id) => id !== target.item.id))
    await onUndo?.(target.item, target.verdict)
  }, [onUndo, pendingUndo])

  const onKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!visibleItems || !visibleItems.length) return
    const tag = (event.target as HTMLElement | null)?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
    const key = event.key.toLowerCase()
    if (key === 'j') {
      event.preventDefault()
      setActiveIndex((i) => Math.min(visibleItems.length - 1, i + 1))
    } else if (key === 'k') {
      event.preventDefault()
      setActiveIndex((i) => Math.max(0, i - 1))
    } else if (key === 'y' && !readOnly && onDecide) {
      event.preventDefault()
      const current = visibleItems[safeActive]
      if (current) void handleDecide(current, 'approve')
    } else if (key === 'n' && !readOnly && onDecide) {
      event.preventDefault()
      const current = visibleItems[safeActive]
      if (current) void handleDecide(current, 'refuse')
    }
  }, [handleDecide, onDecide, readOnly, safeActive, visibleItems])

  const undoSecondsLeft = pendingUndo ? Math.max(0, Math.ceil((pendingUndo.expiresAtMs - nowMs) / 1000)) : 0

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('ho.queue.label')} height={260}>
      {() => (
        <section
          ref={containerRef}
          className={['bos bos-ho', className].filter(Boolean).join(' ')}
          aria-label={t('ho.queue.label')}
          tabIndex={0}
          onKeyDown={onKeyDown}
        >
          <header className="bos-ho-head">
            <div>
              <h3 className="bos-ho-title">{t('ho.queue.label')}</h3>
              <div className="bos-ho-q-meta">
                <span>
                  {summary.knownCount == null
                    ? t('ho.queue.unknownCount')
                    : t('ho.queue.count', { count: formatNumber(summary.knownCount) })}
                </span>
                {summary.overdueCount != null && summary.overdueCount > 0 ? (
                  <StatusBadge tone="crit">{t('ho.queue.overdue', { count: formatNumber(summary.overdueCount) })}</StatusBadge>
                ) : null}
                {summary.totalAtStakeMinor != null && summary.totalAtStakeMinor > 0 ? (
                  <span className="bos-ho-num">
                    {t('ho.queue.atStake', { amount: '' }).trim()}{' '}
                    <Money value={summary.totalAtStakeMinor} />
                  </span>
                ) : null}
              </div>
            </div>
            <div className="bos-ho-big" aria-live="polite">
              {summary.knownCount == null ? '—' : formatNumber(summary.knownCount)}
            </div>
          </header>

          {summary.hasBlindSpots ? (
            <div className="bos-ho-banner" data-tone="warn" role="alert">
              <div className="bos-ho-banner-text">
                <TriangleAlert size={15} aria-hidden="true" />
                <span>
                  <strong>{t('ho.queue.blindTitle')}.</strong> {t('ho.queue.blindHint')}
                  {unreadableSources.length > 0 ? ` (${unreadableSources.map((s) => `${s.name}: ${s.reason}`).join(' · ')})` : ''}
                </span>
              </div>
              {onRetrySource && unreadableSources[0] ? (
                <Button size="sm" variant="outline" onClick={() => onRetrySource(unreadableSources[0]!.id)}>
                  <RefreshCw size={13} aria-hidden="true" />
                  {t('ho.queue.retry')}
                </Button>
              ) : null}
            </div>
          ) : null}

          {conflictNote ? (
            <div className="bos-ho-banner" data-tone="crit" role="alert">
              <span className="bos-ho-banner-text">{conflictNote}</span>
            </div>
          ) : null}

          {pendingUndo ? (
            <div className="bos-ho-banner" data-tone="ok" role="status" aria-live="polite">
              <span className="bos-ho-banner-text">
                {t(pendingUndo.verdict === 'approve' ? 'ho.queue.decidedOk' : 'ho.queue.decidedNo', { title: pendingUndo.item.title })}
                {' · '}
                {t('ho.queue.secondsLeft', { s: formatNumber(undoSecondsLeft) })}
              </span>
              <Button size="sm" variant="outline" onClick={() => void handleUndo()}>
                <Undo2 size={13} aria-hidden="true" />
                {t('ho.queue.undo')}
              </Button>
            </div>
          ) : null}

          {!readOnly && visibleItems && visibleItems.length > 0 ? (
            <div className="bos-ho-q-keys">{t('ho.queue.keys')}</div>
          ) : null}

          {visibleItems == null ? (
            <div className="bos-ho-empty">
              <p>{t('ho.queue.unknownCount')}</p>
              {onRetry ? <Button size="sm" variant="outline" onClick={onRetry}>{t('ho.queue.retry')}</Button> : null}
            </div>
          ) : summary.isTrulyClear ? (
            <div className="bos-ho-empty">
              <Scene name="calm" width={120} />
              <p>{t('ho.queue.clear')}</p>
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="bos-ho-empty">
              <p>{t('ho.queue.blindHint')}</p>
            </div>
          ) : (
            <>
              <ul className="bos-ho-q-list">
                {win.shown.map((item, idx) => {
                  const active = idx === safeActive
                  const busy = busyId === item.id
                  return (
                    <li
                      key={item.id}
                      className="bos-ho-q-row"
                      data-active={active || undefined}
                      data-overdue={item.overdue || undefined}
                      data-row={item.id}
                      onClick={() => setActiveIndex(idx)}
                    >
                      <div className="bos-ho-q-main">
                        <div className="bos-ho-q-top">
                          <span className="bos-ho-q-name"><Trunc>{item.title}</Trunc></span>
                          <StatusBadge tone={item.overdue ? 'crit' : 'quiet'}>{item.kind}</StatusBadge>
                        </div>
                        <div className="bos-ho-q-sub">
                          <span><Trunc>{t('ho.queue.blocks', { target: item.blocks })}</Trunc></span>
                          {item.note ? <span><Trunc>{item.note}</Trunc></span> : null}
                        </div>
                      </div>
                      <div className="bos-ho-q-side">
                        {item.amountMinor != null ? (
                          <span className="bos-ho-q-amt"><Money value={item.amountMinor} /></span>
                        ) : null}
                        <span className="bos-ho-q-age" data-overdue={item.overdue || undefined}>
                          {item.daysWaiting <= 0
                            ? t('ho.queue.waitedToday')
                            : t('ho.queue.waited', { count: formatNumber(item.daysWaiting) })}
                        </span>
                        {!readOnly && onDecide ? (
                          <div className="bos-ho-btn-row">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              aria-label={`${t('ho.queue.refuse')} ${item.title}`}
                              onClick={(e) => { e.stopPropagation(); void handleDecide(item, 'refuse') }}
                            >
                              <X size={14} aria-hidden="true" />
                              {t('ho.queue.refuse')}
                            </Button>
                            <Button
                              size="sm"
                              disabled={busy}
                              aria-label={`${t('ho.queue.approve')} ${item.title}`}
                              onClick={(e) => { e.stopPropagation(); void handleDecide(item, 'approve') }}
                            >
                              <Check size={14} aria-hidden="true" />
                              {t('ho.queue.approve')}
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
              {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
            </>
          )}

          {meterInfo ? (
            <footer className="bos-ho-q-foot" aria-label={t('ho.queue.meterTitle')}>
              <div className="bos-ho-q-meter-head">
                <strong>{t('ho.queue.meterTitle')}</strong>
                <span className="bos-ho-muted bos-ho-num">
                  {t('ho.queue.manual')}: {formatNumber(meterInfo.manualCount)} · {t('ho.queue.helpers')}: {formatNumber(meterInfo.helperCount)}
                  {meterInfo.deltaPctPoints != null ? (
                    <> · {t('ho.queue.shareDelta', { delta: `${meterInfo.deltaPctPoints >= 0 ? '+' : ''}${meterInfo.deltaPctPoints}%` })}</>
                  ) : null}
                </span>
              </div>
              <div className="bos-ho-q-bar" role="img" aria-label={`${t('ho.queue.helpers')} ${meterInfo.helperShare != null ? Math.round(meterInfo.helperShare * 100) : 0}%`}>
                <i style={{ inlineSize: `${meterInfo.helperShare != null ? Math.round(meterInfo.helperShare * 100) : 0}%` }} />
              </div>
              {meter?.nextCandidate ? (
                <div className="bos-ho-q-meter-foot">
                  <span>{t('ho.queue.nextJob', { name: meter.nextCandidate.name, count: formatNumber(meter.nextCandidate.weeklyCount) })}</span>
                </div>
              ) : null}
            </footer>
          ) : null}
        </section>
      )}
    </BosFrame>
  )
}
