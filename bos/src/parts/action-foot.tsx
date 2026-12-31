// origin: kit build. The end of a form or an order: what it comes to, and the button that finishes it.
// On a phone it stays at the bottom of the screen, over the tab bar and inside a thumb's reach, and the page keeps its
// room free so nothing hides under it. While a phone's keyboard is up it steps back into the page, so it never covers
// the field being typed in. On a desk it is one row at the end of what it finishes.
import { useRef, useState, type ReactNode } from 'react'
import { useKeyboardUp, useSized } from '../hooks/page.ts'
import './action-foot.css'

export function ActionFoot({ label, value, note, stick, className, children }: {
  /** What the big figure is: "Khách trả". */
  label?: ReactNode
  value?: ReactNode
  /** One short line above the buttons: why the main one cannot be pressed yet. */
  note?: ReactNode
  /** On a desk: stay at the bottom of the window while the page is long. */
  stick?: boolean
  className?: string
  /** The buttons, the main one last. At most two on a phone; more go in a MoreMenu. */
  children: ReactNode
}) {
  const bar = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(0)
  const typing = useKeyboardUp()

  useSized(bar, (el) => setRoom(el.offsetHeight))

  return (
    <div className={['ds-foot', className].filter(Boolean).join(' ')} data-stick={stick || undefined} data-typing={typing || undefined} style={{ '--ds-foot-room': `${room}px` } as React.CSSProperties}>
      <div ref={bar} className="ds-foot-bar">
        {note ? <p className="ds-foot-note">{note}</p> : null}
        {value !== undefined ? <div className="ds-foot-sum">{label ? <span>{label}</span> : null}<b>{value}</b></div> : null}
        <div className="ds-foot-go">{children}</div>
      </div>
    </div>
  )
}
