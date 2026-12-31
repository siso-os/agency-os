// uihub: arc:bottom-sheet
// Drawn again on the browser's own <dialog>, with arc:drawer's desk shape.
// One surface for "open this without leaving the page": from the right on a desk, from the bottom on a phone, where it
// can be pulled down by its head. Its buttons stay in view at the foot. The browser's <dialog> keeps the focus inside,
// gives it back afterwards, and closes on Escape and on a phone's Back.
import { useId, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { useOpenDialog } from './use-open-dialog.ts'
import { createPortal } from 'react-dom'
import { X } from '../icons/index.ts'
import { heldEnter, startIn } from './start-in.ts'
import { usePartT } from './words.ts'
import './sheet.css'

export interface SheetProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  /** One short line under the title: who, which document. */
  description?: ReactNode
  /** Beside the title: a badge, a "…" menu. */
  aside?: ReactNode
  /** The buttons, always in view. The last one is the main one. */
  footer?: ReactNode
  /** Width on a desk: 420, 560 or 760 px. */
  size?: 'narrow' | 'normal' | 'wide'
  /** On a phone: as tall as what is in it (default) or the whole screen. */
  phone?: 'fit' | 'full'
  /** Explicit focus restoration target (fixes Safari returning focus nowhere after a clicked trigger closes the drawer). */
  returnFocusTo?: RefObject<HTMLElement | null>
  className?: string
  children: ReactNode
}

/** Tracks whether a drawer/sheet is still open for the same record so late async responses are ignored. */
export function useStillOpen(open: boolean, key?: string | number | null) {
  const tokenRef = useRef({ open, key, gen: 0 })
  if (tokenRef.current.open !== open || tokenRef.current.key !== key) {
    tokenRef.current = { open, key, gen: tokenRef.current.gen + 1 }
  }
  const capture = () => tokenRef.current.gen
  const isCurrent = (gen: number) => tokenRef.current.open && tokenRef.current.gen === gen
  return { capture, isCurrent }
}

/** A pull this far (or this fast) lets go of the sheet. */
const PULL = 110
const FLICK = 0.6

/** Something opened over the sheet (an answer list, a menu, a question): Escape and the page behind belong to it first. */
const busyAbove = (dialog: HTMLElement) => !!dialog.querySelector('[data-over], [data-slot="dialog-content"], .kit-ss-pop')

export function Sheet({ open, onClose, title, description, aside, footer, size = 'normal', phone = 'fit', returnFocusTo, className, children }: SheetProps) {
  const t = usePartT()
  const id = useId()
  const ref = useRef<HTMLDialogElement>(null)
  const head = useRef<HTMLHeadingElement>(null)
  const pull = useRef<{ id: number; from: number; at: number; when: number; speed: number } | null>(null)
  const [here, setHere] = useState(open)
  if (open && !here) setHere(true)
  const close = useRef(onClose)
  close.current = onClose

  useOpenDialog(ref, open, here, () => startIn(ref.current!, head.current), () => setHere(false), returnFocusTo)

  const down = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' || (e.target as HTMLElement).closest('button, a, input')) return
    pull.current = { id: e.pointerId, from: e.clientY, at: e.clientY, when: e.timeStamp, speed: 0 }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const drag = (e: PointerEvent<HTMLElement>) => {
    const p = pull.current
    if (!p || p.id !== e.pointerId || !ref.current) return
    p.speed = (e.clientY - p.at) / Math.max(1, e.timeStamp - p.when)
    p.at = e.clientY; p.when = e.timeStamp
    ref.current.dataset.pulled = ''
    ref.current.style.setProperty('--ds-pull', `${Math.max(0, e.clientY - p.from)}px`)
  }
  const drop = () => {
    const p = pull.current
    pull.current = null
    const dialog = ref.current
    if (!p || !dialog) return
    delete dialog.dataset.pulled
    if (p.at - p.from > PULL || p.speed > FLICK) close.current()
    else dialog.style.setProperty('--ds-pull', '0px')
  }

  if (!here) return null
  const dialog = (
    <dialog ref={ref} className={['ds-sheet', className].filter(Boolean).join(' ')} data-size={size} data-phone={phone}
      aria-labelledby={`${id}-t`} aria-describedby={description ? `${id}-d` : undefined}
      onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); if (!busyAbove(e.currentTarget)) close.current() }}
      onClose={(e) => { if (e.target === e.currentTarget && open) close.current() }}
      onClick={(e) => { if (e.target === e.currentTarget && !busyAbove(e.currentTarget)) close.current() }}>
      <div className="ds-sheet-panel" data-band="drawer" onKeyDown={heldEnter}>
        <header className="ds-sheet-head" onPointerDown={down} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop}>
          <span className="ds-sheet-grip" aria-hidden="true" />
          <div className="ds-sheet-titles">
            <h2 id={`${id}-t`} ref={head} tabIndex={-1}>{title}</h2>
            {description ? <p id={`${id}-d`}>{description}</p> : null}
          </div>
          {aside}
          <button type="button" className="ds-sheet-x" aria-label={t('close')} onClick={() => close.current()}><X size={18} aria-hidden="true" /></button>
        </header>
        <div className="ds-sheet-body">{children}</div>
        {footer ? <footer className="ds-sheet-foot">{footer}</footer> : null}
      </div>
    </dialog>
  )
  return typeof document === 'undefined' ? dialog : createPortal(dialog, document.body)
}
