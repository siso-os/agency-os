// origin: siso:os-frame (shadcn:sidebar), the side nav's own pieces
// The rows of the side nav: places under their group, a pin on each, and the edge that drags to a width.
import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { usePeek } from './use-peek.ts'
import { ChevronRight, Pin, PinOff } from 'lucide-react'
import { SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@siso-blocks/ui'
import { SIDE_BASE, SIDE_MAX, SIDE_MIN, clampSide } from './prefs.ts'
import './frame.css'

export interface OsPlace {
  id: string
  label: string
  href: string
  icon?: ReactNode
  /** A quiet total, or with `tone: 'due'` a number that waits for this person. */
  count?: number
  tone?: 'quiet' | 'due'
  /** What the count means, for a screen reader: "3 waiting for you". */
  countLabel?: string
  /** The name on the phone's tab bar, when `label` is too long for it. */
  short?: string
}
export interface OsPlaceGroup {
  id: string
  label?: string
  places: OsPlace[]
  /** Starts shut, as one row with this name and the number of places in it (what is planned, admin). */
  fold?: string
}
export interface SideWords { pin: string; unpin: string; pinned: string; width: string }

function Row({ place, active, pinned, onPin, words }: { place: OsPlace; active: boolean; pinned?: boolean; onPin?: () => void; words: SideWords }) {
  const { isMobile, setOpenMobile } = useSidebar()
  return (
    <SidebarMenuItem className="osf-row">
      <SidebarMenuButton asChild isActive={active} tooltip={place.label}>
        <a href={place.href} data-page={place.id} aria-current={active ? 'page' : undefined} onClick={() => { if (isMobile) setOpenMobile(false) }}>
          {place.icon}<span className="osf-row-label">{place.label}</span>
        </a>
      </SidebarMenuButton>
      {place.count ? <SidebarMenuBadge className="osf-count" data-tone={place.tone ?? 'quiet'}><span aria-hidden={place.countLabel ? 'true' : undefined}>{place.count > 999 ? '999+' : place.count}</span>{place.countLabel ? <span className="sr-only">{place.countLabel}</span> : null}</SidebarMenuBadge> : null}
      {onPin ? <button type="button" className="osf-pin" data-pin={place.id} aria-pressed={pinned} aria-label={`${pinned ? words.unpin : words.pin}: ${place.label}`} title={pinned ? words.unpin : words.pin} onClick={onPin}>{pinned ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}</button> : null}
    </SidebarMenuItem>
  )
}

export function Group({ group, current, pins, onPin, words, open, onOpen }: { group: OsPlaceGroup; current: string | null; pins: string[]; onPin?: (id: string) => void; words: SideWords; open?: boolean; onOpen: (open: boolean) => void }) {
  const holds = group.places.some((place) => place.id === current)
  const shown = !group.fold || holds || !!open
  if (!group.places.length) return null
  return (
    <SidebarGroup className="osf-group">
      {group.fold ? (
        <SidebarMenu><SidebarMenuItem>
          <SidebarMenuButton className="osf-fold" data-fold={group.id} aria-expanded={shown} tooltip={group.fold} onClick={() => onOpen(!shown)}>
            <ChevronRight aria-hidden="true" /><span className="osf-row-label">{group.fold}</span>
          </SidebarMenuButton>
          <SidebarMenuBadge className="osf-count" data-tone="quiet">{group.places.length}</SidebarMenuBadge>
        </SidebarMenuItem></SidebarMenu>
      ) : group.label ? <SidebarGroupLabel className="osf-group-label">{group.label}</SidebarGroupLabel> : null}
      {shown ? <SidebarGroupContent><SidebarMenu>{group.places.map((place) => <Row key={place.id} place={place} active={place.id === current} pinned={pins.includes(place.id)} onPin={onPin && !group.fold ? () => onPin(place.id) : undefined} words={words} />)}</SidebarMenu></SidebarGroupContent> : null}
    </SidebarGroup>
  )
}

/** Where the nav went when it is shut away: a strip at the page's edge. Rest the pointer on it and the nav slides over the
 *  page; leave the nav and it goes again. The button in the header and ⌘B open it for good. */
export function Peek({ away }: { away: boolean }) {
  const { state, isMobile } = useSidebar(), gone = away && state === 'collapsed' && !isMobile
  const strip = useRef<HTMLDivElement>(null)
  usePeek(gone, strip)
  return <div ref={strip} className="osf-peek" data-on={gone || undefined} aria-hidden="true" />
}

/** The nav's right edge. Drag it, or focus it and use the arrows; a double click puts the width back; dragged far left it
 *  shuts to icons. */
export function Edge({ width, onWidth, words }: { width: number; onWidth: (width: number, done: boolean) => void; words: SideWords }) {
  const { setOpen, state } = useSidebar()
  const from = useRef<{ x: number; width: number } | null>(null)
  const [held, setHeld] = useState(false)
  if (state === 'collapsed') return null
  const at = (event: PointerEvent) => from.current!.width + event.clientX - from.current!.x
  const down = (event: PointerEvent<HTMLDivElement>) => { if (event.button !== 0) return; event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); from.current = { x: event.clientX, width }; setHeld(true); document.documentElement.dataset.osfDrag = '' }
  const move = (event: PointerEvent) => { if (from.current) onWidth(clampSide(at(event)), false) }
  const up = (event: PointerEvent) => {
    if (!from.current) return
    const reached = at(event)
    if (reached < SIDE_MIN - 70) { onWidth(from.current.width, true); setOpen(false) } else onWidth(clampSide(reached), true)
    from.current = null; setHeld(false); delete document.documentElement.dataset.osfDrag
  }
  const key = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 12 : event.key === 'ArrowLeft' ? -12 : 0
    if (step) { event.preventDefault(); onWidth(clampSide(width + step), true) }
    if (event.key === 'Home') { event.preventDefault(); onWidth(SIDE_BASE, true) }
  }
  return <div className="osf-edge" role="separator" tabIndex={0} aria-orientation="vertical" aria-label={words.width} aria-valuemin={SIDE_MIN} aria-valuemax={SIDE_MAX} aria-valuenow={width} data-held={held || undefined}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} onDoubleClick={() => onWidth(SIDE_BASE, true)} />
}
