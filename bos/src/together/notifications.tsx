// uihub: siso:bos-notifications
// The bell's full panel, grouped by kind (needs decision, mentions, agents, updates), with per-kind delivery settings
// (now, daily, never) and quiet hours. Keeps failed sources visible and never masks an outage as "all caught up".
// Complements ui/src/notification-bell without repeating the header trigger button.
import { useMemo, useState } from 'react'
import { Bell, BellOff, CheckCheck, Moon, RotateCcw, Settings, TriangleAlert } from 'lucide-react'
import { StatusBadge, TimeBox, type Tone } from '@siso-blocks/ui'
import { Scene } from '../art/scenes.tsx'
import { BosFrame, MoreRow } from '../core/frame.tsx'
import { useNews } from './use-news.ts'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { ActorMark, formatClock, joinCls, type TogetherActor } from './shared.tsx'
import './together.css'

export type NotificationKind = 'decision' | 'mention' | 'agent' | 'update'
export type DeliveryCadence = 'now' | 'daily' | 'never'

export interface NotificationEntry {
  id: string
  kind: NotificationKind
  title: string
  detail?: string
  actor: TogetherActor
  at: string
  read?: boolean
  urgent?: boolean
  tone?: Tone
  refCode?: string
}

export interface NotificationSourceHealth {
  id: string
  name: string
  failed?: boolean
  onRetry?: () => void
}

export interface QuietHoursConfig {
  enabled: boolean
  start: string
  end: string
}

export interface NotificationsPanelProps extends BosCommon {
  items: NotificationEntry[]
  sources?: NotificationSourceHealth[]
  preferences?: Partial<Record<NotificationKind, DeliveryCadence>>
  onPreferenceChange?: (kind: NotificationKind, cadence: DeliveryCadence) => void
  quietHours?: QuietHoursConfig
  onQuietHoursChange?: (next: QuietHoursConfig) => void
  onOpen?: (item: NotificationEntry) => void
  /** Only the exact updates selected in the loaded page. Omit to use local state. */
  onMarkRead?: (ids: string[]) => void
  /** Optional active push channel/device count; 0 shows an unreached-alarm warning. (#165) */
  activePushChannels?: number
  /** Optional quick inline react / reply handlers per notification row. (#498) */
  onQuickReact?: (item: NotificationEntry) => void
  onQuickReply?: (item: NotificationEntry, text: string) => void
  /** Open the settings drawer immediately (useful in demos and deep links). */
  defaultTab?: 'feed' | 'settings'
  title?: string
}

const KIND_ORDER: NotificationKind[] = ['decision', 'mention', 'agent', 'update']

