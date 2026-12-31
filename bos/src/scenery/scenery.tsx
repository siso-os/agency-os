// origin: siso build
// Renders a 480x300 scenery illustration with themed gradients, soft ground that fades to air, and optional still/label props.
import { useId, type ReactElement, type SVGProps } from 'react'
import { SCENERY_DRAWINGS } from './drawings.tsx'
import type { SceneryName } from './scenery.ts'
import './scenery.css'

export interface SceneryProps extends Omit<SVGProps<SVGSVGElement>, 'name' | 'width' | 'height' | 'children'> {
  name: SceneryName
  /** Display width in px; height follows the 480:300 ratio. */
  width?: number
  /** Show the resting finished state with no movement. */
  still?: boolean
  /** Accessible description. When omitted, the illustration is aria-hidden. */
  label?: string
}

export function Scenery({ name, width = 480, still, label, className, ...rest }: SceneryProps): ReactElement {
  const raw = useId()
  const p = raw.replace(/[^a-zA-Z0-9_-]/g, '')
  const draw = SCENERY_DRAWINGS[name]

  return (
    <svg
      width={width}
      height={Math.round((width * 300) / 480)}
      viewBox="0 0 480 300"
      className={['sc-root', className].filter(Boolean).join(' ')}
      data-scenery={name}
      data-still={still ? '' : undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      {...rest}
    >
      <defs>
        <radialGradient id={`${p}-ground`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" className="sc-stop-ground-0" />
          <stop offset="62%" className="sc-stop-ground-1" />
          <stop offset="100%" className="sc-stop-ground-2" />
        </radialGradient>
        <radialGradient id={`${p}-sky`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" className="sc-stop-sky-0" />
          <stop offset="58%" className="sc-stop-sky-mid" />
          <stop offset="100%" className="sc-stop-sky-1" />
        </radialGradient>
        <linearGradient id={`${p}-main`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" className="sc-stop-main-0" />
          <stop offset="100%" className="sc-stop-main-1" />
        </linearGradient>
        <linearGradient id={`${p}-soft`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" className="sc-stop-soft-0" />
          <stop offset="100%" className="sc-stop-soft-1" />
        </linearGradient>
        <linearGradient id={`${p}-deep`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" className="sc-stop-deep-0" />
          <stop offset="100%" className="sc-stop-deep-1" />
        </linearGradient>
        <radialGradient id={`${p}-gold-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" className="sc-stop-gold-0" />
          <stop offset="52%" className="sc-stop-gold-1" />
          <stop offset="100%" className="sc-stop-gold-2" />
        </radialGradient>
        <linearGradient id={`${p}-gold-beam`} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" className="sc-stop-gold-0" />
          <stop offset="68%" className="sc-stop-gold-1" />
          <stop offset="100%" className="sc-stop-gold-2" />
        </linearGradient>
        <linearGradient id={`${p}-gold-solid`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" className="sc-stop-gold-solid-0" />
          <stop offset="100%" className="sc-stop-gold-solid-1" />
        </linearGradient>
        <linearGradient id={`${p}-night`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" className="sc-stop-night-0" />
          <stop offset="100%" className="sc-stop-night-1" />
        </linearGradient>
        <linearGradient id={`${p}-shaft`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" className="sc-stop-shaft-0" />
          <stop offset="100%" className="sc-stop-shaft-1" />
        </linearGradient>
      </defs>
      {draw(p)}
    </svg>
  )
}
