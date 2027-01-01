// uihub: siso:bos-thumb-bar
// The selected place expands in a single floating row. The last tile opens every permitted place.
import { Fragment, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { LayoutGrid, X } from '../icons/index.ts'
import { placeIcon } from './place-icon.tsx'
import { movePlace } from './move-place.ts'
import { BosFrame } from '../core/frame.tsx'
import { inParts } from './in-parts.ts'
import { useBosT } from './say.ts'
import { pulledDown, useDialog } from './use-sheet.ts'
import { useTypingBelow } from './use-typing.ts'
import type { BosCommon } from '../core/types.ts'
import type { NotchPanel, NotchPlace } from './notch-frame.tsx'
import './thumb-bar.css'

export interface ThumbBarProps extends BosCommon {
  compact?: boolean
  places: NotchPlace[]
  current: string | null
  /** The ones that stand in the bar, four at most. Left out: the first four. */
  first?: string[]
  panels?: NotchPanel[]
  /** Stands over the tiles behind More: whose it is, a search. */
  head?: ReactNode
  /** Pressed the place it already stands in: the page goes back to its top. */
  onAgain?: () => void
}

const figure = (many: number | undefined) => (many ? <i>{many > 99 ? '99+' : many}</i> : null)
export function ThumbBar({ compact, places, current, first, panels = [], head, onAgain, status, why, onRetry, className }: ThumbBarProps) {
  const t = useBosT(), id = useId(), typing = useTypingBelow(), sheet = useRef<HTMLDialogElement>(null), [open, setOpen] = useState(false), [seen, setSeen] = useState(false)
  // Marked at the press itself: what the same press opens (Find anything) must not make its home in a sheet that is going.
  const shut = () => { sheet.current?.setAttribute('data-leaving', ''); setOpen(false) }
  const held = useMemo(() => { const pull = pulledDown(() => setOpen(false)); return (at: HTMLDialogElement | null) => { sheet.current = at; return pull(at) } }, [])
  useDialog(sheet, open)
  useEffect(() => {
    if (!open) return
    const close = () => shut()
    window.addEventListener('hashchange', close)
    window.addEventListener('popstate', close)
    return () => { window.removeEventListener('hashchange', close); window.removeEventListener('popstate', close) }
  }, [open])
  const ask = compact ? panels[0] : undefined, others = ask ? panels.slice(1) : panels
  const list = places.filter((one) => !one.aside), own = first?.flatMap((name) => list.find((one) => one.id === name) ?? []), row = (own?.length ? own : list.filter((one) => !one.hidden)).slice(0, ask ? 3 : 4), rest = list.filter((one) => !row.includes(one)), more = compact || rest.length > 0 || others.length > 0
  const many = row.length + Number(!!ask) + Number(more), at = row.findIndex((one) => one.id === current), stand = ask?.open ? row.length : at >= 0 ? at : more ? many - 1 : -1
  const all = compact ? t('notch.all') : t('notch.more'), behind = stand === many - 1 && more
  const link = (one: NotchPlace, tile: boolean) => {
    const on = one.id === current && (tile || !ask?.open), out = on && !tile ? undefined : 'bos-thumb-out', inner = <><span>{compact ? placeIcon(one.id, one.icon) : tile ? one.menuIcon ?? one.icon : one.icon}{figure(one.badge)}</span><b data-short={compact && !tile ? one.short : undefined}>{tile || compact ? one.label : one.short ?? one.label}</b></>, press = (event: React.MouseEvent<HTMLElement>) => { movePlace(event.currentTarget, one.id); shut(); if (on && !tile) onAgain?.(); one.onPick?.() }
    return one.href ? <a className={out} href={one.href} aria-current={on ? 'page' : undefined} onClick={press}>{inner}</a> : <button type="button" className={out} aria-current={on ? 'page' : undefined} onClick={press}>{inner}</button>
  }
  return (
    <div className={['bos bos-thumb', className].filter(Boolean).join(' ')} data-compact={compact || undefined} data-typing={typing || undefined} style={{ '--many': many, '--stand': stand } as CSSProperties}>
      <BosFrame status={status ?? (many ? 'ready' : 'empty')} why={why} onRetry={onRetry} label={t('notch.places')} height={56}>{() => <>
        <nav aria-label={t('notch.places')} style={{ '--others': row.length + Number(more) - 1, '--current': at < 0 ? row.length : at } as CSSProperties} data-end={stand === 0 ? 'start' : stand === many - 1 ? 'end' : undefined}>
          {stand < 0 ? null : <span className="bos-thumb-tongue" aria-hidden="true" />}
          <ul>{row.map((one) => <li key={one.id}>{link(one, false)}</li>)}
            {ask ? <li data-ask-button><button type="button" aria-pressed={ask.open} data-on={ask.open || undefined} onClick={ask.onToggle}><span>{ask.icon}{figure(ask.badge)}</span><b>{ask.label}</b></button></li> : null}
            {more ? <li><button type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls={id} className={behind ? undefined : 'bos-thumb-out'} data-on={behind || undefined} onClick={(event) => { movePlace(event.currentTarget, 'all'); setSeen(true); setOpen(true) }}><span>{compact ? placeIcon('all', null) : <LayoutGrid aria-hidden="true" />}{rest.some((one) => one.badge && one.id !== current) ? <em /> : null}</span><b>{all}</b></button></li> : null}</ul>
        </nav>
        {more ? <dialog ref={held} id={id} className="bos-thumb-sheet bos-thumb-out" aria-label={all} onCancel={(event) => { event.preventDefault(); shut() }} onClose={shut} onClick={(event) => { if (event.target === event.currentTarget) shut() }}>
          <div>
            <span className="bos-thumb-grip" aria-hidden="true" />
            {seen ? <>{compact ? <header><strong>{all}</strong><button type="button" aria-label={t('notch.back')} onClick={shut}><X /></button></header> : null}{head ? <div className="bos-thumb-head" onClick={shut}>{head}</div> : null}
              {inParts(list).map(([part, some]) => <Fragment key={part}>{part ? <h2 className="bos-thumb-part">{part}</h2> : null}<ul className="bos-thumb-tiles" data-away={some[0]!.hidden || undefined}>{some.map((one) => <li key={one.id} style={{ '--n': Math.min(list.indexOf(one), 24) } as CSSProperties}>{link(one, true)}</li>)}</ul></Fragment>)}
              {others.length ? <div className="bos-thumb-panels" role="group" aria-label={t('notch.panels')}>{others.map((one) => <button key={one.id} type="button" aria-pressed={one.open} onClick={() => { shut(); one.onToggle() }}>{one.icon}<span>{one.label}</span>{figure(one.badge)}</button>)}</div> : null}</> : null}
          </div>
        </dialog> : null}
      </>}</BosFrame>
    </div>
  )
}
