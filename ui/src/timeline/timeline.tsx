// uihub: arc:timeline
// Rebuilt on the kit's tokens (--sys roles, tokens/default.css) from the source app's copy,
// (PROVENANCE.md names it).
// Arc's timeline (rows on a rail, grouped under a day heading), rebuilt without motion on the source app tokens. Two
// markers: numbered discs for an ordered plan, small dots for a feed. The marker carries the row's state colour.
import type { ReactNode } from 'react'
import type { Tone } from '../status-badge/status-badge.tsx'
import './timeline.css'

export interface TimelineItem {
  id: string
  /** A number for an ordered plan; leave it out for a dot. */
  marker?: ReactNode
  tone?: Tone
  title: ReactNode
  /** The second line. */
  detail?: ReactNode
  /** Right of the title, such as a status badge. */
  aside?: ReactNode
}

export function Timeline({ items, label, heading }: { items: TimelineItem[]; label: string; heading?: ReactNode }) {
  return (
    <div className="tl">
      {heading ? <p className="tl-day">{heading}</p> : null}
      <ol className="tl-list" aria-label={label}>
        {items.map((item, index) => (
          <li key={item.id} id={item.id} className="tl-row" data-tone={item.tone ?? 'quiet'} data-dot={item.marker == null || undefined}>
            <span className="tl-rail" aria-hidden="true">
              <span className="tl-marker">{item.marker}</span>
              {index < items.length - 1 ? <span className="tl-line" /> : null}
            </span>
            <div className="tl-body">
              <div className="tl-title">{item.title}</div>
              {item.detail ? <div className="tl-detail">{item.detail}</div> : null}
            </div>
            {item.aside ? <div className="tl-aside">{item.aside}</div> : null}
          </li>
        ))}
      </ol>
    </div>
  )
}
