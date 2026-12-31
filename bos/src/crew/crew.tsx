// origin: siso build
// Crew figurine components: <Crew /> renders one AI agent role in any of seven states (full body or round bust avatar),
// and <CrewLine /> arranges several side by side as "who is at work now".
import { useId, type CSSProperties, type ReactElement } from 'react'
import { CREW_SPECS, type CrewRole, type CrewState } from './roles.tsx'
import './crew.css'

export interface CrewProps {
  role: CrewRole
  state?: CrewState
  /** Width in px (full body uses 96:112 aspect; bust mode renders a square round avatar). */
  size?: number
  /** Accessible name when the figurine conveys meaning on its own; omit when adjacent text names it. */
  label?: string
  /** Round bust-only cut framed for avatars at 24 to 40 px. */
  bust?: boolean
  /** Animation phase offset in seconds so groups breathe organically out of sync. */
  delay?: number
  className?: string
  style?: CSSProperties
}

export interface CrewLineProps {
  roles: readonly CrewRole[]
  states?: readonly CrewState[] | Partial<Record<CrewRole, CrewState>>
  size?: number
  bust?: boolean
  label?: string
  className?: string
}

/** Seven calm state cues drawn around the crown or held at left so they never overlap a role's tool. */
function StateCues() {
  return (
    <>
      {/* Asking: raised approval card held on the left side with a peg hand */}
      <g className="cr-card">
        <rect x="8.5" y="42" width="21" height="27" rx="3.5" fill="var(--cr-paper)" stroke="var(--cr-gold-deep)" strokeWidth="1.5" />
        <path d="M8.5 45.5 A3.5 3.5 0 0 1 12 42 H26 A3.5 3.5 0 0 1 29.5 45.5 V49 H8.5 Z" fill="var(--cr-gold)" />
        <path d="M13 54.5 H25 M13 59.5 H21.5" stroke="var(--cr-paper-line)" strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="19" cy="64.5" r="2.2" fill="var(--cr-main)" />
        <circle cx="27.5" cy="66.5" r="3.2" fill="var(--cr-face)" stroke="var(--cr-face-shade)" strokeWidth="1" />
      </g>

      {/* Listening: soft ripple arcs clear beside the right ear */}
      <g className="cr-cue-listen">
        <path className="cr-arc-1" d="M74 28 A10 10 0 0 1 74 42" fill="none" stroke="var(--cr-main)" strokeWidth="2.8" strokeLinecap="round" />
        <path className="cr-arc-2" d="M80 24 A16 16 0 0 1 80 46" fill="none" stroke="var(--cr-gold)" strokeWidth="2.4" strokeLinecap="round" />
      </g>

      {/* Thinking: three quiet ascending dots */}
      <g className="cr-cue-think">
        <circle className="cr-tdot-1" cx="69" cy="22" r="2.6" fill="var(--cr-soft)" stroke="var(--cr-deep)" strokeWidth="0.6" />
        <circle className="cr-tdot-2" cx="75" cy="15" r="3.2" fill="var(--cr-main)" />
        <circle className="cr-tdot-3" cx="82" cy="9.5" r="3.8" fill="var(--cr-gold)" />
      </g>

      {/* Working: subtle active four-point spark floating clear above the raised tool */}
      <g className="cr-cue-work">
        <path d="M80 39 L81.1 42.4 L84.5 43.5 L81.1 44.6 L80 48 L78.9 44.6 L75.5 43.5 L78.9 42.4 Z" fill="var(--cr-gold)" />
        <circle cx="86" cy="38.5" r="1.7" fill="var(--cr-main)" />
      </g>

      {/* Done: calm green check badge */}
      <g className="cr-cue-done">
        <circle cx="79" cy="17" r="9" fill="var(--cr-ok)" stroke="var(--sys-surface)" strokeWidth="2" />
        <path className="cr-check-line" d="M75.1 17.2 L77.8 20 L83.1 14.2" fill="none" stroke="var(--cr-on-ok)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* Stuck: crisp alert badge asking for help */}
      <g className="cr-cue-stuck">
        <circle cx="79" cy="17" r="9" fill="var(--cr-crit)" stroke="var(--sys-surface)" strokeWidth="2" />
        <path d="M79 12.6 V17.8" stroke="var(--cr-on-crit)" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="79" cy="21.4" r="1.5" fill="var(--cr-on-crit)" />
      </g>
    </>
  )
}

