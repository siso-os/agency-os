// origin: siso:widget-board (packages/ui/packages/siso-widgets, copied to ../library/widgets by
// scripts/siso-port.mjs): its five data states and 12-column bands, placed by its own placeWidgets. The frame is the kit's:
// Vietnamese words, kit parts for each state (Skeleton at the body's real height, StateNotice), --sys roles.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button } from '../button/button.tsx'
import { StateNotice } from '../state-notice/state-notice.tsx'
import { defaultWidgetLayout, placeWidgets, type WidgetBand, type WidgetSpan } from '../library/widgets/layout.ts'
import './widget.css'
import { useKitT } from '../i18n/kit.ts'


/** What a widget's data is doing. The same five states as SISO's widget board. */
export type WidgetState =
  | { state: 'ready' }
  | { state: 'loading' }
  | { state: 'empty'; title?: string; why: string }
  | { state: 'error'; title?: string; why: string }
  | { state: 'stale'; why: string }

export interface WidgetProps {
  title: ReactNode
  /** One short line under the title: the period, the source. */
  note?: ReactNode
  /** Controls at the right of the head (a period switch, a link). One at most, by the house rules. */
  actions?: ReactNode
  state?: WidgetState
  /** The body's height in px, kept in every state so nothing jumps when data lands. */
  height?: number
  onRetry?: () => void
  footer?: ReactNode
  children?: ReactNode
  className?: string
  id?: string
}

const READY: WidgetState = { state: 'ready' }

/** One dashboard tile: a head, a body that tells the truth about its data, an optional foot. */
export function Widget({ title, note, actions, state = READY, height, onRetry, footer, children, className, id }: WidgetProps) {
  const t = useKitT()
  const body = { minHeight: height }
  return (
    <section id={id} className={['kit-widget', className].filter(Boolean).join(' ')} data-state={state.state}>
      <header className="kit-widget-head">
        <div className="kit-widget-title">
          <h3>{title}</h3>
          {note ? <p>{note}</p> : null}
        </div>
        {actions ? <div className="kit-widget-actions">{actions}</div> : null}
      </header>
      {state.state === 'stale' ? <p className="kit-widget-stale" role="status">{state.why}</p> : null}
      <div className="kit-widget-body" style={body} aria-busy={state.state === 'loading' || undefined}>
        {state.state === 'loading' ? (
          <div className="kit-widget-skeleton" style={{ height: height ?? 160 }} role="status" aria-label={t('loading')}><span /><span /><span /></div>
        ) : state.state === 'empty' ? (
          <StateNotice kind="empty" title={state.title ?? t('empty.data')} why={state.why} />
        ) : state.state === 'error' ? (
          <StateNotice kind="error" title={state.title ?? t('error.data')} why={state.why}
            action={onRetry ? <Button size="sm" variant="outline" onClick={onRetry}><RotateCcw aria-hidden="true" />{t('table.retry')}</Button> : undefined} />
        ) : children}
      </div>
      {footer ? <footer className="kit-widget-foot">{footer}</footer> : null}
    </section>
  )
}

export interface BoardItem {
  id: string
  /** glance (KPI tiles), work (the charts and lists the page is for), detail. */
  band: WidgetBand
  /** Columns of 12 at desk width; every item takes the full row at 600 px and below. */
  span: WidgetSpan
  /** Narrowest it reads well at, in px: the board widens it before it gets thinner. Default 300. */
  minWidth?: number
  node: ReactNode
}

/** Lays widgets out in bands (glance, then work, then detail) on 12 columns, with SISO's packing: reading order kept,
 *  nothing stretched or back-filled, a widget widened rather than squeezed below its minimum width. */
export function WidgetBoard({ items, label, gap = 16 }: { items: BoardItem[]; label: string; gap?: number }) {
  const root = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(1200)
  useEffect(() => {
    const el = root.current
    if (!el) return
    const read = () => setWidth(el.getBoundingClientRect().width)
    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const defs = items.map(({ id, band, span, minWidth }) => ({ id, band, span, minWidth }))
  const placements = placeWidgets(defs, defaultWidgetLayout(defs), width, gap)
  const bands = (['glance', 'work', 'detail'] as const).filter((band) => placements.some((p) => p.band === band))
  return (
    <div ref={root} className="kit-board" aria-label={label} role="region" style={{ gap }}>
      {bands.map((band) => (
        <div key={band} className="kit-board-band" data-band={band} style={{ gap }}>
          {placements.filter((p) => p.band === band).map((p) => (
            <div key={p.id} className="kit-board-cell" style={{ gridColumn: `${p.column} / span ${p.span}`, gridRow: p.row }}>
              {items.find((item) => item.id === p.id)?.node}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
