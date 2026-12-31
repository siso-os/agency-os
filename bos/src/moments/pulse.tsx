// origin: siso build
// Calm status pulse for live, late and new states: breathes instead of blinking, and pauses off screen or in hidden tabs.
import { useRef, type CSSProperties, type ReactElement } from 'react'
import type { PulseTone } from './moments-data.ts'
import { useMomentActive } from './use-moment.ts'
import './moments.css'

export interface PulseProps {
  /** Whether the pulse is actively breathing. */
  on?: boolean
  /** Semantic tone: live (action), late (warn), or new (warm gold spark). */
  tone?: PulseTone
  /** Outer diameter in px. */
  size?: number
  /** Accessible name when the pulse stands alone; omit when text sits beside it. */
  label?: string
  className?: string
  style?: CSSProperties
}

export function Pulse({
  on = true,
  tone = 'live',
  size = 10,
  label,
  className,
  style,
}: PulseProps): ReactElement {
  const ref = useRef<HTMLSpanElement | null>(null)
  const active = useMomentActive(ref)
  const breathing = on && active

  return (
    <span
      ref={ref}
      className={['mo-pulse', className].filter(Boolean).join(' ')}
      data-tone={tone}
      data-on={on ? '' : undefined}
      data-paused={on && !breathing ? '' : undefined}
      role={label ? 'status' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ '--mo-pulse-size': `${size}px`, ...style } as CSSProperties}
    >
      <span className="mo-pulse-ring" aria-hidden="true" />
      <span className="mo-pulse-core" aria-hidden="true" />
    </span>
  )
}
