// origin: siso build. A figure or a word that changes, for React: the one part for it. It stands still until it is another than it was: when it changes
// under somebody's eyes, or at once when `from` says what they saw here last time. On a page that is only opened again nothing moves.
import type { CSSProperties } from 'react'
import { useLive } from './use-live.ts'

export interface LiveProps {
  /** As it is read: "$1,250", "1.250.000 ₫", "−3%", "3 to do", "Paid". Whoever writes money or a date writes this too. */
  children: string
  /** What it was when this person last saw it. */
  from?: string
  /** Which way a figure goes. Left out, the figures themselves say it. */
  up?: boolean
  className?: string
  style?: CSSProperties
}
export function Live({ children: now, from, up, className, style }: LiveProps) {
  return <span ref={useLive<HTMLSpanElement>(now, from, up)} data-live="" className={className} style={style}>{now}</span>
}
