// origin: siso build
// Renders one of the 22 business moments, plays once in 0.6-1.8 s, then settles into a balanced still frame.
import { useId, useRef, type CSSProperties, type ReactElement } from 'react'
import { MOMENT_SPECS, type MomentName, type MomentTone } from './moments-data.ts'
import { MOMENT_DRAWINGS } from './moment-drawings.tsx'
import { useMomentActive, useMomentRest, usePrefersReducedMotion } from './use-moment.ts'
import './moments.css'

export interface MomentProps {
  name: MomentName
  /** Width and height in px (drawn on a 120×120 box). */
  size?: number
  /** Accessible name when the moment communicates meaning on its own; omit when words stand beside it. */
  label?: string
  /** Called once when the movement finishes and rests (immediately if reduced motion or `still`). */
  onRest?: () => void
  /** Override the moment's semantic tone. */
  tone?: 'auto' | MomentTone
  /** Render the finished still frame directly with no entrance. */
  still?: boolean
  /** Change this value to replay the moment cleanly. */
  playKey?: string | number
  className?: string
  style?: CSSProperties
}

export function Moment({
  name,
  size = 96,
  label,
  onRest,
  tone = 'auto',
  still = false,
  playKey,
  className,
  style,
}: MomentProps): ReactElement {
  const ref = useRef<SVGSVGElement | null>(null)
  const rawId = useId()
  const uid = `mo${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const spec = MOMENT_SPECS[name]
  const active = useMomentActive(ref)
  const reduced = usePrefersReducedMotion()
  const settled = useMomentRest(spec.duration, active, reduced, still, playKey, onRest)
  const resolvedTone = tone === 'auto' ? spec.tone : tone

  return (
    <svg
      key={playKey}
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className={['mo-svg', 'mo-moment', `mo-m-${name}`, className].filter(Boolean).join(' ')}
      data-moment={name}
      data-tone={resolvedTone}
      data-still={still || settled ? '' : undefined}
      data-paused={!active && !still && !settled ? '' : undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ '--mo-dur': `${spec.duration}ms`, ...style } as CSSProperties}
    >
      {MOMENT_DRAWINGS[name](uid)}
    </svg>
  )
}
