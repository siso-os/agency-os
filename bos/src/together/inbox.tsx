// uihub: siso:bos-inbox
// Everything that needs a person in one triage list on the left, the thing itself on the right. Grouped by what it is
// about (approvals, questions, orders, exceptions), never by which app sent it. J/K move, E finishes, Enter opens.
// Actions undo for eight seconds; a source that failed says so in its own place and is never shown as empty.
import { useCallback, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useTimer } from '../hooks/time.ts'
import {
  Archive,
  ArrowLeft,
  Check,
  Clock,
  CornerUpLeft,
  RotateCcw,
  Search,
  TriangleAlert,
  Undo2,
  UserPlus,
  X,
} from 'lucide-react'
import { Button, StatusBadge, formatMoney, type Tone } from '@siso-blocks/ui'
import { Scene } from '../art/scenes.tsx'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Composer } from './composer.tsx'
import { ActorMark, TOGETHER_UNDO_MS, formatClock, formatDayShort, joinCls, type TogetherActor } from './shared.tsx'
import './together.css'

export type InboxSubject = 'approval' | 'question' | 'order' | 'exception' | 'update'

export interface InboxSourceState {
  id: string
  name: string
  failed?: boolean
  error?: string
  onRetry?: () => void
}

export interface InboxItem {
  id: string
  subject: InboxSubject
  title: string
  summary: string
  /** Longer body shown in the detail pane. */
  body?: string
  from: TogetherActor
  at: string
  source?: string
  /** Record reference, e.g. "ORD-4821". */
  refCode?: string
  /** Optional integer money impact. */
  amount?: number
  tone?: Tone
  unread?: boolean
  assignee?: TogetherActor
  /** Structured key/value context facts. */
  facts?: { label: string; value: string }[]
  /** Extra content rendered inside the detail pane. */
  extra?: ReactNode
}

export interface InboxActionEvent {
  item: InboxItem
  kind: 'approve' | 'reply' | 'assign' | 'snooze' | 'done'
  note?: string
  assigneeId?: string
  snoozeUntil?: string
}

export interface InboxProps extends BosCommon {
  items: InboxItem[]
  /** People who can be assigned items. */
  people?: TogetherActor[]
  /** Per-source health so failures stay honest and never masquerade as "all clear". */
  sources?: InboxSourceState[]
  /** Optional external undo delay override (default 8000 ms). */
  undoMs?: number
  selectedId?: string | null
  onSelect?: (id: string | null) => void
  onAction?: (event: InboxActionEvent) => void
  onUndo?: (event: InboxActionEvent) => void
  /** Headline shown above the list. */
  title?: string
  /** Custom reply composer slot (filled with Composer when used inside apps). */
  renderReply?: (args: { item: InboxItem; value: string; onChange: (v: string) => void; onSubmit: () => void }) => ReactNode
}

const SUBJECT_ORDER: InboxSubject[] = ['approval', 'exception', 'question', 'order', 'update']

interface UndoRecord {
  id: string
  label: string
  event: InboxActionEvent
  startedAt: number
}

