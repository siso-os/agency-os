// origin: kit build.
// Paper      one document open in a drawer (an invoice, an order, a quote), read top to bottom: whose it is, the goods, what
//            it comes to, what to do next.
// PaperHead  whose it is, how it stands, then the small facts on one line and the note.
// Lines      its goods, one <Line> each: what, how many at what price, how much. `children`: a field under the line.
// Facts      a few names and values: phone, address, tax code. An empty one is left out. On a wide paper they stand two by
//            two, and one with a lot to say takes the whole line.
import { createContext, use, useId, type ComponentProps, type ReactNode } from 'react'
import './paper.css'

const cx = (...c: (string | undefined)[]) => c.filter(Boolean).join(' ')

const Named = createContext<string | undefined>(undefined)
/** Called by its head's name, so a screen reader says whose document it is on the way in. */
export function Paper({ className, ...rest }: ComponentProps<'div'>) {
  const id = useId()
  return <Named value={id}><div role="article" aria-labelledby={rest['aria-label'] ? undefined : id} className={cx('ds-paper', className)} {...rest} /></Named>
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
      <p id={use(Named)} className="ds-paper-name">{name}{state}</p>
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
      {rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => <div key={k} data-wide={(typeof v === 'string' && v.length > 40) || undefined}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  )
}