export function NotificationsPanel({
  items,
  sources = [],
  preferences,
  onPreferenceChange,
  quietHours,
  onQuietHoursChange,
  onOpen,
  onMarkRead,
  activePushChannels,
  onQuickReact,
  onQuickReply,
  defaultTab = 'feed',
  title,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: NotificationsPanelProps) {
  const t = useBosT()
  const [tab, setTab] = useState<'feed' | 'settings'>(defaultTab)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(() => new Set())
  const [replyFor, setReplyFor] = useState<string | null>(null)
  const [replyText, setReplyText] = useState('')
  const [localPrefs, setLocalPrefs] = useState<Record<NotificationKind, DeliveryCadence>>({
    decision: preferences?.decision ?? 'now',
    mention: preferences?.mention ?? 'now',
    agent: preferences?.agent ?? 'daily',
    update: preferences?.update ?? 'daily',
  })
  const [localQuiet, setLocalQuiet] = useState<QuietHoursConfig>(
    quietHours ?? { enabled: true, start: '22:00', end: '07:00' },
  )

  const failedSources = useMemo(() => sources.filter((s) => s.failed), [sources])
  const isRead = (item: NotificationEntry) => Boolean(item.read) || readIds.has(item.id)
  const unreadCount = useMemo(() => items.filter((it) => !isRead(it)).length, [items, readIds])

  const filtered = useMemo(
    () => (unreadOnly ? items.filter((it) => !isRead(it)) : items),
    [items, unreadOnly, readIds],
  )
  const selectable = (it: NotificationEntry) => !readOnly && (!status || status === 'ready') && !failedSources.length && !isRead(it) && !it.urgent && it.kind !== 'decision' && it.tone !== 'crit'
  const win = useNews(filtered, selectable)
  const shownSet = useMemo(() => new Set(win.shown.map((it) => it.id)), [win.shown])

  const groups = useMemo(
    () => KIND_ORDER.map((kind) => ({
      kind,
      rows: filtered.filter((it) => it.kind === kind && shownSet.has(it.id)),
      total: filtered.filter((it) => it.kind === kind).length,
    })).filter((g) => g.rows.length > 0),
    [filtered, shownSet],
  )

  const prefs = preferences ? { ...localPrefs, ...preferences } : localPrefs
  const quiet = quietHours ?? localQuiet

  const setPref = (kind: NotificationKind, cadence: DeliveryCadence) => {
    if (readOnly) return
    setLocalPrefs((p) => ({ ...p, [kind]: cadence }))
    onPreferenceChange?.(kind, cadence)
  }

  const updateQuiet = (patch: Partial<QuietHoursConfig>) => {
    if (readOnly) return
    const next = { ...quiet, ...patch }
    setLocalQuiet(next)
    onQuietHoursChange?.(next)
  }

  const markSelected = () => {
    const ids = win.selected.filter(selectable).map(it => it.id)
    if (!ids.length) return
    if (onMarkRead) onMarkRead(ids)
    else setReadIds(old => new Set([...old, ...ids]))
    win.clear()
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('notif.label')} height={440}>
      {() => (
        <section onKeyDown={event => {
          if (event.key === 'Escape' && win.selected.length) { event.stopPropagation(); win.clear() }
        }} className={joinCls('bos bos-notif', className)} aria-label={title ?? t('notif.label')}>
          <header className="bos-notif-head">
            <div className="bos-notif-title">
              <Bell size={18} aria-hidden="true" />
              <h2>{title ?? t('notif.label')}</h2>
              <span className="bos-inbox-count bos-num" aria-live="polite">
                {failedSources.length > 0 ? '—' : unreadCount}
              </span>
            </div>
            <div className="bos-notif-head-tools">
              {tab === 'feed' && win.selected.length > 0 ? (
                <button type="button" className="bos-notif-text-btn" onClick={markSelected}>
                  <CheckCheck size={14} aria-hidden="true" />
                  {t('notif.markAll', { n: win.selected.length })}
                </button>
              ) : null}
              <button
                type="button"
                className="bos-notif-icon-btn"
                aria-pressed={tab === 'settings'}
                aria-label={t('notif.settings')}
                onClick={() => setTab((cur) => (cur === 'feed' ? 'settings' : 'feed'))}
              >
                <Settings size={16} aria-hidden="true" />
              </button>
            </div>
          </header>

          {failedSources.length > 0 ? (
            <div className="bos-notif-failed" role="alert">
              <TriangleAlert size={14} aria-hidden="true" />
              <span>{t('notif.sourcesDown', { names: failedSources.map((s) => s.name).join(', ') })}</span>
              {failedSources.some((s) => s.onRetry) ? (
                <button type="button" onClick={() => { for (const s of failedSources) s.onRetry?.() }}>
                  <RotateCcw size={12} aria-hidden="true" />{t('core.retry')}
                </button>
              ) : null}
            </div>
          ) : null}

          {activePushChannels === 0 ? (
            <div className="bos-notif-failed" role="alert" data-kind="unreached">
              <BellOff size={14} aria-hidden="true" />
              <span>{t('notif.noPushDevices')}</span>
            </div>
          ) : null}

          <div className="bos-notif-tabs" role="tablist" aria-label={t('notif.view')}>
            <button type="button" role="tab" aria-selected={tab === 'feed' && !unreadOnly} onClick={() => { setTab('feed'); setUnreadOnly(false) }}>
              {t('notif.all')}
            </button>
            <button type="button" role="tab" aria-selected={tab === 'feed' && unreadOnly} onClick={() => { setTab('feed'); setUnreadOnly(true) }}>
              {t('notif.unread')} <span className="bos-num">{failedSources.length > 0 ? '—' : unreadCount}</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === 'settings'} onClick={() => setTab('settings')}>
              {t('notif.settings')}
            </button>
          </div>

          {tab === 'settings' ? (
            <div className="bos-notif-settings">
              <div className="bos-notif-pref-list">
                {KIND_ORDER.map((kind) => (
                  <div key={kind} className="bos-notif-pref-row">
                    <div className="bos-notif-pref-copy">
                      <b>{t(`notif.kind.${kind}`)}</b>
                      <small className="bos-muted">{t(`notif.kindHelp.${kind}`)}</small>
                    </div>
                    <div className="bos-notif-seg" role="group" aria-label={t(`notif.kind.${kind}`)}>
                      {(['now', 'daily', 'never'] as const).map((cad) => (
                        <button
                          key={cad}
                          type="button"
                          disabled={readOnly}
                          aria-pressed={prefs[kind] === cad}
                          onClick={() => setPref(kind, cad)}
                        >
                          {t(`notif.cadence.${cad}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="bos-notif-quiet">
                <div className="bos-notif-quiet-top">
                  <div className="bos-notif-quiet-title">
                    {quiet.enabled ? <Moon size={16} aria-hidden="true" /> : <BellOff size={16} aria-hidden="true" />}
                    <div>
                      <b>{t('notif.quietHours')}</b>
                      <small className="bos-muted">{t('notif.quietHelp')}</small>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={quiet.enabled}
                    disabled={readOnly}
                    className="bos-notif-switch"
                    onClick={() => updateQuiet({ enabled: !quiet.enabled })}
                  >
                    <span />
                  </button>
                </div>
                {quiet.enabled ? (
                  <div className="bos-notif-quiet-range">
                    <label>
                      <span>{t('notif.from')}</span>
                      <TimeBox value={quiet.start} disabled={readOnly} onChange={(e) => updateQuiet({ start: e.target.value })} />
                    </label>
                    <label>
                      <span>{t('notif.until')}</span>
                      <TimeBox value={quiet.end} disabled={readOnly} onChange={(e) => updateQuiet({ end: e.target.value })} />
                    </label>
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="bos-notif-body">
              {!groups.length ? (
                <div className="bos-notif-empty">
                  <Scene name={failedSources.length > 0 ? 'offline' : 'calm'} width={120} />
                  <p>{failedSources.length > 0 ? t('notif.notClear') : unreadOnly ? t('notif.noUnread') : t('notif.empty')}</p>
                </div>
              ) : (
                <>
                  {groups.map((group) => (
                    <div key={group.kind} className="bos-notif-group">
                      <div className="bos-notif-group-head">
                        <span>{t(`notif.kind.${group.kind}`)}</span>
                        <span className="bos-num">{group.total}</span>
                      </div>
                      <ul>
                        {group.rows.map((item) => {
                          const read = isRead(item)
                          return (
                            <li key={item.id}>
                              {selectable(item) ? <label className="bos-notif-pick"><input type="checkbox" aria-label={t('notif.select', { title: item.title })} checked={win.picked.has(item.id)} onChange={() => win.toggle(item.id)} /></label> : null}
                              <button
                                type="button"
                                className="bos-notif-row"
                                data-read={read || undefined}
                                onClick={() => {
                                  if (!readOnly) setReadIds((p) => new Set([...p, item.id]))
                                  onOpen?.(item)
                                }}
                              >
                                <ActorMark actor={item.actor} size={30} />
                                <span className="bos-notif-row-copy">
                                  <span className="bos-notif-row-top">
                                    <b className="bos-trunc" dir="auto">{item.title}</b>
                                    <time className="bos-num">{formatClock(item.at)}</time>
                                  </span>
                                  {item.detail ? <small className="bos-trunc bos-muted" dir="auto">{item.detail}</small> : null}
                                  {item.refCode ? <StatusBadge tone={item.tone ?? 'info'}>{item.refCode}</StatusBadge> : null}
                                </span>
                                {!read ? <span className="bos-inbox-dot" aria-label={t('inbox.unread')} /> : null}
                              </button>
                              {!readOnly && (onQuickReact || onQuickReply) ? (
                                <div className="bos-notif-inline-actions">
                                  {onQuickReact ? (
                                    <button type="button" className="bos-notif-text-btn" onClick={() => onQuickReact(item)}>
                                      {t('notif.ack')}
                                    </button>
                                  ) : null}
                                  {onQuickReply ? (
                                    <button type="button" className="bos-notif-text-btn" onClick={() => setReplyFor((cur) => (cur === item.id ? null : item.id))}>
                                      {t('inbox.reply')}
                                    </button>
                                  ) : null}
                                  {replyFor === item.id && onQuickReply ? (
                                    <form className="bos-notif-inline-form" onSubmit={(e) => {
                                      e.preventDefault()
                                      if (!replyText.trim()) return
                                      onQuickReply(item, replyText.trim())
                                      setReplyText('')
                                      setReplyFor(null)
                                    }}>
                                      <input
                                        type="text"
                                        value={replyText}
                                        onChange={(e) => setReplyText(e.target.value)}
                                        placeholder={t('inbox.replyPlaceholder')}
                                        aria-label={t('inbox.replyPlaceholder')}
                                      />
                                      <button type="submit" className="bos-notif-text-btn">{t('composer.send')}</button>
                                    </form>
                                  ) : null}
                                </div>
                              ) : null}
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  ))}
                  {win.hasMore ? (
                    <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} />
                  ) : null}
                </>
              )}
            </div>
          )}
        </section>
      )}
    </BosFrame>
  )
}