export function Inbox({
  items,
  people = [],
  sources = [],
  undoMs = TOGETHER_UNDO_MS,
  selectedId,
  onSelect,
  onAction,
  onUndo,
  title,
  renderReply,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: InboxProps) {
  const t = useBosT()
  const [filter, setFilter] = useState<'all' | InboxSubject>('all')
  const [query, setQuery] = useState('')
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(() => new Set())
  const [approvedIds, setApprovedIds] = useState<ReadonlySet<string>>(() => new Set())
  const [localSelected, setLocalSelected] = useState<string | null>(items[0]?.id ?? null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [replyOpen, setReplyOpen] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [assignOpen, setAssignOpen] = useState(false)
  const [snoozeOpen, setSnoozeOpen] = useState(false)
  const [undoBar, setUndoBar] = useState<UndoRecord | null>(null)
  const undoTimer = useTimer()
  const listRef = useRef<HTMLDivElement>(null)
  const detailRef = useRef<HTMLElement>(null)

  const failedSources = useMemo(() => sources.filter((s) => s.failed), [sources])
  const liveItems = useMemo(() => items.filter((item) => !hiddenIds.has(item.id)), [items, hiddenIds])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return liveItems.filter((item) => {
      if (filter !== 'all' && item.subject !== filter) return false
      if (!q) return true
      return `${item.title} ${item.summary} ${item.from.name} ${item.refCode ?? ''}`.toLowerCase().includes(q)
    })
  }, [liveItems, filter, query])

  const subjectCounts = useMemo(() => {
    const map: Record<InboxSubject, number> = { approval: 0, exception: 0, question: 0, order: 0, update: 0 }
    for (const item of liveItems) map[item.subject]++
    return map
  }, [liveItems])

  const grouped = useMemo(() => {
    const groups: { subject: InboxSubject; rows: InboxItem[] }[] = []
    for (const subject of SUBJECT_ORDER) {
      const rows = filtered.filter((item) => item.subject === subject)
      if (rows.length) groups.push({ subject, rows })
    }
    return groups
  }, [filtered])

  const flatRows = useMemo(() => grouped.flatMap((g) => g.rows), [grouped])
  const win = useWindow(flatRows, 40)
  const shownSet = useMemo(() => new Set(win.shown.map((r) => r.id)), [win.shown])

  const activeId = selectedId !== undefined ? selectedId : localSelected
  const activeItem = useMemo(
    () => flatRows.find((r) => r.id === activeId) ?? flatRows[0] ?? null,
    [flatRows, activeId],
  )

  const setSelected = useCallback((id: string | null) => {
    if (selectedId === undefined) setLocalSelected(id)
    onSelect?.(id)
  }, [selectedId, onSelect])

  const scheduleUndo = useCallback((label: string, event: InboxActionEvent) => {
    setUndoBar({ id: `${event.item.id}-${Date.now()}`, label, event, startedAt: Date.now() })
    undoTimer.start(() => setUndoBar(null), undoMs)
  }, [undoMs, undoTimer])

  const commitUndo = useCallback(() => {
    if (!undoBar) return
    undoTimer.stop()
    const { event } = undoBar
    if (event.kind === 'done' || event.kind === 'snooze') {
      setHiddenIds((prev) => {
        const next = new Set(prev)
        next.delete(event.item.id)
        return next
      })
      setSelected(event.item.id)
    } else if (event.kind === 'approve') {
      setApprovedIds((prev) => {
        const next = new Set(prev)
        next.delete(event.item.id)
        return next
      })
    }
    onUndo?.(event)
    setUndoBar(null)
  }, [undoBar, onUndo, setSelected])

  const act = useCallback((kind: InboxActionEvent['kind'], extra: Partial<InboxActionEvent> = {}) => {
    if (!activeItem || readOnly) return
    const event: InboxActionEvent = { item: activeItem, kind, ...extra }
    onAction?.(event)
    if (kind === 'done' || kind === 'snooze') {
      const idx = flatRows.findIndex((r) => r.id === activeItem.id)
      const next = flatRows[idx + 1] ?? flatRows[idx - 1] ?? null
      setHiddenIds((prev) => new Set([...prev, activeItem.id]))
      setSelected(next?.id ?? null)
      setMobileOpen(false)
      setReplyOpen(false)
      setAssignOpen(false)
      setSnoozeOpen(false)
      scheduleUndo(
        kind === 'done' ? t('inbox.undoneDone', { title: activeItem.title }) : t('inbox.undoneSnooze', { title: activeItem.title }),
        event,
      )
    } else if (kind === 'approve') {
      setApprovedIds((prev) => new Set([...prev, activeItem.id]))
      scheduleUndo(t('inbox.undoneApprove', { title: activeItem.title }), event)
    } else if (kind === 'reply') {
      setReplyText('')
      setReplyOpen(false)
    } else if (kind === 'assign') {
      setAssignOpen(false)
      scheduleUndo(t('inbox.undoneAssign', { title: activeItem.title }), event)
    }
  }, [activeItem, readOnly, onAction, flatRows, setSelected, scheduleUndo, t])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const tag = (event.target as HTMLElement | null)?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (event.target as HTMLElement | null)?.isContentEditable) return
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const k = event.key.toLowerCase()
    if (k === 'j' || k === 'k') {
      if (!flatRows.length) return
      event.preventDefault()
      const idx = activeItem ? flatRows.findIndex((r) => r.id === activeItem.id) : 0
      const nextIdx = k === 'j' ? Math.min(flatRows.length - 1, idx + 1) : Math.max(0, idx - 1)
      const target = flatRows[nextIdx]
      if (target) {
        setSelected(target.id)
        listRef.current?.querySelector<HTMLButtonElement>(`[data-inbox-row="${CSS.escape(target.id)}"]`)?.scrollIntoView({ block: 'nearest' })
      }
    } else if (k === 'e' && activeItem && !readOnly) {
      event.preventDefault()
      act('done')
    } else if (k === 'enter' && activeItem) {
      const target = event.target as HTMLElement | null
      if (target?.tagName === 'BUTTON' || target?.tagName === 'A') return
      event.preventDefault()
      setMobileOpen(true)
      detailRef.current?.focus()
    } else if (k === 'escape' && mobileOpen) {
      setMobileOpen(false)
    }
  }

  const subjectLabel = (s: InboxSubject) => t(`inbox.subject.${s}`)

  const effectiveStatus = (status ?? 'ready') === 'ready' && !items.length && !failedSources.length ? 'empty' : status

  const renderEmpty = () => {
    if (failedSources.length > 0 && !liveItems.length) {
      return (
        <div className="bos-inbox-calm" role="alert">
          <Scene name="offline" width={144} />
          <h3>{t('inbox.sourcesDownTitle')}</h3>
          <p>{t('inbox.sourcesDownWhy', { names: failedSources.map((s) => s.name).join(', ') })}</p>
        </div>
      )
    }
    if (query.trim() || filter !== 'all') {
      return (
        <div className="bos-inbox-calm">
          <Scene name="search" width={132} />
          <h3>{t('inbox.noMatch')}</h3>
          <Button size="sm" variant="outline" onClick={() => { setQuery(''); setFilter('all') }}>{t('inbox.clearFilter')}</Button>
        </div>
      )
    }
    return (
      <div className="bos-inbox-calm">
        <Scene name="calm" width={156} />
        <h3>{t('inbox.calmTitle')}</h3>
        <p>{t('inbox.calmWhy')}</p>
      </div>
    )
  }

  return (
    <BosFrame
      status={effectiveStatus === 'empty' && !failedSources.length ? 'ready' : effectiveStatus}
      why={why}
      onRetry={onRetry}
      label={t('inbox.label')}
      height={520}
    >
      {() => (
        <div
          className={joinCls('bos bos-inbox', className)}
          data-mobile-open={mobileOpen || undefined}
          tabIndex={0}
          onKeyDown={onKeyDown}
          aria-label={title ?? t('inbox.label')}
        >
          <header className="bos-inbox-head">
            <div className="bos-inbox-title-wrap">
              <h1>{title ?? t('inbox.label')}</h1>
              <span className="bos-inbox-count bos-num" aria-live="polite">
                {failedSources.length > 0 ? '—' : liveItems.length}
              </span>
            </div>
            <div className="bos-inbox-tools">
              <label className="bos-inbox-search">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('inbox.search')}
                  aria-label={t('inbox.search')}
                />
              </label>
              <span className="bos-inbox-keys" aria-hidden="true">
                <kbd>J</kbd><kbd>K</kbd> {t('inbox.keyMove')} · <kbd>E</kbd> {t('inbox.keyDone')} · <kbd>↵</kbd> {t('inbox.keyOpen')}
              </span>
            </div>
          </header>

          {failedSources.length > 0 ? (
            <div className="bos-inbox-sources" role="alert">
              {failedSources.map((src) => (
                <div key={src.id} className="bos-inbox-source-err">
                  <TriangleAlert size={15} aria-hidden="true" />
                  <span>
                    <b>{src.name}</b>
                    {' — '}
                    {src.error ?? t('inbox.sourceFailed')}
                  </span>
                  {src.onRetry ? (
                    <Button size="sm" variant="outline" onClick={src.onRetry}>
                      <RotateCcw size={13} aria-hidden="true" />
                      {t('core.retry')}
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          <div className="bos-inbox-tabs" role="tablist" aria-label={t('inbox.groupFilter')}>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              onClick={() => setFilter('all')}
            >
              {t('inbox.all')} <span className="bos-num">{failedSources.length > 0 ? '—' : liveItems.length}</span>
            </button>
            {SUBJECT_ORDER.filter((s) => subjectCounts[s] > 0).map((s) => (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={filter === s}
                onClick={() => setFilter(s)}
              >
                {subjectLabel(s)} <span className="bos-num">{subjectCounts[s]}</span>
              </button>
            ))}
          </div>

          {!liveItems.length ? (
            <div className="bos-inbox-empty-page">
              {renderEmpty()}
            </div>
          ) : (
            <div className="bos-inbox-split">
              <div ref={listRef} className="bos-inbox-list-pane" aria-label={t('inbox.listLabel')}>
                {!flatRows.length ? renderEmpty() : (
                  <>
                    {grouped.map((group) => {
                      const visible = group.rows.filter((r) => shownSet.has(r.id))
                      if (!visible.length) return null
                      return (
                        <section key={group.subject} className="bos-inbox-group" aria-label={subjectLabel(group.subject)}>
                          <header className="bos-inbox-group-head">
                            <span>{subjectLabel(group.subject)}</span>
                            <span className="bos-num">{group.rows.length}</span>
                          </header>
                          <ul>
                            {visible.map((item) => {
                              const selected = activeItem?.id === item.id
                              const doneApproved = approvedIds.has(item.id)
                              return (
                                <li key={item.id}>
                                  <button
                                    type="button"
                                    className="bos-inbox-row"
                                    data-inbox-row={item.id}
                                    data-selected={selected || undefined}
                                    data-unread={item.unread || undefined}
                                    onClick={() => { setSelected(item.id); setMobileOpen(true); setReplyOpen(false); setAssignOpen(false); setSnoozeOpen(false) }}
                                  >
                                    <ActorMark actor={item.from} size={34} />
                                    <span className="bos-inbox-row-main">
                                      <span className="bos-inbox-row-top">
                                        <b className="bos-trunc" dir="auto">{item.title}</b>
                                        <time className="bos-num">{formatClock(item.at)}</time>
                                      </span>
                                      <span className="bos-inbox-row-sub bos-trunc" dir="auto">
                                        {item.from.name} · {item.summary}
                                      </span>
                                      <span className="bos-inbox-row-meta">
                                        {item.refCode ? <span className="bos-inbox-ref bos-num">{item.refCode}</span> : null}
                                        {item.amount != null ? <span className="bos-num">{formatMoney(item.amount)}</span> : null}
                                        {doneApproved ? <StatusBadge tone="ok">{t('inbox.approved')}</StatusBadge> : null}
                                      </span>
                                    </span>
                                    {item.unread ? <span className="bos-inbox-dot" aria-label={t('inbox.unread')} /> : null}
                                  </button>
                                </li>
                              )
                            })}
                          </ul>
                        </section>
                      )
                    })}
                    {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
                  </>
                )}
              </div>

              <section
                ref={detailRef}
                tabIndex={-1}
                className="bos-inbox-detail"
                aria-label={t('inbox.detailLabel')}
              >
                {activeItem ? (
                  <>
                    <div className="bos-inbox-detail-top">
                      <button type="button" className="bos-inbox-back" onClick={() => setMobileOpen(false)}>
                        <ArrowLeft size={16} aria-hidden="true" />
                        {t('inbox.back')}
                      </button>
                      <div className="bos-inbox-detail-badges">
                        <StatusBadge tone={activeItem.tone ?? (activeItem.subject === 'exception' ? 'crit' : activeItem.subject === 'approval' ? 'warn' : 'info')}>
                          {subjectLabel(activeItem.subject)}
                        </StatusBadge>
                        {activeItem.refCode ? <span className="bos-inbox-ref bos-num">{activeItem.refCode}</span> : null}
                        {approvedIds.has(activeItem.id) ? <StatusBadge tone="ok">{t('inbox.approved')}</StatusBadge> : null}
                      </div>
                      <h2 dir="auto">{activeItem.title}</h2>
                      <div className="bos-inbox-detail-from">
                        <ActorMark actor={activeItem.from} size={32} />
                        <div>
                          <b>{activeItem.from.name}</b>
                          <small>
                            {activeItem.from.role ? `${activeItem.from.role} · ` : ''}
                            {formatDayShort(activeItem.at)} {formatClock(activeItem.at)}
                            {activeItem.source ? ` · ${activeItem.source}` : ''}
                          </small>
                        </div>
                        {activeItem.amount != null ? (
                          <strong className="bos-inbox-detail-amount bos-num">{formatMoney(activeItem.amount)}</strong>
                        ) : null}
                      </div>
                    </div>

                    <div className="bos-inbox-detail-body">
                      <p dir="auto">{activeItem.body ?? activeItem.summary}</p>
                      {activeItem.facts?.length ? (
                        <dl className="bos-inbox-facts">
                          {activeItem.facts.map((fact) => (
                            <div key={fact.label}>
                              <dt>{fact.label}</dt>
                              <dd dir="auto">{fact.value}</dd>
                            </div>
                          ))}
                        </dl>
                      ) : null}
                      {activeItem.assignee ? (
                        <p className="bos-inbox-assignee">
                          <ActorMark actor={activeItem.assignee} size={22} />
                          <span>{t('inbox.assignedTo', { name: activeItem.assignee.name })}</span>
                        </p>
                      ) : null}
                      {activeItem.extra}

                      {replyOpen && !readOnly ? (
                        <div className="bos-inbox-reply-box">
                          {renderReply ? renderReply({
                            item: activeItem,
                            value: replyText,
                            onChange: setReplyText,
                            onSubmit: () => { if (replyText.trim()) act('reply', { note: replyText.trim() }) },
                          }) : (
                            <Composer
                              compact
                              value={replyText}
                              onChange={setReplyText}
                              placeholder={t('inbox.replyPlaceholder')}
                              onSubmit={({ text }) => {
                                if (text) act('reply', { note: text })
                              }}
                              replyLabel={t('inbox.reply')}
                              onCancelReply={() => setReplyOpen(false)}
                            />
                          )}
                        </div>
                      ) : null}

                      {assignOpen && !readOnly ? (
                        <div className="bos-inbox-popover-strip" role="group" aria-label={t('inbox.assign')}>
                          {people.length ? people.map((person) => (
                            <button
                              key={person.id}
                              type="button"
                              className="bos-inbox-person-pick"
                              onClick={() => act('assign', { assigneeId: person.id })}
                            >
                              <ActorMark actor={person} size={22} />
                              <span>{person.name}</span>
                            </button>
                          )) : <span className="bos-muted">{t('inbox.noPeople')}</span>}
                          <button type="button" className="bos-inbox-strip-close" aria-label={t('inbox.cancel')} onClick={() => setAssignOpen(false)}><X size={14} /></button>
                        </div>
                      ) : null}

                      {snoozeOpen && !readOnly ? (
                        <div className="bos-inbox-popover-strip" role="group" aria-label={t('inbox.snooze')}>
                          {[
                            { id: '1h', label: t('inbox.snooze1h') },
                            { id: 'tomorrow', label: t('inbox.snoozeTomorrow') },
                            { id: 'week', label: t('inbox.snoozeWeek') },
                          ].map((opt) => (
                            <Button key={opt.id} size="sm" variant="outline" onClick={() => act('snooze', { snoozeUntil: opt.id })}>
                              <Clock size={13} aria-hidden="true" />
                              {opt.label}
                            </Button>
                          ))}
                          <button type="button" className="bos-inbox-strip-close" aria-label={t('inbox.cancel')} onClick={() => setSnoozeOpen(false)}><X size={14} /></button>
                        </div>
                      ) : null}
                    </div>

                    {!readOnly ? (
                      <footer className="bos-inbox-actions">
                        {activeItem.subject === 'approval' && !approvedIds.has(activeItem.id) ? (
                          <Button size="sm" onClick={() => act('approve')}>
                            <Check size={15} aria-hidden="true" />
                            {t('inbox.approve')}
                          </Button>
                        ) : null}
                        <Button size="sm" variant="outline" onClick={() => { setReplyOpen((v) => !v); setAssignOpen(false); setSnoozeOpen(false) }}>
                          <CornerUpLeft size={15} aria-hidden="true" />
                          {t('inbox.reply')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => { setAssignOpen((v) => !v); setReplyOpen(false); setSnoozeOpen(false) }}>
                          <UserPlus size={15} aria-hidden="true" />
                          {t('inbox.assign')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => { setSnoozeOpen((v) => !v); setReplyOpen(false); setAssignOpen(false) }}>
                          <Clock size={15} aria-hidden="true" />
                          {t('inbox.snooze')}
                        </Button>
                        <span className="bos-inbox-spacer" />
                        <Button size="sm" variant="ghost" onClick={() => act('done')}>
                          <Archive size={15} aria-hidden="true" />
                          {t('inbox.done')}
                        </Button>
                      </footer>
                    ) : null}
                  </>
                ) : (
                  <div className="bos-inbox-pick-one">
                    <Trunc>{t('inbox.pickPrompt')}</Trunc>
                  </div>
                )}
              </section>
            </div>
          )}

          {undoBar ? (
            <div key={undoBar.id} className="bos-undo-bar" role="status" aria-live="polite">
              <span className="bos-undo-text bos-trunc">{undoBar.label}</span>
              <button type="button" className="bos-undo-btn" onClick={commitUndo}>
                <Undo2 size={14} aria-hidden="true" />
                {t('inbox.undo')}
              </button>
              <span className="bos-undo-track" aria-hidden="true">
                <span style={{ animationDuration: `${undoMs}ms` }} />
              </span>
            </div>
          ) : null}
        </div>
      )}
    </BosFrame>
  )
}
