// uihub: arc:empty-state (StateNotice: Arc's empty-state and alert, one line each, a siso build for house rule 9)
// Tell the truth about state: empty, nothing matches, could not load, offline, not allowed, stale. Each looks different
// and says WHY and WHAT NEXT, in one line with one action (an empty state is one line, never a tall card). Loading is a
// skeleton at real size (SkeletonRows), not a notice.
import type { ReactNode } from 'react'
import { CircleSlash, Clock3, CloudOff, FilterX, Inbox, Lock, TriangleAlert } from 'lucide-react'
import './state-notice.css'
import { kitT } from '../i18n/kit.ts'

export type NoticeKind = 'empty' | 'no-results' | 'error' | 'offline' | 'forbidden' | 'stale' | 'not-found'

const ICONS = { 'empty': Inbox, 'no-results': FilterX, 'error': TriangleAlert, 'offline': CloudOff, 'forbidden': Lock, 'stale': Clock3, 'not-found': CircleSlash }
const TONE: Record<NoticeKind, string> = { 'empty': 'quiet', 'no-results': 'quiet', 'error': 'crit', 'offline': 'warn', 'forbidden': 'quiet', 'stale': 'warn', 'not-found': 'quiet' }

export function StateNotice({ kind, title, why, action, className }: {
  kind: NoticeKind
  /** What is true now: "Chưa có hoá đơn nào hôm nay". */
  title: ReactNode
  /** Why, and what to do: "Máy chủ không trả lời (mã 503). Dữ liệu cũ vẫn hiện bên dưới." */
  why?: ReactNode
  /** One button: Thử lại, Xoá bộ lọc, Tạo hoá đơn. */
  action?: ReactNode
  className?: string
}) {
  const Icon = ICONS[kind]
  const live = kind === 'error' || kind === 'offline'
  return (
    <div className={['kit-notice', className].filter(Boolean).join(' ')} data-kind={kind} data-tone={TONE[kind]} role={live ? 'alert' : 'status'}>
      <Icon className="kit-notice-icon" size={18} strokeWidth={1.75} aria-hidden="true" />
      <p className="kit-notice-text"><strong>{title}</strong>{why ? <span> {why}</span> : null}</p>
      {action ? <div className="kit-notice-action">{action}</div> : null}
    </div>
  )
}

/** From a failed load (HTTP status, 0 = no answer) to the words the source kit used (LoadError). */
export function noticeForStatus(status: number): { kind: NoticeKind; title: string; why: string } {
  if (status === 0) return { kind: 'offline', title: kitT('notice.offline.title'), why: kitT('notice.offline.why') }
  if (status === 401) return { kind: 'forbidden', title: kitT('notice.signedOut.title'), why: kitT('notice.signedOut.why') }
  if (status === 403) return { kind: 'forbidden', title: kitT('notice.forbidden.title'), why: kitT('notice.forbidden.why') }
  if (status === 404) return { kind: 'not-found', title: kitT('notice.notFound.title'), why: kitT('notice.notFound.why') }
  return { kind: 'error', title: kitT('notice.error.title'), why: kitT('notice.error.why', { status }) }
}
