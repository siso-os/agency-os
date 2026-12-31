// origin: kit build. Three small hooks the parts share.
//   useMedia   whether a media query holds, now and after the window changes.
//   useOver    puts a list or a small panel over the page, right under (or over) the thing that opened it. It uses the
//              browser's own top layer (popover="manual"), so no drawer, table or scrolling box can clip it and it needs
//              no portal and no z-index; a browser without it draws the panel in place, under the field.
//   useOutside a press or a focus anywhere else.
import { useEffect, useLayoutEffect, useSyncExternalStore, type RefObject } from 'react'

export const PHONE = '(max-width: 767.98px)'
export const WIDE = '(min-width: 1000px)'
const canAsk = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'

export function useMedia(query: string): boolean {
  return useSyncExternalStore((changed) => {
    if (!canAsk()) return () => {}
    const list = window.matchMedia(query)
    list.addEventListener?.('change', changed)
    return () => list.removeEventListener?.('change', changed)
  }, () => canAsk() && window.matchMedia(query).matches, () => false)
}
export const usePhone = () => useMedia(PHONE)

const GAP = 4
const EDGE = 8

export function useOver(open: boolean, anchor: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>, { minWidth = 0, maxHeight = 420, align = 'start', fit = false }: {
  /** The panel is at least this wide even when its field is narrower. */
  minWidth?: number
  maxHeight?: number
  align?: 'start' | 'end'
  /** The panel keeps its own width instead of the field's. */
  fit?: boolean
} = {}) {
  useLayoutEffect(() => {
    const box = panel.current
    const from = anchor.current
    if (!open || !box || !from || typeof box.showPopover !== 'function') return
    try { box.showPopover() } catch { return } // already shown, or not in the page: drawn in place
    box.dataset.over = ''
    const place = () => {
      const r = from.getBoundingClientRect()
      const seen = window.visualViewport
      const height = seen ? seen.height + seen.offsetTop : window.innerHeight // above a phone's keyboard, not behind it
      const below = height - r.bottom - GAP - EDGE
      const above = r.top - GAP - EDGE
      const up = below < 200 && above > below
      if (!fit) box.style.width = `${Math.min(Math.max(r.width, minWidth), window.innerWidth - EDGE * 2)}px`
      const width = box.offsetWidth
      const left = align === 'end' ? r.right - width : r.left
      box.style.left = `${Math.max(EDGE, Math.min(left, window.innerWidth - EDGE - width))}px`
      box.style.maxHeight = `${Math.max(120, Math.min(maxHeight, up ? above : below))}px`
      box.style.top = up ? 'auto' : `${r.bottom + GAP}px`
      box.style.bottom = up ? `${window.innerHeight - r.top + GAP}px` : 'auto'
    }
    place()
    const grown = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null
    grown?.observe(from)
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    window.visualViewport?.addEventListener('resize', place)
    return () => {
      grown?.disconnect()
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
      window.visualViewport?.removeEventListener('resize', place)
      delete box.dataset.over
      if (box.isConnected) box.hidePopover()
    }
  }, [open, anchor, panel, minWidth, maxHeight, align, fit])
}

export function useOutside(on: boolean, inside: RefObject<HTMLElement | null>, leave: () => void) {
  useEffect(() => {
    if (!on) return
    const away = (e: Event) => { if (!inside.current?.contains(e.target as Node)) leave() }
    document.addEventListener('pointerdown', away)
    document.addEventListener('focusin', away)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('focusin', away) }
  })
}
