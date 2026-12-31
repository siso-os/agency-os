// uihub: siso:state-notice
// The quiet one-line form.
// One fact worth a look, on one line: an icon, the words, a short figure at the end, and the whole row opens where it is
// dealt with. Nothing explains, nothing repeats: a row is drawn only while there is something to say.
//   WatchRow      the row. `render` is the link or button it is (<Link to="/m/recon" />); without one it only tells.
//               `end` is the short figure or word at the right ("4 ngày"); `tone` colours it alone, never the row.
//   WatchList  a titled group of them. It says `empty` when every row inside drew nothing (each row reads its own data
//               and may answer late or never, so the group cannot count them: the stylesheet does, ./watch-list.css).
import { cloneElement, useId, type HTMLAttributes, type ReactElement, type ReactNode } from 'react'
import { ChevronRight } from '../icons/index.ts'
import './watch-list.css'

type Data = { [key: `data-${string}`]: string | number | boolean | undefined }

export interface WatchRowProps extends Omit<HTMLAttributes<HTMLElement>, 'children'>, Data {
  icon?: ReactNode
  children: ReactNode
  /** A short figure or word at the end of the line. */
  end?: ReactNode
  tone?: 'quiet' | 'warn' | 'crit'
  /** What the row is when it can be opened: the element that navigates or acts. */
  render?: ReactElement
}

export function WatchRow({ icon, children, end, tone = 'quiet', render, className, ...rest }: WatchRowProps) {
  const body = <>
    {icon ? <span className="da-watch-row-icon dk-watch-row-icon" aria-hidden="true">{icon}</span> : null}
    <span className="da-watch-row-text dk-watch-row-text">{children}</span>
    {end != null ? <span className="da-watch-row-end dk-watch-row-end">{end}</span> : null}
    {render ? <ChevronRight className="da-watch-row-go dk-watch-row-go" aria-hidden="true" /> : null}
  </>
  const own = { title: typeof children === 'string' ? children : undefined, ...rest, className: ['da-watch-row dk-watch-row', className].filter(Boolean).join(' '), 'data-tone': tone }
  return render ? cloneElement(render as ReactElement<Record<string, unknown>>, own, body) : <p {...own}>{body}</p>
}

export function WatchList({ title, empty, action, children, className, ...rest }: Omit<HTMLAttributes<HTMLElement>, 'title'> & Data & {
  title: ReactNode; empty: ReactNode; action?: ReactNode; children: ReactNode
}) {
  const id = useId()
  return (
    <section {...rest} aria-labelledby={id} className={['da-watch dk-watch', className].filter(Boolean).join(' ')}>
      <header><h3 id={id}>{title}</h3>{action}</header>
      <div className="da-watch-rows dk-watch-rows">{children}</div>
      <p className="da-watch-empty dk-watch-empty">{empty}</p>
    </section>
  )
}
