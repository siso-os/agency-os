// origin: siso build
// Renders one of the 10 waiting loaders after a 250 ms delay so quick work never flashes a spinner.
import { useId, useRef, type CSSProperties, type ReactElement } from 'react'
import { WAITING_SPECS, type WaitingName } from './moments-data.ts'
import { WAITING_DRAWINGS } from './moment-drawings.tsx'
import { useDelayedShow, useMomentActive } from './use-moment.ts'
import './moments.css'

export interface WaitingProps {
  name: WaitingName
  /** Width and height in px (drawn on an 80×80 box). */
  size?: number
  /** Accessible status text; defaults to the waiting state's short label. */
  label?: string
  /** Real completion share from 0 to 1 for `uploading`. */
  progress?: number
  /** Milliseconds to wait before showing (defaults to 250 ms so quick work never flashes). */
  delay?: number
  className?: string
  style?: CSSProperties
}

export function Waiting({
  name,
  size,
  label,
  progress,
  delay = 250,
  className,
  style,
}: WaitingProps): ReactElement {
  const ref = useRef<HTMLDivElement | null>(null)
  const rawId = useId()
  const uid = `mw${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const spec = WAITING_SPECS[name]
  const resolvedSize = size ?? spec.defaultSize
  const shown = useDelayedShow(true, delay)
  const active = useMomentActive(ref)
  const clamped = typeof progress === 'number' && Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : undefined
  const statusText = label ?? (clamped !== undefined && name === 'uploading' ? `${spec.label} ${Math.round(clamped * 100)}%` : spec.label)

  return (
    <div
      ref={ref}
      className={['mo-waiting-wrap', className].filter(Boolean).join(' ')}
      data-shown={shown ? '' : undefined}
      role="status"
      aria-live="polite"
      aria-label={statusText}
      style={{ '--mo-wait-size': `${resolvedSize}px`, ...style } as CSSProperties}
    >
      <svg
        width={resolvedSize}
        height={resolvedSize}
        viewBox="0 0 80 80"
        className={['mo-svg', 'mo-waiting', `mo-w-${name}`].join(' ')}
        data-waiting={name}
        data-paused={!active || !shown ? '' : undefined}
        aria-hidden="true"
      >
        {WAITING_DRAWINGS[name](uid, clamped)}
      </svg>
    </div>
  )
}
