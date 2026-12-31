// uihub: arc:drawer
// Rebuilt on the kit's tokens (--sys roles, tokens/default.css) from the source app's copy,
// (PROVENANCE.md names it).
// Arc's drawer (a side surface for detail in place), rebuilt without Radix or motion on the native <dialog>: the top
// layer is the portal, showModal traps focus, Escape and a click outside close it, focus returns to the trigger. It
// slides in from the right on a critically damped ease and leaves faster than it came; reduced motion only fades.
// It has one type scale of three sizes (drawer.css): 20 the title and a big figure, 15 a section heading or headline
// line, 13 labels, values and help. DrawerSection is a titled part of its body on that scale.
import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { hasOpenPopup } from '../top-layer.ts'
import { XIcon } from 'lucide-react'
import './drawer.css'

/** The last item a drawer showed, so its content stays on screen while the panel slides out. */
export function useDrawerItem<T>(item: T | null): T | null {
  const [last, setLast] = useState(item)
  if (item != null && item !== last) setLast(item)
  return item ?? last
}

const LEAVE_MS = 180

export function Drawer({ open, onClose, title, description, aside, closeLabel, children }: {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  /** Beside the title, such as a status badge. */
  aside?: ReactNode
  /** The close button's accessible name. */
  closeLabel: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [leaving, setLeaving] = useState(false)
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open) {
      setLeaving(false)
      if (!dialog.open) dialog.showModal()
      return
    }
    if (!dialog.open) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    setLeaving(true)
    const timer = window.setTimeout(() => { dialog.close(); setLeaving(false) }, reduced ? 0 : LEAVE_MS)
    return () => window.clearTimeout(timer)
  }, [open])

  const dialog = (
    <dialog
      ref={ref}
      className="dw"
      data-leaving={leaving || undefined}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={event => { event.preventDefault(); if (!hasOpenPopup(ref.current)) onClose() }}
      onClick={event => { if (event.target === event.currentTarget && !hasOpenPopup(ref.current)) onClose() }}
    >
      {/* The open drawer is its own band: its type sizes are read apart from the page under it. */}
      <div className="dw-panel" data-band="drawer">
        <header className="dw-head">
          <div className="dw-titles">
            <h2 id={titleId} className="dw-title">{title}</h2>
            {description ? <p id={descId} className="dw-desc">{description}</p> : null}
          </div>
          {aside}
          <button type="button" className="dw-close" aria-label={closeLabel} onClick={onClose}>
            <XIcon size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="dw-body">{children}</div>
      </div>
    </dialog>
  )
  // The dialog lives on <body>, beside the page rather than inside one of its bands: the top layer draws it over the
  // page either way, and this way the page's bands never count the drawer's type (nor the drawer the page's). Server
  // rendering (tests) has no body, so it renders in place.
  return typeof document === 'undefined' ? dialog : createPortal(dialog, document.body)
}

/** A titled part of a drawer's body: the heading at 15, an optional note under it and an action at its right, both on
 *  the drawer's scale. */
export function DrawerSection({ title, note, action, children }: {
  title: ReactNode
  /** One line under the heading: what the part does or the rule it follows. */
  note?: ReactNode
  /** At the right of the heading, such as a small button. */
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="dw-section">
      <div className="dw-section-head">
        <div className="dw-section-titles">
          <h3 className="dw-section-title">{title}</h3>
          {note ? <p className="dw-section-note">{note}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}
