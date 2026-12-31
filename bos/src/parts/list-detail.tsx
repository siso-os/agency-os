// uihub: siso:kit-pattern-item
// A list and what is picked in it, side by side.
// ListDetail   the list at the left, what is picked in it at the right; under 1000 px the picked one is a sheet over the
//              list, as tall as the screen. The screen keeps one state, "which one", and never asks how wide it is.
// PickList     the list itself: a row is who or what, how much and when. Up and down walk it, Enter or a tap opens,
//              Home and End jump. The open one stays marked.
import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { Sheet } from './sheet.tsx'
import { WIDE, useMedia } from './use-over.ts'
import './list-detail.css'

/** Whether list and detail stand side by side now: a screen picks its first row by itself only then. */
export const useSideBySide = () => useMedia(WIDE)

export function ListDetail({ list, open, onClose, title, description, aside, footer, label, nothing, className, children }: {
  list: ReactNode
  /** Something is picked. */
  open: boolean
  onClose: () => void
  /** The sheet's head on a phone; side by side the detail draws its own. */
  title: ReactNode
  description?: ReactNode
  aside?: ReactNode
  /** The buttons that decide: at the pane's foot on a desk, at the sheet's on a phone. */
  footer?: ReactNode
  /** What the right side is, for a screen reader. */
  label: string
  /** The right side while nothing is picked: an <EmptyLine>. Left out, the list takes the whole width until then. */
  nothing?: ReactNode
  className?: string
  children: ReactNode
}) {
  const wide = useSideBySide()
  if (!wide) {
    return <div className={['ds-ld', className].filter(Boolean).join(' ')}>
      <div className="ds-ld-list">{list}</div>
      <Sheet open={open} onClose={onClose} title={title} description={description} aside={aside} footer={footer} phone="full">{children}</Sheet>
    </div>
  }
  const pane = open || nothing != null
  return (
    <div className={['ds-ld', className].filter(Boolean).join(' ')} data-wide={pane || undefined}>
      <div className="ds-ld-list">{list}</div>
      {pane ? <section className="ds-ld-pane" aria-label={label}>
        <div className="ds-ld-body">{open ? children : nothing}</div>
        {open && footer ? <footer className="ds-ld-foot">{footer}</footer> : null}
      </section> : null}
    </div>
  )
}

export interface PickRow {
  id: string
  /** Who or what. */
  title: string
  /** Under it: which kind, from whom. */
  hint?: ReactNode
  /** At the right: how much. */
  end?: ReactNode
  /** Under that: since when. */
  when?: ReactNode
  /** Only for a row that needs someone: a badge. */
  flag?: ReactNode
  /** Quiet: read already, done. */
  quiet?: boolean
}

export function PickList({ rows, value, onPick, label, className }: {
  rows: readonly PickRow[]
  /** The open one. */
  value?: string | null
  onPick: (id: string) => void
  label: string
  className?: string
}) {
  const ref = useRef<HTMLUListElement>(null)
  const at = rows.findIndex((r) => r.id === value)
  const walk = (e: KeyboardEvent<HTMLUListElement>) => {
    const all = [...(ref.current?.querySelectorAll<HTMLButtonElement>('.ds-row') ?? [])]
    const now = all.indexOf(document.activeElement as HTMLButtonElement)
    const to = e.key === 'ArrowDown' ? now + 1 : e.key === 'ArrowUp' ? now - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : -1
    if (now < 0 || !all[to]) return
    e.preventDefault()
    all[to]?.focus()
  }
  return (
    <ul ref={ref} className={['ds-rows', className].filter(Boolean).join(' ')} aria-label={label} onKeyDown={walk}>
      {rows.map((r, i) => (
        <li key={r.id}>
          <button type="button" className="ds-row" data-id={r.id} data-quiet={r.quiet || undefined} aria-current={r.id === value || undefined}
            tabIndex={i === Math.max(0, at) ? 0 : -1} onClick={() => onPick(r.id)}>
            <span className="ds-row-main"><b title={r.title}>{r.title}</b>{r.hint ? <small>{r.hint}</small> : null}</span>
            {r.flag}
            {r.end !== undefined || r.when !== undefined ? <span className="ds-row-end"><span>{r.end}</span>{r.when !== undefined ? <small>{r.when}</small> : null}</span> : null}
          </button>
        </li>
      ))}
    </ul>
  )
}
