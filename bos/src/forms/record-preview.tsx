// uihub: siso:bos-record-preview
// Ant Design SplitBar (MIT), adapted to a trailing pane. The list stays mounted across record changes.
import { useId, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowUpRight, ChevronDown, ChevronUp, X } from 'lucide-react'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import { usePane } from './use-daily.ts'
import './forms.css'

export interface RecordPreviewProps extends BosCommon {
  children: ReactNode
  /** Omit to show only the list. */
  detail?: ReactNode
  title: string
  view: string
  index: number
  count: number
  href: string
  onPick: (index: number) => void
  onClose: () => void
  /** Width in percent. Hosts scope this preference to the current user. */
  store?: { get: () => number | undefined; set: (width: number) => void }
}
const bound = (n: number) => Number.isFinite(n) ? Math.round(Math.min(65, Math.max(30, n))) : 42
export function RecordPreview({ children, detail, title, view, index, count, href, onPick, onClose, store, className, readOnly, ...frame }: RecordPreviewProps) {
  const t = useBosT(), id = useId(), root = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(() => bound(store?.get() ?? 42))
  const open = detail != null && index >= 0 && index < count
  const pane = usePane(open)
  const drag = useRef<{ id: number; width: number; x: number; size: number } | null>(null)
  const change = (n: number) => { setWidth(bound(n)); store?.set(bound(n)) }
  const pick = (n: number) => {
    if (n < 0 || n >= count) return
    if (n === 0 || n === count - 1) pane.current?.focus({ preventScroll: true })
    onPick(n)
  }
  return <BosFrame {...frame} label={t('peek.label')} height={320}>{() => (
    <div ref={root} className={['bos-preview', className].filter(Boolean).join(' ')} data-open={open || undefined}
      style={{ '--pane': width + '%' } as React.CSSProperties}>
      <div className="bos-preview-list">{children}</div>
      {open && <>
        <div role="separator" aria-orientation="vertical" aria-controls={id} tabIndex={readOnly ? -1 : 0}
          aria-label={t('peek.width')} aria-valuemin={30} aria-valuemax={65} aria-valuenow={width}
          aria-valuetext={width + '%'} className="bos-preview-edge"
          onPointerDown={e => {
            if (readOnly || !e.isPrimary || e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { id: e.pointerId, x: e.clientX, width, size: root.current!.clientWidth }
          }}
          onPointerMove={e => {
            const from = drag.current
            if (from?.id === e.pointerId && from.size) setWidth(bound(from.width + (from.x - e.clientX) * 100 / from.size))
          }}
          onPointerUp={e => {
            const from = drag.current
            if (from?.id !== e.pointerId) return
            drag.current = null
            if (from.size) change(from.width + (from.x - e.clientX) * 100 / from.size)
          }}
          onLostPointerCapture={() => { if (drag.current) setWidth(drag.current.width); drag.current = null }}
          onDoubleClick={() => { if (!readOnly) change(42) }}
          onKeyDown={e => {
            if (readOnly) return
            const step = e.shiftKey ? 10 : 2
            const n = ({ ArrowLeft: width + step, ArrowRight: width - step, Home: 65, End: 30, Enter: 42 } as Record<string, number>)[e.key]
            if (n !== undefined) { e.preventDefault(); change(n) }
            if (e.key === 'Escape') { e.stopPropagation(); onClose() }
          }} />
        <aside id={id} ref={pane} className="bos-preview-pane" tabIndex={-1} aria-label={t('peek.label')}
          onKeyDown={e => {
            if (!e.currentTarget.contains(e.target as Node) || e.defaultPrevented || e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
              (e.target as Element).closest('input, textarea, select, [contenteditable], [role="dialog"], [role="menu"], [role="combobox"]')) return
            if (e.key === 'Escape') { e.stopPropagation(); onClose() }
            if (e.key === 'j' || e.key === 'k') { e.preventDefault(); pick(index + (e.key === 'j' ? 1 : -1)) }
          }}>
          <header>
            <button type="button" onClick={onClose} aria-label={t('peek.close')}><X aria-hidden="true" /><ArrowLeft aria-hidden="true" /></button>
            <span>{view}</span>
            <small aria-live="polite" aria-atomic="true"><span className="sr-only">{title} </span>{t('peek.of', { i: index + 1, n: count })}</small>
            <button type="button" onClick={() => pick(index - 1)} disabled={!index} aria-label={t('peek.prev')}><ChevronUp aria-hidden="true" /></button>
            <button type="button" onClick={() => pick(index + 1)} disabled={index + 1 === count} aria-label={t('peek.next')}><ChevronDown aria-hidden="true" /></button>
            <a href={href} aria-label={t('peek.full')} title={t('peek.full')}><ArrowUpRight aria-hidden="true" /></a>
          </header>
          <div key={index} className="bos-preview-detail"><h2>{title}</h2>{detail}</div>
        </aside>
      </>}
    </div>
  )}</BosFrame>
}
