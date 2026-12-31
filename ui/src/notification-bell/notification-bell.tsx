// uihub: arc:notification-center
// The bell: one in the header (house rule 15), a count on it, and a small panel of what waits for this person. Rebuilt
// on Base UI's Popover and the --sys roles from Arc's notification center (uiarc.dev, MIT; the copy in siso-ui-hub
// app/src/arc/notification-center): the badge that rolls to its new count, the bell that tilts while open, Tất cả /
// Chưa đọc, "Đánh dấu đã đọc hết" and a live summary line. The rows follow the notifications menu
// (21st:ahmedmayara__notifications-menu): who, what, when, one line each.
// Not a port: Arc's copy is built on Radix Popover, which the kit does not carry. Every state says what it is: loading
// (rows at real size), offline or error (Thử lại), nothing waiting (one line), all read.
import { portraitOf } from '../avatar/portrait.ts'
import { useMemo, useState, type ReactNode } from 'react'
import { kitT, useKitT } from '../i18n/kit.ts'
import { hostDialog } from '../top-layer.ts'
import { Popover } from '@base-ui/react/popover'
import { Bell, CheckCheck, CircleAlert, Inbox, RotateCcw } from 'lucide-react'
import type { Tone } from '../status-badge/status-badge.tsx'
import './notification-bell.css'

export interface BellItem {
  id: string
  /** What happened or what waits, in one line: "Đổi giá bán SP-0042". */
  title: string
  /** Who and why, one line: "Lan đề xuất · giá lẻ 450.000 ₫". */
  detail?: string
  /** When, already formatted: "14:20", "Hôm qua". */
  time?: string
  /** A person's name selects a portrait; without one the row shows the tone's icon. */
  actor?: string
  tone?: Tone
  /** Beside the title, such as <StatusBadge tone="crit">quá SLA</StatusBadge>. */
  aside?: ReactNode
  read?: boolean
}

export type BellState = 'ready' | 'loading' | 'error'

export interface NotificationBellProps {
  items: BellItem[]
  /** ready (default), loading (rows at real size), error (`error` says why; Thử lại calls onRetry). */
  state?: BellState
  error?: { title: string; why?: string }
  onRetry?: () => void
  /** The server's count while the list is not read yet (the badge never waits for the panel). */
  count?: number
  /** A row was chosen: open it in place or go to it. The row is marked read. */
  onOpen?: (item: BellItem) => void
  onReadChange?: (ids: string[], read: boolean) => void
  /** The panel opened or closed: read the list on open. */
  onOpenChange?: (open: boolean) => void
  /** The panel's heading and the button's name. */
  label?: string
  /** One line when nothing waits. */
  emptyText?: string
  /** Under the list, such as a link to the full inbox. */
  footer?: ReactNode
  /** Panel side (desk header: 'end'). */
  align?: 'start' | 'center' | 'end'
  open?: boolean
  className?: string
}


function RowVisual({ item }: { item: BellItem }) {
  if (item.actor) return <span className="nb-avatar" aria-hidden="true"><img src={portraitOf(item.actor)} alt="" /></span>
  return (
    <span className="nb-icon" data-tone={item.tone ?? 'info'} aria-hidden="true">
      {item.tone === 'crit' || item.tone === 'warn' ? <CircleAlert size={16} strokeWidth={1.75} /> : <Inbox size={16} strokeWidth={1.75} />}
    </span>
  )
}

