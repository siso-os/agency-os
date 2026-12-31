// uihub: siso:bos-person-card
// Somebody at a glance: a strip of their place at the hour it is there, their face, what they are on, their time, and how to reach them.
// Every line has its room from the start, so nothing in it moves once it stands there.
import type { ReactNode } from 'react'
import './person-card.css'

export interface PersonCardProps { label: string; href: string; face: ReactNode; place?: ReactNode; /** The time where they are. */ time?: string; name: string; role?: string; /** What they are on now, or until when they are away. */ now?: ReactNode; state?: 'here' | 'busy' | 'away' | 'off'; /** Where that time is, and how far from here. */ where?: string; ways?: ReactNode; onGo?: () => void }
export function PersonCard({ label, href, face, place, time, name, role, now, state, where, ways, onGo }: PersonCardProps) {
  return (
    <article className="bos bos-face-card" aria-label={label} data-bare={place ? undefined : ''}>
      <div className="bos-face-card-place">{place}</div>{time ? <time>{time}</time> : null}
      <a className="bos-face-card-who" href={href} onClick={onGo}><span className="bos-face-card-face">{face}{state ? <i data-now={state} /> : null}</span><b dir="auto">{name}</b><small dir="auto">{role || '\u00a0'}</small></a>
      <p className="bos-face-card-now">{now ?? '\u00a0'}</p>
      {where ? <p className="bos-face-card-where">{where}</p> : null}
      {ways ? <div className="bos-face-card-ways">{ways}</div> : null}
    </article>
  )
}
