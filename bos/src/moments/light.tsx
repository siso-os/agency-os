// origin: siso build
// Goal light animations: RingLap (machined progress dial with lap comet & crown burst) and EdgeLight (dual-corner frame sweep).
import { useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import { lately, warmth } from './warm.ts'
import { useFrameSize } from './use-moment.ts'
import './light.css'

const DIAL_CENTER = 60
const DIAL_RADIUS = 46
const INNER_RADIUS = 42.5
const BEZEL_RADIUS = 51.5
const SCALE_UNITS = 1000

/** Clockwise full circle starting at 12 o'clock so progress needs no transform rotation. */
const ringLoopPath = (radius: number): string =>
  `M ${DIAL_CENTER} ${DIAL_CENTER - radius} A ${radius} ${radius} 0 1 1 ${(DIAL_CENTER - 0.01).toFixed(2)} ${DIAL_CENTER - radius}`

const MAIN_LOOP = ringLoopPath(DIAL_RADIUS)
const INNER_LOOP = ringLoopPath(INNER_RADIUS)
const BEZEL_LOOP = ringLoopPath(BEZEL_RADIUS)

/** Eight radial needles at the non-cardinal clock positions; the four cardinal slots hold crisp star glints. */
const CROWN_NEEDLES = Array.from({ length: 12 }, (_, idx) => {
  if (idx % 3 === 0) return ''
  const angle = (idx * Math.PI) / 6 - Math.PI / 2
  const inner = 54
  const outer = idx % 2 === 0 ? 59 : 57.2
  const x1 = (DIAL_CENTER + inner * Math.cos(angle)).toFixed(1)
  const y1 = (DIAL_CENTER + inner * Math.sin(angle)).toFixed(1)
  const x2 = (DIAL_CENTER + outer * Math.cos(angle)).toFixed(1)
  const y2 = (DIAL_CENTER + outer * Math.sin(angle)).toFixed(1)
  return `M ${x1} ${y1} L ${x2} ${y2}`
})
  .filter(Boolean)
  .join(' ')

/** Four cardinal four-point glints at N/E/S/W matching the bos/src/moments spark hand. */
const CARDINAL_GLINTS = [0, 1, 2, 3].map((q) => {
  const angle = (q * Math.PI) / 2 - Math.PI / 2
  const cx = DIAL_CENTER + 57.2 * Math.cos(angle)
  const cy = DIAL_CENTER + 57.2 * Math.sin(angle)
  const arm = 3.2
  const waist = 1.15
  return [
    `M ${cx.toFixed(1)} ${(cy - arm).toFixed(1)}`,
    `Q ${(cx + waist).toFixed(1)} ${(cy - waist).toFixed(1)} ${(cx + arm).toFixed(1)} ${cy.toFixed(1)}`,
    `Q ${(cx + waist).toFixed(1)} ${(cy + waist).toFixed(1)} ${cx.toFixed(1)} ${(cy + arm).toFixed(1)}`,
    `Q ${(cx - waist).toFixed(1)} ${(cy + waist).toFixed(1)} ${(cx - arm).toFixed(1)} ${cy.toFixed(1)}`,
    `Q ${(cx - waist).toFixed(1)} ${(cy - waist).toFixed(1)} ${cx.toFixed(1)} ${(cy - arm).toFixed(1)} Z`,
  ].join(' ')
})

/** Diamond spark positioned at the leading edge of the active arc. */
function tipDiamond(ratio: number): string {
  const theta = ratio * Math.PI * 2 - Math.PI / 2
  const px = DIAL_CENTER + DIAL_RADIUS * Math.cos(theta)
  const py = DIAL_CENTER + DIAL_RADIUS * Math.sin(theta)
  const span = 4.2
  return `M ${px.toFixed(1)} ${(py - span).toFixed(1)} L ${(px + span).toFixed(1)} ${py.toFixed(1)} L ${px.toFixed(1)} ${(py + span).toFixed(1)} L ${(px - span).toFixed(1)} ${py.toFixed(1)} Z`
}

const clampUnit = (n: number): number => (n <= 0 ? 0 : n >= 1 ? 1 : n)

interface LapTracker {
  seenCount: number
  completedLaps: number
  bursts: readonly number[]
}

export interface RingLapProps {
  /** Fraction completed from 0 to 1. */
  share: number
  /** Outer display diameter in pixels. */
  size?: number
  /** Monotonic event counter; each increase triggers one lap and warms the glow during bursts. */
  count?: number
  /** Celebrate a completed goal with crown needles and cardinal glints. */
  won?: boolean
  /** Keep quiet opposing orbital dashes moving while work is active. */
  running?: boolean
  /** Explicit replay seed for previews or deterministic resets. */
  playKey?: string | number
  /** Accessible name when the ring communicates progress on its own. */
  label?: string
  children?: ReactNode
  style?: CSSProperties
  className?: string
}

export function RingLap(props: RingLapProps): ReactElement {
  const { share, size = 84, count = 0, won = false, running = false, playKey, label, children, style, className } = props
  const [tracker, setTracker] = useState<LapTracker>(() => ({
    seenCount: count,
    completedLaps: won ? 1 : 0,
    bursts: [],
  }))

  if (count !== tracker.seenCount) {
    setTracker(
      count > tracker.seenCount
        ? {
            seenCount: count,
            completedLaps: tracker.completedLaps + 1,
            bursts: lately(tracker.bursts, Date.now()),
          }
        : { ...tracker, seenCount: count },
    )
  }

  const ratio = clampUnit(share)
  const glowLevel = warmth(tracker.bursts.length)
  const animationSeed = playKey ?? tracker.completedLaps
  const hasLap = tracker.completedLaps > 0 || playKey !== undefined
  const dashOffset = SCALE_UNITS * (1 - ratio)

  const a11yProps = label
    ? {
        role: 'progressbar' as const,
        'aria-label': label,
        'aria-valuenow': Math.round(ratio * 100),
        'aria-valuemin': 0,
        'aria-valuemax': 100,
      }
    : { 'aria-hidden': true as const }

  return (
    <span
      className={className ? `mo-ring ${className}` : 'mo-ring'}
      data-won={won ? '' : undefined}
      data-warm={glowLevel > 0 ? glowLevel : undefined}
      style={{ '--mo-ring-d': `${size}px`, ...style } as CSSProperties}
      {...a11yProps}
    >
      {glowLevel > 0 ? (
        <span
          key={`aura-${tracker.completedLaps}`}
          className="mo-ring-warm"
          data-warm={glowLevel}
          aria-hidden="true"
        />
      ) : null}
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="mo-ring-bezel" cx={DIAL_CENTER} cy={DIAL_CENTER} r={BEZEL_RADIUS} />
        <circle className="mo-ring-track" cx={DIAL_CENTER} cy={DIAL_CENTER} r={DIAL_RADIUS} />
        {ratio > 0 ? (
          <>
            <path
              className="mo-ring-lit"
              d={MAIN_LOOP}
              pathLength={SCALE_UNITS}
              strokeDasharray={`${SCALE_UNITS} ${SCALE_UNITS}`}
              strokeDashoffset={dashOffset}
            />
            <path
              className="mo-ring-core"
              d={INNER_LOOP}
              pathLength={SCALE_UNITS}
              strokeDasharray={`${SCALE_UNITS} ${SCALE_UNITS}`}
              strokeDashoffset={dashOffset}
            />
          </>
        ) : null}
        {running ? (
          <path
            className="mo-ring-run"
            d={BEZEL_LOOP}
            pathLength={SCALE_UNITS}
            strokeDasharray="110 390"
          />
        ) : null}
        {won ? (
          <g key={`crown-${animationSeed}`} className="mo-ring-rays">
            <path d={CROWN_NEEDLES} />
            {CARDINAL_GLINTS.map((d, idx) => (
              <path key={idx} className="mo-ring-glint" d={d} />
            ))}
          </g>
        ) : null}
        {hasLap ? (
          <path
            key={`sweep-${animationSeed}`}
            className="mo-ring-lap"
            d={MAIN_LOOP}
            pathLength={SCALE_UNITS}
            strokeDasharray="120 880"
          />
        ) : null}
        {hasLap && !won ? (
          <path
            key={`tip-${animationSeed}`}
            className="mo-ring-dot"
            d={tipDiamond(ratio)}
          />
        ) : null}
      </svg>
      {children ? <span className="mo-ring-body">{children}</span> : null}
    </span>
  )
}

export interface EdgeLightProps {
  /** Position inside a sheet container instead of the full viewport. */
  contained?: boolean
  /** Corner radius in pixels matching the enclosing sheet. */
  radius?: number
  /** Change this value to replay the perimeter sweep. */
  playKey?: string | number
  /** Accent palette tone. */
  tone?: 'action' | 'gold'
  className?: string
  style?: CSSProperties
}

/** Two opposing half-perimeters starting from top-left and bottom-right corners so light wraps smoothly around any frame. */
function perimeterHalves(width: number, height: number, corner: number): [string, string] {
  const pad = 2
  const x0 = pad
  const y0 = pad
  const x1 = width - pad
  const y1 = height - pad
  const r = Math.max(2, Math.min(corner, Math.floor(Math.min(width, height) / 6)))

  const topRightArc = [
    `M ${x0 + r} ${y0}`,
    `H ${x1 - r}`,
    `A ${r} ${r} 0 0 1 ${x1} ${y0 + r}`,
    `V ${y1 - r}`,
    `A ${r} ${r} 0 0 1 ${x1 - r} ${y1}`,
  ].join(' ')

  const bottomLeftArc = [
    `M ${x1 - r} ${y1}`,
    `H ${x0 + r}`,
    `A ${r} ${r} 0 0 1 ${x0} ${y1 - r}`,
    `V ${y0 + r}`,
    `A ${r} ${r} 0 0 1 ${x0 + r} ${y0}`,
  ].join(' ')

  return [topRightArc, bottomLeftArc]
}

export function EdgeLight(props: EdgeLightProps): ReactElement {
  const { contained = false, radius = 18, playKey, tone = 'gold', className, style } = props
  // Drawn at the size it stands in: the light then takes the same second and a half round a card and round a whole screen.
  const frame = useRef<SVGSVGElement>(null)
  const { width: boxWidth, height: boxHeight } = useFrameSize(frame, playKey)
  const [upperHalf, lowerHalf] = perimeterHalves(boxWidth, boxHeight, radius)

  return (
    <svg
      key={playKey}
      ref={frame}
      viewBox={`0 0 ${boxWidth} ${boxHeight}`}
      preserveAspectRatio="none"
      className={className ? `mo-edge ${className}` : 'mo-edge'}
      data-contained={contained ? '' : undefined}
      data-tone={tone}
      aria-hidden="true"
      style={style}
    >
      <path className="mo-edge-glow" d={upperHalf} pathLength={SCALE_UNITS} />
      <path className="mo-edge-core" d={upperHalf} pathLength={SCALE_UNITS} />
      <path className="mo-edge-glow" d={lowerHalf} pathLength={SCALE_UNITS} />
      <path className="mo-edge-core" d={lowerHalf} pathLength={SCALE_UNITS} />
    </svg>
  )
}
