// uihub: siso:bos-frame
// The one state frame every bank component draws through (house rules 9 and 10): loading is a skeleton at the real
// size, empty says why, error and offline offer Thử lại, forbidden says who can grant it, stale keeps the content and
// says how old it is. Block parts use the kit's StateNotice; inline parts (chips, badges) draw a one-glyph version.
import { useState, type ReactNode } from 'react'
import { Clock3, CloudOff, Lock, RotateCcw, TriangleAlert } from 'lucide-react'
import { Button, StateNotice, formatNumber, getLocale, intlLocale, useLocale } from '@siso-blocks/ui'
import type { BosStatus } from './types.ts'
import { useFrameT } from './say.ts'
import './bos.css'

export interface BosFrameProps {
  status?: BosStatus
  why?: string
  onRetry?: () => void
  /** What the data is, lower case, for the state lines: "đơn hàng", "tồn kho". */
  label: string
  /** Inline (a chip or a badge in a row) or block (a card, a list, a table). */
  inline?: boolean
  /** The ready body's height in px, kept by the skeleton so nothing jumps. */
  height?: number
  /** The ready chip's width in px, kept by the inline skeleton. */
  width?: number
  /** Optional concrete next step rendered in error/offline/forbidden states. */
  nextStep?: ReactNode
  /** The ready body. A function, so nothing reads the data until it is there. */
  children: () => ReactNode
}

export function BosFrame({ status = 'ready', why, onRetry, label, inline, height = 120, width = 96, nextStep, children }: BosFrameProps) {
  const t = useFrameT()
  const retry = onRetry ? (
    <Button size="sm" variant="outline" onClick={onRetry}><RotateCcw aria-hidden="true" />{t('core.retry')}</Button>
  ) : undefined

  if (status === 'ready') return <>{children()}</>

  if (inline) {
    if (status === 'loading') return <span className="bos-skel bos-skel-inline" style={{ inlineSize: width }} role="status" aria-label={t('core.loading', { label })} />
    if (status === 'stale') return <span className="bos-inline-stale">{children()}<span className="bos-inline-mark" data-kind="stale" title={why ?? t('core.stale')}><Clock3 size={12} aria-hidden="true" /><span className="sr-only">{t('core.stale')} {why}</span></span></span>
    const Icon = status === 'error' ? TriangleAlert : status === 'offline' ? CloudOff : status === 'forbidden' ? Lock : null
    const text = status === 'empty' ? t('core.empty', { label }) : status === 'error' ? t('core.error', { label }) : status === 'offline' ? t('core.offline') : t('core.noRight')
    return (
      <span className="bos-inline-state" data-kind={status} title={why ?? text} role={status === 'error' ? 'alert' : 'status'}>
        {Icon ? <Icon size={12} aria-hidden="true" /> : <span aria-hidden="true">—</span>}
        <span className={status === 'empty' ? 'sr-only' : 'bos-inline-text'}>{status === 'forbidden' ? t('core.noRight') : text}</span>
        {(status === 'error' || status === 'offline') && onRetry ? (
          <button type="button" className="bos-inline-retry" onClick={onRetry} aria-label={t('core.retry')}><RotateCcw size={12} aria-hidden="true" /></button>
        ) : null}
      </span>
    )
  }

  if (status === 'loading') {
    return <div className="bos-skel" style={{ blockSize: height }} role="status" aria-busy="true" aria-label={t('core.loading', { label })}><span /><span /><span /></div>
  }
  if (status === 'stale') {
    return (
      <div className="bos-stale-wrap">
        <p className="bos-stale" role="status"><Clock3 size={14} aria-hidden="true" />{t('core.stale')}{why ? ` ${why}` : ''}</p>
        {children()}
      </div>
    )
  }
  if (status === 'empty') return <StateNotice kind="empty" title={t('core.empty', { label })} why={why ?? t('core.emptyWhy')} action={nextStep} />
  if (status === 'error') return <StateNotice kind="error" title={t('core.error', { label })} why={why ?? t('core.errorWhy')} action={nextStep ?? retry} />
  if (status === 'offline') return <StateNotice kind="offline" title={t('core.offline')} why={why ?? t('core.offlineWhy', { label })} action={nextStep ?? retry} />
  return <StateNotice kind="forbidden" title={t('core.forbidden', { label })} why={why ?? t('core.forbiddenWhy')} action={nextStep} />
}

/** Text that may be very long (Vietnamese names, addresses): one line, cut with … at the end of the line in either
 *  direction (dir="auto"), the full text on hover and for screen readers. */
export function Trunc({ children, lines = 1, className }: { children: string; lines?: 1 | 2; className?: string }) {
  return <span className={['bos-trunc', className].filter(Boolean).join(' ')} data-lines={lines} dir="auto" title={children}>{children}</span>
}

/** A long list drawn a page at a time (10.000 lines never hit the DOM at once). */
export function useWindow<T>(items: readonly T[], step = 50) {
  const [count, setCount] = useState(step)
  const shown = items.slice(0, count)
  return { shown, total: items.length, step, showMore: () => setCount((n) => n + step), hasMore: count < items.length }
}

/** The line under a windowed list: how many are shown and a button for the next page. */
export function MoreRow({ shown, total, step, onMore }: { shown: number; total: number; step: number; onMore: () => void }) {
  const t = useFrameT()
  return (
    <div className="bos-more">
      <span className="bos-more-count">{t('core.showing', { shown: formatNumber(shown), total: formatNumber(total) })}</span>
      <Button size="sm" variant="outline" onClick={onMore}>{t('core.more', { step: formatNumber(Math.min(step, total - shown)), count: step })}</Button>
    </div>
  )
}

/** A percent in the page's language: 12,5% / 12.5%. */
export function formatPct(value: number | null | undefined, digits = 1, sign = false): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const text = new Intl.NumberFormat(intlLocale(getLocale()), { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(Math.abs(value) * 100)
  const mark = value < 0 ? '−' : sign && value > 0 ? '+' : ''
  return `${mark}${text}%`
}

/** Two letters for an avatar: "Trần Quốc Tuấn" -> "TT" (first and last word). */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return '?'
  const first = words[0]!.charAt(0)
  const last = words.length > 1 ? words[words.length - 1]!.charAt(0) : ''
  return (first + last).toLocaleUpperCase('vi')
}

/** Re-render when the language switches (for parts that only use format helpers). */
export const useBosLocale = useLocale
