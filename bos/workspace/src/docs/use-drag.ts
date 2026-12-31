// origin: siso build. Taking a page of the tree somewhere else, with a mouse or with a finger held on it: before, after or into another.
import { useRef, useState, type PointerEvent as Down } from 'react'
import type { How } from './pages.ts'

export interface Taken { id: string; x: number; y: number; aim: { id: string; how: How } | null }
interface Given { can: (id: string, on: string, how: How) => boolean; drop: (id: string, on: string, how: How) => void; /** It was held over a page that is shut. */ open: (id: string) => void }
const HOLD = 380, STEP = 6

/** Its line in the tree, once it is drawn where it went. */
export const focusOn = (nav: HTMLElement, id: string) => { requestAnimationFrame(() => nav.querySelector<HTMLElement>(`[data-page="${CSS.escape(id)}"]`)?.focus()) }

export function useDrag(given: Given) {
  const [taken, setTaken] = useState<Taken | null>(null), now = useRef(given)
  now.current = given
  const onPointerDown = (event: Down<HTMLElement>) => {
    const from = event.target as HTMLElement, leaf = from.closest<HTMLElement>('[data-drag]'), root = event.currentTarget
    if (!leaf || event.button || !event.isPrimary || from.closest('button')) return
    const id = leaf.dataset.drag!, finger = event.pointerType !== 'mouse', began = { x: event.clientX, y: event.clientY }, end = new AbortController(), on = { signal: end.signal }
    let last = began, up = false, aim: Taken['aim'] = null, over = '', hold = 0, wait = 0, roll = 0
    const aimed = (): Taken['aim'] => {
      const all = [...root.querySelectorAll<HTMLElement>('[data-drag]')], under = document.elementFromPoint(last.x, last.y)?.closest<HTMLElement>('[data-drag]'), page = under && root.contains(under) ? under : null, tail = all.at(-1)
      if (!page) return tail && last.y > tail.getBoundingClientRect().bottom ? { id: root.dataset.tail ?? '', how: 'after' } : null
      const { top, height } = page.getBoundingClientRect(), part = (last.y - top) / height
      if (part > .75 && page.dataset.open) { const next = all[all.indexOf(page) + 1]; if (next) return { id: next.dataset.drag!, how: 'before' } }
      return { id: page.dataset.drag!, how: part < .27 ? 'before' : part > .73 ? 'after' : 'in' }
    }
    const show = () => {
      const next = aimed(); aim = next?.id && next.id !== id && now.current.can(id, next.id, next.how) ? next : null
      const in_ = aim?.how === 'in' ? aim.id : ''; if (in_ !== over) { over = in_; clearTimeout(wait); if (over) wait = window.setTimeout(() => now.current.open(over), 650) }
      setTaken({ id, ...last, aim })
    }
    const start = () => { up = true; if (finger) navigator.vibrate?.(12); root.ownerDocument.getSelection()?.removeAllRanges(); show(); roll = window.setInterval(() => { const box = root.closest<HTMLElement>('.ws-tree'), view = box?.getBoundingClientRect(); if (box && view) { const by = last.y < view.top + 60 ? -9 : last.y > view.bottom - 60 ? 9 : 0; if (by) { box.scrollTop += by; show() } } }, 30) }
    const done = (drop: boolean) => {
      end.abort(); clearTimeout(hold); clearTimeout(wait); clearInterval(roll); if (!up) return
      const stop = (click: MouseEvent) => { click.preventDefault(); click.stopPropagation() }; window.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', stop, true), 60)
      setTaken(null); if (drop && aim) now.current.drop(id, aim.id, aim.how)
    }
    if (finger) hold = window.setTimeout(start, HOLD)
    window.addEventListener('pointermove', (move) => { last = { x: move.clientX, y: move.clientY }; const far = Math.hypot(last.x - began.x, last.y - began.y) > STEP; if (up) show(); else if (far && finger) done(false); else if (far) start() }, on)
    window.addEventListener('pointerup', () => done(true), on); window.addEventListener('pointercancel', () => done(false), on)
    window.addEventListener('keydown', (key) => { if (key.key === 'Escape') { key.stopPropagation(); done(false) } }, { ...on, capture: true })
    window.addEventListener('touchmove', (move) => { if (up) move.preventDefault() }, { ...on, passive: false }); window.addEventListener('contextmenu', (menu) => { if (finger) menu.preventDefault() }, on)
  }
  return { taken, onPointerDown }
}
