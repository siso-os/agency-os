// uihub: arc:alert
// One line, siso build.
// Notice       one line that says a real thing: an icon, the words, one action. Not for explaining a screen (HelpNote).
// NoticeList   several of them take the room of one: the most serious shows, "+2 việc nữa" opens the rest.
// EmptyLine    nothing here yet: one line in the middle of the empty place, and the one thing to do about it.
import { useState, type ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from '../icons/index.ts'
import { usePartT } from './words.ts'
import './notice.css'

export type NoticeTone = 'info' | 'ok' | 'warn' | 'crit'
const ICON = { info: Info, ok: CircleCheck, warn: TriangleAlert, crit: CircleAlert }
const WEIGHT: Record<NoticeTone, number> = { crit: 0, warn: 1, info: 2, ok: 3 }

export function Notice({ tone = 'info', icon, action, onDismiss, className, children }: {
  tone?: NoticeTone
  /** Another icon than the tone's own. */
  icon?: ReactNode
  /** One button or link. */
  action?: ReactNode
  /** Draws "×". Leave it out when hiding the line would hide a problem. */
  onDismiss?: () => void
  className?: string
  children: ReactNode
}) {
  const t = usePartT()
  const Icon = ICON[tone]
  return (
    <div className={['ds-notice', className].filter(Boolean).join(' ')} data-tone={tone} role={tone === 'crit' ? 'alert' : 'status'}>
      {icon ?? <Icon size={16} aria-hidden="true" />}
      <p>{children}</p>
      {action}
      {onDismiss ? <button type="button" className="ds-notice-x" aria-label={t('dismiss')} onClick={onDismiss}><X size={16} aria-hidden="true" /></button> : null}
    </div>
  )
}

export interface NoticeItem { id: string; tone?: NoticeTone; text: ReactNode; action?: ReactNode; onDismiss?: () => void }

export function NoticeList({ items, show = 1, className }: {
  items: readonly (NoticeItem | false | null | undefined)[]
  /** How many are read without a tap. */
  show?: number
  className?: string
}) {
  const t = usePartT()
  const [all, setAll] = useState(false)
  const list = items.filter((x): x is NoticeItem => !!x)
    .map((x, i) => ({ x, i })).sort((a, b) => WEIGHT[a.x.tone ?? 'info'] - WEIGHT[b.x.tone ?? 'info'] || a.i - b.i).map(({ x }) => x)
  if (!list.length) return null
  const rest = list.length - show
  const seen = all ? list : list.slice(0, show)
  return (
    <div className={['ds-notices', className].filter(Boolean).join(' ')}>
      {seen.map((x) => <Notice key={x.id} tone={x.tone} action={x.action} onDismiss={x.onDismiss}>{x.text}</Notice>)}
      {rest > 0 ? <button type="button" className="ds-notices-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? t('fewerNotices') : t('moreNotices', { n: rest })}</button> : null}
    </div>
  )
}

export function EmptyLine({ picture, action, className, children }: {
  /** A small drawing before the words, for a first or a finished moment that is known. Not for a failed load, a refusal or a search without results. */
  picture?: ReactNode
  /** The one thing to do about it. */
  action?: ReactNode
  className?: string
  children: ReactNode
}) {
  return <div className={['ds-empty', className].filter(Boolean).join(' ')} role="status">{picture ? <span aria-hidden="true">{picture}</span> : null}<p>{children}</p>{action}</div>
}

export type EmptyCause = 'denied' | 'not-empty' | 'error' | 'offline' | 'search' | 'filter' | 'all-done' | 'first-use'

/** Deterministic empty-state classifier: denied -> not-empty -> error -> offline -> search -> filter -> all-done -> first-use. */
export function classifyEmptyCause(input: {
  denied?: boolean
  hasItems?: boolean
  error?: boolean
  offline?: boolean
  searchQuery?: string | null
  filtered?: boolean
  allDone?: boolean
}): EmptyCause {
  if (input.denied) return 'denied'
  if (input.hasItems) return 'not-empty'
  if (input.error) return 'error'
  if (input.offline) return 'offline'
  if ((input.searchQuery ?? '').trim().length > 0) return 'search'
  if (input.filtered) return 'filter'
  if (input.allDone) return 'all-done'
  return 'first-use'
}

export type SaveFaultKind = 'validation' | 'unauthenticated' | 'forbidden' | 'conflict' | 'unavailable' | 'other'

/** Map HTTP status codes honestly; reserve conflict copy strictly for 409 version mismatches. */
export function classifySaveStatus(status: number): SaveFaultKind {
  if (status === 409) return 'conflict'
  if (status === 401) return 'unauthenticated'
  if (status === 403) return 'forbidden'
  if (status === 400 || status === 422) return 'validation'
  if (status === 503) return 'unavailable'
  return 'other'
}
