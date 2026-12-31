// uihub: siso:bos-dock
// A small floating bar of places. Under a pointer the icons near it grow and make room; on a phone it keeps four and puts
// the rest behind More. Nothing is laid out again while the pointer moves: icons only scale and slide.
import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { useSized } from '../hooks/page.ts'
import { useNextFrame } from '../hooks/time.ts'
import { Ellipsis } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './loved.css'

export interface DockItem { id: string; label: string; icon: ReactNode; href?: string; onPick?: () => void; /** A number that waits here. */ badge?: number }
export interface DockProps extends BosCommon {
  items: DockItem[]
  current?: string | null
  /** 'fixed' floats at the foot of the page; 'inline' stands where it is drawn. */
  placement?: 'fixed' | 'inline'
  /** How many stand on a phone before More. */
  phone?: number
  /** How much the icon under the pointer grows; 1 keeps them still. */
  grow?: number
  'aria-label'?: string
}

/** MOST: a bar never draws more than this, however wide the page or before its width is known. */
const CELL = 52, REACH = 130, MOST = 24
/** How far each icon grows and slides for a pointer at `x`, both measured from the bar's first icon. */
export function dockShape(count: number, x: number, grow: number, cell = CELL): { scale: number; shift: number }[] {
  const scales = Array.from({ length: count }, (_, i) => { const far = Math.abs(x - (i + .5) * cell); return far >= REACH ? 1 : 1 + (grow - 1) * (.5 + .5 * Math.cos((far / REACH) * Math.PI)) })
  const extra = scales.map((scale) => (scale - 1) * cell)
  // What has been added to the left of the pointer: the icon under it is split where the pointer stands in it.
  const left = extra.reduce((sum, add, i) => sum + add * Math.min(1, Math.max(0, x / cell - i)), 0)
  let before = 0
  return scales.map((scale, i) => { const shift = before + extra[i]! / 2 - left; before += extra[i]!; return { scale, shift } })
}

export function Dock({ items, current, placement = 'inline', phone = 4, grow = 1.55, status, why, onRetry, className, ...rest }: DockProps) {
  const t = useBosT(), room = useRef<HTMLDivElement>(null), bar = useRef<HTMLUListElement>(null), soon = useNextFrame()
  const [fits, setFits] = useState(MOST)
  useSized(room, (box) => { const wide = box.clientWidth; setFits(!wide ? MOST : Math.min(wide < 480 ? phone + 1 : MOST, Math.floor((wide - 16) / CELL))) }, `${phone} ${status}`)
  const [shown, rest_] = useMemo(() => {
    if (items.length <= fits) return [items, [] as DockItem[]]
    const keep = Math.max(1, fits - 1), first = items.slice(0, keep), here = items.find((item) => item.id === current)
    // Where you are is always on the bar.
    const list = here && !first.includes(here) ? [...first.slice(0, -1), here] : first
    return [list, items.filter((item) => !list.includes(item))]
  }, [items, fits, current])

  const draw = (x: number | null) => {
    soon(() => {
      const list = bar.current
      if (!list) return
      const cells = [...list.children] as HTMLElement[], shape = x === null ? null : dockShape(cells.length, x, grow)
      list.toggleAttribute('data-near', !!shape)
      cells.forEach((cell, i) => { cell.style.setProperty('--grow', String(shape?.[i]!.scale ?? 1)); cell.style.setProperty('--slide', `${shape?.[i]!.shift ?? 0}px`) })
      const first = shape?.[0], last = shape?.at(-1)
      list.style.setProperty('--from', `${first ? first.shift - ((first.scale - 1) * CELL) / 2 : 0}px`)
      list.style.setProperty('--to', `${last ? -(last.shift + ((last.scale - 1) * CELL) / 2) : 0}px`)
    })
  }
  const near = (event: PointerEvent<HTMLUListElement>) => {
    if (event.pointerType !== 'mouse' || grow <= 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const box = event.currentTarget.getBoundingClientRect()
    draw(event.clientX - box.left - 8)
  }
  const face = (item: DockItem) => <><span className="bos-dock-word" aria-hidden="true">{item.label}</span><span className="bos-dock-icon" aria-hidden="true">{item.icon}{item.badge ? <i>{item.badge > 99 ? '99+' : item.badge}</i> : null}</span><span className="sr-only">{item.label}{item.badge ? `, ${t('dock.waiting', { count: item.badge })}` : ''}</span></>
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('dock.label')} height={68}>{() => (
      <div ref={room} className="bos-dock-room" data-placement={placement}>
        <nav aria-label={rest['aria-label'] ?? t('dock.label')} className={['bos bos-dock', className].filter(Boolean).join(' ')}>
          <ul ref={bar} onPointerMove={near} onPointerLeave={() => draw(null)}>
            {shown.map((item) => <li key={item.id} data-here={item.id === current || undefined}>{item.href
              ? <a href={item.href} aria-current={item.id === current ? 'page' : undefined} onClick={item.onPick}>{face(item)}</a>
              : <button type="button" aria-current={item.id === current ? 'page' : undefined} onClick={item.onPick}>{face(item)}</button>}</li>)}
            {rest_.length ? <li>
              <DropdownMenu>
                <DropdownMenuTrigger aria-label={t('dock.more')}><span className="bos-dock-word" aria-hidden="true">{t('dock.more')}</span><span className="bos-dock-icon" aria-hidden="true"><Ellipsis />{rest_.some((item) => item.badge) ? <i data-dot="" /> : null}</span></DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="end" sideOffset={12} className="bos-dock-menu">
                  {rest_.slice(0, 60).map((item) => <DropdownMenuItem key={item.id} onClick={() => { item.onPick?.(); if (item.href) window.location.assign(item.href) }}>{item.icon}<span className="bos-dock-line">{item.label}</span>{item.badge ? <small>{item.badge > 99 ? '99+' : item.badge}</small> : null}</DropdownMenuItem>)}
                </DropdownMenuContent>
              </DropdownMenu>
            </li> : null}
          </ul>
        </nav>
      </div>
    )}</BosFrame>
  )
}
