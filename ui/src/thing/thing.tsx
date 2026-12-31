// uihub: siso:thing
import { Component, createRef, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { Button } from '../button/button.tsx'
import { EASE, MOVE, still } from '../motion/time.ts'
import './thing.css'

export type ThingSize = 'row' | 'card' | 'open'
export interface ThingProps {
  size: ThingSize
  layout?: string
  name: string
  who?: ReactNode
  picture: ReactNode
  people?: boolean
  state?: ReactNode
  sum?: ReactNode
  line?: ReactNode
  compactLine?: ReactNode
  facts?: ReactNode
  menu?: ReactNode
  accent?: string | undefined
  selected?: boolean
  late?: boolean
  act?: { label: string; run: () => void } | undefined
  /** In lists with a detail pane, the title opens that pane at any size. */
  preview?: { at: number; active: boolean; href: string; open: () => void }
  onVisit?: () => void
  onSize: (next: ThingSize) => void
}
type Positions = Map<HTMLElement, DOMRect> & { opacity?: string }
type Track = [HTMLElement, Keyframe[]]
const pending = new Map<HTMLElement, () => () => void>()
/** Measure every destination before starting any track in this React commit. */
function flush() {
  const writes = Array.from(pending.values(), measure => measure())
  pending.clear()
  for (const write of writes) write()
}
export class Thing extends Component<ThingProps, object, Positions | null> {
  private host = createRef<HTMLElement>()
  private moving: Animation[] = []
  getSnapshotBeforeUpdate(prev: ThingProps): Positions | null {
    const host = this.host.current
    if (!host || (prev.size === this.props.size && prev.layout === this.props.layout)) return null
    const box = host.getBoundingClientRect(), positions: Positions = new Map()
    if (!still() && typeof host.animate === 'function' && box.width && box.bottom > 0 && box.top < innerHeight) {
      for (const part of host.querySelectorAll<HTMLElement>('[data-travel]')) positions.set(part, part.getBoundingClientRect())
      positions.opacity = getComputedStyle(host.firstElementChild!).opacity
    }
    return positions
  }
  componentDidUpdate(prev: ThingProps, _state: object, positions?: Positions | null) {
    const host = this.host.current
    if (!positions || !host) return
    this.moving.forEach(move => move.cancel())
    this.moving = []
    pending.delete(host)
    host.style.contentVisibility = positions.size ? 'visible' : ''
    if (host.contains(document.activeElement)) host.scrollIntoView?.({ block: 'nearest' })
    if (!positions.size) return
    if (!pending.size) queueMicrotask(flush)
    pending.set(host, () => {
      const tracks: Track[] = [], box = host.getBoundingClientRect()
      if (!host.isConnected || box.bottom <= 0 || box.top >= innerHeight) return () => { host.style.contentVisibility = '' }
      const folding = this.props.size === 'row', spreading = prev.size === 'row'
      // Only the empty plate changes aspect ratio. Each foreground piece moves
      // directly between its own screen positions, with a uniform scale.
      for (const [part, from] of positions) {
        const to = part.getBoundingClientRect()
        if (!from.height || !to.height || !to.width) continue
        const plate = part === host.firstElementChild
        const dx = from.left - to.left + (from.width - to.width) / 2
        const dy = from.top - to.top + (from.height - to.height) / 2
        const sx = from.width / to.width, sy = from.height / to.height
        const aspect = Math.min(sx, sy)
        const end = plate ? getComputedStyle(part).opacity : ''
        tracks.push([part, Array.from({ length: 17 }, (_, i) => {
          // Finish travel before labels come back, especially when a card folds.
          const left = Math.max(0, 1 - i / 14)
          const across = spreading ? left ** 3 : folding ? 1 - (1 - left) ** 3 : left
          const down = spreading ? 1 - (1 - left) ** 2 : folding ? left ** 2 : left
          if (plate) {
            const width = spreading ? left ** 5 : folding ? 1 - (1 - left) ** 5 : left
            const x = across * (from.left - to.left) + width * (from.width - to.width) / 2
            return { transform: `translate(${x}px,${dy * down}px) scale(${1 + width * (sx - 1)},${1 + down * (sy - 1)})`,
              opacity: Number(end) + left * (Number(positions.opacity) - Number(end)) }
          }
          const arc = spreading || folding ? Math.sin(Math.PI * across) : 0
          const lift = arc * (part.classList.contains('kit-thing-art') ? -10 : 36)
          return { transform: `translate(${across * dx}px,${down * dy + lift}px) scale(${1 + down * (aspect - 1)})` }
        })])
      }
      for (const part of host.querySelectorAll<HTMLElement>('.kit-thing-meta,.kit-thing-brief,.kit-thing-sum,.kit-thing-line,.kit-thing-facts,.kit-thing-acts')) {
        tracks.push([part, [{ opacity: 0 }, { opacity: 0, offset: .9 }, { opacity: 1 }]])
      }
      return () => {
        this.moving = tracks.map(([node, frames]) => {
          const move = node.animate(frames, { duration: MOVE.grow, easing: EASE.out })
          return move
        })
        const last = this.moving.at(-1)
        if (last) last.onfinish = () => { host.style.contentVisibility = '' }
        else host.style.contentVisibility = ''
      }
    })
  }
  render() {
    const { size, name, who, picture, state, sum, line, compactLine, facts, menu, accent, selected, late, act, preview, onSize, onVisit } = this.props
    const open = size === 'open'
    return <article className="kit-thing" data-look-at={preview?.at} aria-current={preview?.active || undefined} ref={this.host} data-size={size} data-people={this.props.people || undefined} data-compact={(size === 'row' && compactLine != null) || undefined} data-late={late || undefined} data-selected={selected || undefined}
      style={accent ? { '--thing-ink': accent } as CSSProperties : undefined}>
      <div className="kit-thing-plate" aria-hidden="true" data-travel="" />
      <div className="kit-thing-meta">{state}{who}</div>
      <div className="kit-thing-art" data-travel="">{picture}</div>
      <div className="kit-thing-title">
        {preview ? <a className="kit-thing-name" href={preview.href} onClick={event => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
          event.preventDefault()
          preview.open()
        }}><span data-travel="">{name}</span></a> : <button type="button" className="kit-thing-name" aria-expanded={open && onVisit ? undefined : open}
          onKeyDown={(e) => { if (open && e.key === 'Escape') { e.stopPropagation(); onSize('card') } }}
          onClick={open && onVisit ? onVisit : () => onSize(size === 'card' ? 'open' : 'card')}><span data-travel="">{name}</span></button>}
        {sum != null && <strong className="kit-thing-sum">{sum}</strong>}
      </div>
      {line && <div className="kit-thing-line">{line}</div>}
      {size === 'row' && compactLine != null && <div className="kit-thing-brief">{compactLine}</div>}
      {open && facts && <div className="kit-thing-facts">{facts}</div>}
      <div className="kit-thing-acts">
        {act && <Button key={open ? 'default' : 'ghost'} variant={open ? 'default' : 'ghost'} size={open ? 'default' : 'sm'} onClick={act.run}>{act.label}<ArrowRight aria-hidden="true" /></Button>}
        {menu}
      </div>
    </article>
  }
}