export function NotificationBell({
  items, state = 'ready', error, onRetry, count, onOpen, onReadChange, onOpenChange, label = kitT('toast.label'),
  emptyText = kitT('bell.empty'), footer, align = 'end', open, className,
}: NotificationBellProps) {
  const t = useKitT()
  const [view, setView] = useState<'all' | 'unread'>('all')
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(() => new Set())
  const isRead = (item: BellItem) => Boolean(item.read) || readIds.has(item.id)
  const unread = useMemo(() => items.filter((item) => !item.read && !readIds.has(item.id)), [items, readIds, t])
  const badge = state === 'ready' ? unread.length : count ?? 0
  const shown = view === 'unread' ? unread : items
  const summary = state !== 'ready' ? '' : !items.length ? emptyText : unread.length ? t('bell.count', { count: unread.length }) : t('bell.allRead')

  const markRead = (ids: string[]) => {
    if (!ids.length) return
    setReadIds((current) => new Set([...current, ...ids]))
    onReadChange?.(ids, true)
  }

  return (
    <Popover.Root open={open} onOpenChange={(next) => onOpenChange?.(next)}>
      <Popover.Trigger
        className={['nb-trigger', className].filter(Boolean).join(' ')}
        aria-label={badge ? t('bell.trigger', { label, count: badge }) : label}
      >
        <Bell className="nb-bell" size={18} strokeWidth={1.75} aria-hidden="true" />
        {badge > 0 ? <span key={badge} className="nb-badge" aria-hidden="true">{badge > 9 ? '9+' : badge}</span> : null}
      </Popover.Trigger>
      <Popover.Portal container={hostDialog() ?? undefined}>
        <Popover.Positioner className="nb-positioner" side="bottom" align={align} sideOffset={8} collisionPadding={8}>
          <Popover.Popup className="nb-panel">
            <div className="nb-head">
              <div className="nb-titles">
                <Popover.Title className="nb-title">{label}</Popover.Title>
                <p className="nb-summary" aria-live="polite">{summary}</p>
              </div>
              {state === 'ready' && unread.length > 0 ? (
                <button type="button" className="nb-text-button" onClick={() => markRead(unread.map((item) => item.id))}>
                  <CheckCheck size={15} strokeWidth={1.75} aria-hidden="true" />{t('bell.markAll')}
                </button>
              ) : null}
            </div>

            {state === 'ready' && items.length > 0 ? (
              <div className="nb-views" role="group" aria-label={t('common.show')}>
                {(['all', 'unread'] as const).map((next) => (
                  <button key={next} type="button" aria-pressed={view === next} onClick={() => setView(next)}>
                    {next === 'all' ? t('bell.allCount', { count: items.length }) : t('bell.unreadCount', { count: unread.length })}
                  </button>
                ))}
              </div>
            ) : null}

            {state === 'loading' ? (
              <ul className="nb-list" aria-busy="true" aria-label={t('bell.loading')}>
                {[0, 1, 2].map((n) => <li key={n} className="nb-skeleton"><span /><span /></li>)}
              </ul>
            ) : state === 'error' ? (
              <div className="nb-line" role="alert">
                <span><strong>{error?.title ?? t('bell.error')}</strong>{error?.why ? ` · ${error.why}` : ''}</span>
                {onRetry ? <button type="button" className="nb-text-button" onClick={onRetry}><RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />{t('table.retry')}</button> : null}
              </div>
            ) : !shown.length ? (
              <p className="nb-line">{items.length ? t('bell.noUnread') : emptyText}</p>
            ) : (
              <ul className="nb-list" aria-label={view === 'all' ? t('bell.all') : t('bell.unread')}>
                {shown.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="nb-row"
                      data-read={isRead(item) || undefined}
                      onClick={() => { markRead([item.id]); onOpen?.(item) }}
                    >
                      <RowVisual item={item} />
                      <span className="nb-copy">
                        <span className="nb-row-title">{item.title}{item.aside ? <span className="nb-aside">{item.aside}</span> : null}</span>
                        {item.detail ? <span className="nb-detail">{item.detail}</span> : null}
                      </span>
                      <span className="nb-meta">
                        {item.time ? <time>{item.time}</time> : null}
                        {!isRead(item) ? <span className="nb-dot" aria-label={t('bell.unseen')} /> : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {footer ? <div className="nb-foot">{footer}</div> : null}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