export function Crew({
  role,
  state = 'resting',
  size = 96,
  label,
  bust = false,
  delay = 0,
  className,
  style,
}: CrewProps): ReactElement {
  const spec = CREW_SPECS[role]
  const rawId = useId()
  const id = rawId.replace(/:/g, '')
  const bodyGrad = `cr-b-${id}`
  const headGrad = `cr-h-${id}`
  const bodyClip = `cr-c-${id}`
  const smockPath = 'M23 96 C23 72 31 52 48 52 C65 52 73 72 73 96 C73 100 62 102 48 102 C34 102 23 100 23 96 Z'
  const height = bust ? size : Math.round((size * 112) / 96)
  const viewBox = bust ? '14 1 68 68' : '0 0 96 112'

  return (
    <span
      className={['cr', className].filter(Boolean).join(' ')}
      data-role={role}
      data-state={state}
      data-share={spec.share}
      data-motion={spec.motion}
      data-bust={bust || undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ inlineSize: size, blockSize: height, ['--cr-delay' as string]: `${delay}s`, ...style }}
    >
      <svg className="cr-svg" viewBox={viewBox} width={size} height={height} aria-hidden="true">
        <defs>
          <linearGradient id={bodyGrad} x1="0.1" y1="0" x2="0.95" y2="0.85">
            <stop offset="0%" stopColor="var(--cr-smock-a)" />
            <stop offset="52%" stopColor="var(--cr-smock-b)" />
            <stop offset="100%" stopColor="var(--cr-smock-c)" />
          </linearGradient>
          <radialGradient id={headGrad} cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor="var(--cr-face)" />
            <stop offset="72%" stopColor="var(--cr-face)" />
            <stop offset="100%" stopColor="var(--cr-face-shade)" />
          </radialGradient>
          <clipPath id={bodyClip}>
            <path d={smockPath} />
          </clipPath>
        </defs>

        {bust ? null : (
          <ellipse className="cr-shadow" cx="48" cy="102" rx="28" ry="4.5" fill="var(--cr-shadow)" />
        )}

        <g className="cr-figure">
          {/* Shared bell-shaped Atelier smock */}
          <path
            d={smockPath}
            fill={`url(#${bodyGrad})`}
            stroke="var(--cr-smock-rim)"
            strokeWidth="0.9"
          />
          <path
            d="M26 94 C26 75 32.5 56 46 53.5 C39 63 34 78 34 99 C29.5 98 26 96.5 26 94 Z"
            fill="var(--sys-sheen)"
            opacity="0.16"
          />

          {/* Role garment front clipped cleanly to the bell silhouette, with overlapping collar */}
          <g clipPath={`url(#${bodyClip})`}>{spec.garment}</g>
          {spec.collar}

          {/* Full-body tool & approval card (omitted in compact bust crop) */}
          {bust ? null : (
            <>
              <g className="cr-tool">{spec.tool}</g>
              <StateCues />
            </>
          )}

          {/* Shared calm ceramic head, two quiet pill eyes, and role hat */}
          <g className="cr-head">
            <circle cx="48" cy="36" r="16.5" fill={`url(#${headGrad})`} />
            <g className="cr-eyes">
              <rect x="41.4" y="37.5" width="2.5" height="3.8" rx="1.25" fill="var(--cr-eye)" />
              <rect x="52.1" y="37.5" width="2.5" height="3.8" rx="1.25" fill="var(--cr-eye)" />
            </g>
            {spec.hat}
          </g>
        </g>
      </svg>

      {bust ? <span className="cr-bust-dot" aria-hidden="true" /> : null}
    </span>
  )
}

export function CrewLine({
  roles,
  states,
  size = 44,
  bust = false,
  label,
  className,
}: CrewLineProps): ReactElement {
  const stateOf = (role: CrewRole, i: number): CrewState => {
    if (!states) return 'resting'
    if (Array.isArray(states)) return states[i] ?? 'resting'
    return (states as Partial<Record<CrewRole, CrewState>>)[role] ?? 'resting'
  }

  return (
    <span
      className={['cr-line', className].filter(Boolean).join(' ')}
      data-bust={bust || undefined}
      role={label ? 'group' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {roles.map((role, i) => (
        <Crew
          key={`${role}-${i}`}
          role={role}
          state={stateOf(role, i)}
          size={size}
          bust={bust}
          delay={Number((-(i * 0.85)).toFixed(2))}
        />
      ))}
    </span>
  )
}
