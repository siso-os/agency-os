// origin: kit build.
// Paper      one document open in a drawer (an invoice, an order, a quote), read top to bottom: whose it is, the goods, what
//            it comes to, what to do next.
// PaperHead  whose it is, how it stands, then the small facts on one line and the note.
// Lines      its goods, one <Line> each: what, how many at what price, how much. `children`: a field under the line.
// Facts      a few names and values: phone, address, tax code. An empty one is left out.
import type { ComponentProps, ReactNode } from 'react'
import './paper.css'

const cx = (...c: (string | undefined)[]) => c.filter(Boolean).join(' ')

export function Paper({ className, ...rest }: ComponentProps<'div'>) {
  return <div className={cx('ds-paper', className)} {...rest} />
}

export function PaperHead({ name, state, facts, note }: {
  name: ReactNode
  /** Beside the name, only when it is worth a second look. */
  state?: ReactNode
  /** The small ones, in reading order: the day, where it was sold, by whom. Empty ones are left out. */
  facts?: readonly ReactNode[]
  note?: ReactNode
}) {
  const small = (facts ?? []).filter((f) => f !== null && f !== undefined && f !== false && f !== '')
  return (
    <div className="ds-paper-head">
      <p className="ds-paper-name">{name}{state}</p>
      {small.length ? <div className="ds-paper-facts">{small.map((f, i) => <span key={i}>{f}</span>)}</div> : null}
      {note ? <p className="ds-paper-note">{note}</p> : null}
    </div>
  )
}

export function Lines({ label, children }: { label?: string; children: ReactNode }) {
  return <ul className="ds-lines" aria-label={label}>{children}</ul>
}

export function Line({ name, hint, value, children, ...rest }: {
  name: ReactNode; hint?: ReactNode; value?: ReactNode; children?: ReactNode
} & Omit<ComponentProps<'li'>, 'children' | 'value'>) {
  return (
    <li {...rest}>
      <div className="ds-line"><span>{name}{hint ? <small>{hint}</small> : null}</span>{value}</div>
      {children}
    </li>
  )
}

export function Facts({ rows, ...rest }: { rows: readonly (readonly [string, ReactNode])[] } & Omit<ComponentProps<'dl'>, 'children'>) {
  return (
    <dl className="ds-facts" {...rest}>
      {rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  )
}
