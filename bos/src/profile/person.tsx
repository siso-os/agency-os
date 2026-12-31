// uihub: siso:bos-person
// The bones of a person's page: their place at the hour it is there, a large face, who they are, what they are on now and the ways to
// reach them; under it parts side by side. Staff, customers and agents stand on the same bones, one's own page has more parts on it.
import type { CSSProperties, ReactNode } from 'react'
import './person.css'

export interface PersonShellProps {
  label: string
  /** What stands behind the face: a painting, a drawn ground, a photo. */
  place?: ReactNode
  /** The time where they are, large on the picture, and a line under it: "Dubai, 4 h ahead". */
  clock?: { time: string; line?: ReactNode }
  /** Small controls on the picture, on one's own page. */
  tools?: ReactNode
  face: ReactNode
  /** The name, as words or as a field. */
  name: ReactNode
  role?: ReactNode
  /** Beside the name: a level, a word like "agent". */
  mark?: ReactNode
  about?: ReactNode
  /** How to reach them, the first one the strongest. */
  ways?: ReactNode
  facts?: PersonFact[]
  /** Beside the parts, where there is room. */
  side?: ReactNode
  /** Under both, over the whole width. */
  below?: ReactNode
  children?: ReactNode
  left?: boolean
  className?: string
}
export interface PersonFact { id: string; label: string; value: ReactNode }

export function PersonShell({ label, place, clock, tools, face, name, role, mark, about, ways, facts = [], side, below, children, left, className }: PersonShellProps) {
  return (
    <article className={['bos bos-person', className].filter(Boolean).join(' ')} aria-label={label} data-left={left || undefined} data-bare={!place || undefined}>
      {place ? <div className="bos-person-place">{place}{clock ? <p className="bos-person-clock"><b>{clock.time}</b>{clock.line ? <span>{clock.line}</span> : null}</p> : null}{tools ? <div className="bos-person-tools">{tools}</div> : null}</div> : null}
      <div className="bos-person-in">
        <header className="bos-person-head">
          <span className="bos-person-face">{face}</span>
          <div className="bos-person-who">
            <div className="bos-person-name"><h1 dir="auto">{name}</h1>{mark}</div>
            {role ? <div className="bos-person-role" dir="auto">{role}</div> : null}
          </div>
          {ways ? <div className="bos-person-ways">{ways}</div> : null}
        </header>
        {about ? <div className="bos-person-about" dir="auto">{about}</div> : null}
        {facts.length ? <dl className="bos-person-facts" style={{ '--n': facts.length } as CSSProperties}>{facts.map((one) => <div key={one.id} data-fact={one.id}><dt>{one.label}</dt><dd>{one.value}</dd></div>)}</dl> : null}
        <div className="bos-person-body" data-side={side ? '' : undefined}>
          <div className="bos-person-main">{children}</div>
          {side ? <aside className="bos-person-side">{side}</aside> : null}
        </div>
        {below ? <div className="bos-person-below">{below}</div> : null}
      </div>
    </article>
  )
}

export function PersonPart({ title, end, children, className, id }: { title: string; end?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return <section className={['bos-person-part', className].filter(Boolean).join(' ')} data-part={id}><header><h2>{title}</h2>{end ? <span>{end}</span> : null}</header>{children}</section>
}
