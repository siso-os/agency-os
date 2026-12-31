// origin: siso build. A single stage for the first thing waiting. Its owner supplies the local sunlight and the thing.
import { useId, type ReactNode } from 'react'
import './deck.css'

export interface DeckProps {
  light: 'morning' | 'day' | 'evening' | 'night'
  children?: ReactNode
  /** A product, a person or the mark of the page. Leave out when the work is done. */
  subject?: ReactNode
}

const water = Array.from({ length: 38 }, (_, n) => `M${(n * 173) % 1000} ${307 + (n * 13) % 49}h${12 + n % 7 * 8}`).join('')
const boards = Array.from({ length: 13 }, (_, n) => `M${n * 84} 380l${(n - 6) * 41} 140`).join('')

export function Deck({ light, children, subject }: DeckProps) {
  const sky = useId(), trees = useId()
  return <div className="bos-deck" data-light={light}>
    <svg aria-hidden="true" className="bos-deck-view" viewBox="0 0 1000 500" preserveAspectRatio="none">
      <defs>
        <linearGradient id={sky} x2="0" y2="1"><stop stopColor="var(--deck-top)" /><stop offset="1" stopColor="var(--deck-low)" /></linearGradient>
        <path id={trees} d="M-6 0v-18Q-29-24-17-106Q-7-176 0-181Q8-176 17-106Q29-24 6-18V0Z" />
      </defs>
      <path fill={`url(#${sky})`} d="M0 0H1000V320H0Z" />
      {light === 'night' ? <path stroke="white" strokeWidth="3" strokeLinecap="round" d="M540 53h1m32 68h1m51-76h1m78 48h1m62-57h1m25 75h1m127-65h1m-19 95h1M118 28h1m196 41h1" /> : <path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" d="M670 106q8-3 14 4q5-9 14-10m17-24q6-1 11 4q4-7 11-7m-36 62q5-2 10 3q3-6 8-7" />}
      <path fill="var(--deck-far)" d="M0 198l66 26 22-4 64 39 87-27 52 18 34-3 111 44 59-17 31 5 96-40 12 2 26-16 58-10 44 19 87-58 28 12 50-41 40 23 33-13v177H0Z" />
      <path fill="var(--deck-near)" d="M0 224q65 8 102 35l36-2 48 16 40 3 91 28h279l64-28 48-4 54-17 30 3 52-28 40 3 61-40 55-13v145H0Z" />
      <path fill="var(--deck-lake)" d="M0 301H1000V365H0Z" />
      <path stroke="white" opacity=".42" strokeWidth="2" d={water} />
      <g fill="var(--deck-pine)">
        <path d="M0 286q55 31 131 33l101 27H0ZM1000 276l-90 40-82 19h172Z" />
        <use href={`#${trees}`} transform="translate(10 364) scale(1 1.14)" />
        <use href={`#${trees}`} transform="translate(44 363) scale(.65 .79)" />
        <use href={`#${trees}`} transform="translate(68 363) scale(.45 .51)" />
        <use href={`#${trees}`} transform="translate(947 363) scale(.73 .95)" />
        <use href={`#${trees}`} transform="translate(989 363) scale(1.3 1.34)" />
      </g>
      <path fill="var(--deck-wood)" d="M0 361H1000V500H0Z" />
      <path fill="#633a23" opacity=".16" d="M0 365H1000V380H0Z" />
      <path fill="none" stroke="#603721" opacity=".23" strokeWidth="1.4" d={`M0 381H1000M0 414H1000M0 467H1000${boards}`} />
    </svg>
    {subject ? <div className="bos-deck-subject" aria-hidden="true">{subject}</div> : null}
    {children}
  </div>
}
