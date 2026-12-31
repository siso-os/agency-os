// origin: siso build
// Progression art: Level (1-50 shields), Streak (5-size living flame), Rank (1, 2, 3 and rest), QuestBar (prize stops).
import { useId, type HTMLAttributes } from 'react'
import { renderReliefParts } from './award.tsx'
import { PRIZES } from './prizes.ts'
import { LAUREL_LEFT, LEVEL_SHIELDS, MEDAL_SHAPES, WING_LEFT, aboutCenter, starPath } from './shapes.ts'
import type { AwardTier, PrizeKind, QuestBarProps, QuestStop } from './types.ts'
import './awards.css'

/* -------------------------------------------------------------------------- */
/* <Level n /> — Shields 1 to 50 that grow richer every ten                    */
/* -------------------------------------------------------------------------- */

export interface LevelProps extends Omit<HTMLAttributes<SVGSVGElement>, 'children'> {
  n: number
  /** Optional 0..1 progress ring arc to the next level. */
  progress?: number
  size?: number
  label?: string
}

const LEVEL_TIERS = ['stone', 'bronze', 'silver', 'gold', 'sovereign'] as const

export function Level({ n, progress, size = 72, label, className, ...rest }: LevelProps) {
  const uid = useId().replace(/[^\w-]/g, '')
  const clamped = Math.max(1, Math.min(50, Math.round(n)))
  const band = Math.min(4, Math.floor((clamped - 1) / 10))
  const tierKey = LEVEL_TIERS[band]!
  const shield = LEVEL_SHIELDS[band]!
  const small = size <= 32
  const pct = progress === undefined ? undefined : Math.min(1, Math.max(0, progress))

  const rimId = `${uid}-lr`
  const fldId = `${uid}-lf`
  const clipId = `${uid}-lc`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      className={['aw-level', className].filter(Boolean).join(' ')}
      data-band={tierKey}
      data-level={clamped}
      data-small={small || undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      {...rest}
    >
      <defs>
        <linearGradient id={rimId} x1="16%" y1="6%" x2="84%" y2="94%">
          <stop offset="0%" className="aw-stop-rim-hi" />
          <stop offset="42%" className="aw-stop-rim-mid" />
          <stop offset="100%" className="aw-stop-rim-deep" />
        </linearGradient>
        <radialGradient id={fldId} cx="34%" cy="24%" r="78%">
          <stop offset="0%" className="aw-stop-field-hi" />
          <stop offset="60%" className="aw-stop-field-mid" />
          <stop offset="100%" className="aw-stop-field-deep" />
        </radialGradient>
        <clipPath id={clipId}>
          <path d={shield} transform={aboutCenter(0.84)} />
        </clipPath>
      </defs>

      {/* Band 4 sovereign radiant crown rays behind shield */}
      {band === 4 && !small ? (
        <g className="aw-level-aura">
          <path d="M48 1V12M24 9L29 19M72 9L67 19M9 30L19 34M87 30L77 34" />
        </g>
      ) : null}

      {/* Band 4 sweeping wings */}
      {band === 4 && !small ? (
        <g className="aw-level-wings">
          <path d={WING_LEFT} transform="translate(0 2)" className="aw-wing-shade" />
          <path d={WING_LEFT} className="aw-wing-body" />
          <path d={WING_LEFT} transform="matrix(-1 0 0 1 96 2)" className="aw-wing-shade" />
          <path d={WING_LEFT} transform="matrix(-1 0 0 1 96 0)" className="aw-wing-body" />
        </g>
      ) : null}

      {/* Band 2 & 3 laurel sprigs flanking the shield */}
      {band >= 2 && !small ? (
        <g className="aw-level-laurel">
          <path d={LAUREL_LEFT} transform={band === 3 ? 'translate(-2 2)' : 'translate(1 4) scale(.96)'} />
          <path d={LAUREL_LEFT} transform={band === 3 ? 'matrix(-1 0 0 1 98 2)' : 'matrix(-1 0 0 1 95 4) scale(.96)'} />
        </g>
      ) : null}

      {/* Shield thickness & main rim */}
      <g transform={band >= 3 && !small ? `translate(0 3) ${aboutCenter(0.82)}` : aboutCenter(0.92)}>
        <path d={shield} className="aw-rim-edge" transform="translate(0 2.6)" />
        <path d={shield} fill={`url(#${rimId})`} />
        <path d={shield} className="aw-rim-spec" transform={aboutCenter(0.95)} />
        <path d={shield} fill={`url(#${fldId})`} transform={aboutCenter(0.84)} />

        {/* Subtle heraldic vertical facet (light left, shadow right) */}
        <g clipPath={`url(#${clipId})`}>
          <path d="M48 0H96V96H48Z" className="aw-level-half" />
          <path d="M-4 -4H68L22 96H-4Z" className="aw-level-glint" />
          {/* Band chevrons beneath the numeral */}
          {band === 0 ? <path d="M26 60L48 70L70 60" className="aw-level-chev" data-detail="" /> : null}
          {band >= 1 ? <path d="M24 58L48 69L72 58M28 65L48 74L68 65" className="aw-level-chev" data-detail="" /> : null}
        </g>

        {/* Inner gold/bevel hairline for richer bands */}
        {band >= 2 && !small ? <path d={shield} className="aw-level-filigree" transform={aboutCenter(0.75)} /> : null}

        {/* Band 1+ shoulder rivets */}
        {band >= 1 && !small ? (
          <g className="aw-level-rivets">
            <circle cx="25" cy="27" r="2" />
            <circle cx="71" cy="27" r="2" />
          </g>
        ) : null}

        {/* Band 3 & 4 top crest gem */}
        {band >= 3 && !small ? <path d={starPath(48, 22, band === 4 ? 6.4 : 5.4)} className="aw-level-gem" /> : null}

        {/* Bottom progress arc inside shield base if provided */}
        {pct !== undefined && pct > 0 && !small ? (
          <path
            d="M28 74Q48 84 68 74"
            className="aw-level-prog"
            pathLength={1}
            strokeDasharray={`${pct} 1`}
          />
        ) : null}

        {/* Engraved numeral */}
        <text
          x="48"
          y={band >= 3 && !small ? 50 : 45}
          textAnchor="middle"
          dominantBaseline="central"
          className="aw-level-num"
          data-shadow=""
          aria-hidden="true"
        >
          {clamped}
        </text>
        <text
          x="48"
          y={band >= 3 && !small ? 48.5 : 43.5}
          textAnchor="middle"
          dominantBaseline="central"
          className="aw-level-num"
        >
          {clamped}
        </text>
      </g>
    </svg>
  )
}

/* -------------------------------------------------------------------------- */
/* <Streak days /> — A living flame in five distinct sizes of fire             */
/* -------------------------------------------------------------------------- */

export interface StreakProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  days: number
  /** Pixel height of the flame drawing (default 64). */
  size?: number
  /** Show the day count badge underneath/beside the flame. */
  showCount?: boolean
  /** Use the business's action hue instead of warm fire tones. */
  tone?: 'fire' | 'house'
  label?: string
}

const flameStage = (days: number): 0 | 1 | 2 | 3 | 4 | 5 => {
  if (days <= 0) return 0
  if (days <= 2) return 1
  if (days <= 6) return 2
  if (days <= 13) return 3
  if (days <= 29) return 4
  return 5
}

export function Streak({ days, size = 64, showCount = true, tone = 'fire', label, className, ...rest }: StreakProps) {
  const uid = useId().replace(/[^\w-]/g, '')
  const stage = flameStage(days)
  const outerId = `${uid}-fo`
  const innerId = `${uid}-fi`
  const safeDays = Math.max(0, Math.round(days))

  return (
    <div
      className={['aw-streak', className].filter(Boolean).join(' ')}
      data-stage={stage}
      data-tone={tone}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      {...rest}
    >
      <svg width={size} height={size} viewBox="0 0 64 64" className="aw-flame-svg">
        <defs>
          <linearGradient id={outerId} x1="50%" y1="100%" x2="50%" y2="0%">
            <stop offset="0%" className="aw-stop-flame-base" />
            <stop offset="55%" className="aw-stop-flame-mid" />
            <stop offset="100%" className="aw-stop-flame-tip" />
          </linearGradient>
          <linearGradient id={innerId} x1="50%" y1="100%" x2="50%" y2="0%">
            <stop offset="0%" className="aw-stop-core-base" />
            <stop offset="100%" className="aw-stop-core-tip" />
          </linearGradient>
        </defs>

        {/* Warm hearth ground shadow / glow disc */}
        <ellipse cx="32" cy="54" rx={stage === 0 ? 10 : 10 + stage * 2.4} ry={stage === 0 ? 3.5 : 4.2} className="aw-flame-base" />

        {stage === 0 ? (
          /* Dormant unlit ember */
          <g className="aw-flame-dormant">
            <path d="M32 34C36 40 39 44 39 48A7 7 0 0 1 25 48C25 44 28 40 32 34Z" />
            <circle cx="32" cy="48" r="2.6" />
          </g>
        ) : null}

        {stage === 1 ? (
          /* Size 1: Kindled spark */
          <g className="aw-flame-body">
            <path d="M32 31C35.5 36.5 40 40 40 46A8 8 0 0 1 24 46C24 40 28.5 36.5 32 31Z" fill={`url(#${outerId})`} />
            <path d="M32 39C34 42 35.5 44 35.5 47A3.5 3.5 0 0 1 28.5 47C28.5 44 30 42 32 39Z" fill={`url(#${innerId})`} />
          </g>
        ) : null}

        {stage === 2 ? (
          /* Size 2: Steady small flame */
          <g className="aw-flame-body">
            <path d="M33 23C36 29 43 34 43 43A11 11 0 0 1 21 43C21 36 25 32 27 28C27.5 31 29 33 30 33C29.5 29 31 26 33 23Z" fill={`url(#${outerId})`} />
            <path d="M32 35C35 39 37 41.5 37 45.5A5 5 0 0 1 27 45.5C27 41.5 29 39 32 35Z" fill={`url(#${innerId})`} />
          </g>
        ) : null}

        {stage === 3 ? (
          /* Size 3: Bright camp flame with side curl */
          <g className="aw-flame-body">
            <path d="M31 16C34.5 24 46 30 46 41.5A14 14 0 0 1 18 41.5C18 33 23 29 24.5 23.5C25 27 26.5 29.5 28 30.5C27 25.5 28 20.5 31 16Z" fill={`url(#${outerId})`} />
            <path d="M32 29C36 34.5 39 38.5 39 43.5A7 7 0 0 1 25 43.5C25 38.5 28 34.5 32 29Z" fill={`url(#${innerId})`} />
            <ellipse cx="32" cy="45.5" rx="3.4" ry="4.5" className="aw-flame-heart" />
          </g>
        ) : null}

        {stage === 4 ? (
          /* Size 4: Roaring twin-tongue blaze + embers */
          <g className="aw-flame-body">
            <path d="M21 26C19 31 15 35 15 41A17 17 0 0 0 49 41C49 32 43 27 41 21C39.5 25 37.5 28 35.5 29C36.5 21 34 15 30 9.5C29.5 16 25 20.5 24 28C22.5 28 21.5 27 21 26Z" fill={`url(#${outerId})`} />
            <path d="M32 24C37 31 41 36 41 42.5A9 9 0 0 1 23 42.5C23 36 27 31 32 24Z" fill={`url(#${innerId})`} />
            <path d="M32 35C34.5 38.5 36 40.5 36 44A4 4 0 0 1 28 44C28 40.5 29.5 38.5 32 35Z" className="aw-flame-heart" />
            <circle cx="17" cy="20" r="2" className="aw-ember aw-ember-a" />
            <circle cx="47" cy="17" r="1.8" className="aw-ember aw-ember-b" />
          </g>
        ) : null}

        {stage === 5 ? (
          /* Size 5: Grand crowned inferno with dancing licks & rising embers */
          <g className="aw-flame-body">
            <path d="M32 3.5C35.5 11.5 40.5 14 41 22.5C43 20 44.5 17.5 45.5 15C49 21 53 29 52 38.5C51 49.5 42.5 55.5 32 55.5C21.5 55.5 13 49.5 12 38.5C11 29 14.5 22.5 18 16.5C19 20.5 20.5 22.5 22.5 23.5C22.5 14.5 27 9 32 3.5Z" fill={`url(#${outerId})`} />
            <path d="M32 18C38 26.5 43.5 32.5 43.5 41A11.5 11.5 0 0 1 20.5 41C20.5 32.5 26 26.5 32 18Z" fill={`url(#${innerId})`} />
            <path d="M32 31C35.5 35.5 37.5 38.5 37.5 43A5.5 5.5 0 0 1 26.5 43C26.5 38.5 28.5 35.5 32 31Z" className="aw-flame-heart" />
            <circle cx="14" cy="13" r="2.2" className="aw-ember aw-ember-a" />
            <circle cx="50" cy="11" r="2" className="aw-ember aw-ember-b" />
            <circle cx="39" cy="6" r="1.6" className="aw-ember aw-ember-c" />
          </g>
        ) : null}
      </svg>
      {showCount ? <span className="aw-streak-count">{safeDays}</span> : null}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* <Rank place /> — Gold crown 1st, silver 2nd, bronze 3rd, clean rest         */
/* -------------------------------------------------------------------------- */

export interface RankProps extends Omit<HTMLAttributes<SVGSVGElement>, 'children'> {
  place: number
  size?: number
  label?: string
}

export function Rank({ place, size = 48, label, className, ...rest }: RankProps) {
  const uid = useId().replace(/[^\w-]/g, '')
  const n = Math.max(1, Math.round(place))
  const kind = n === 1 ? 'first' : n === 2 ? 'second' : n === 3 ? 'third' : 'other'
  const small = size <= 30
  const shape = n === 1 ? MEDAL_SHAPES.rosette : n === 2 ? MEDAL_SHAPES.octagon : n === 3 ? MEDAL_SHAPES.hex : MEDAL_SHAPES.disc
  const rimId = `${uid}-rr`
  const fldId = `${uid}-rf`
  const longText = n >= 100

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      className={['aw-rank', className].filter(Boolean).join(' ')}
      data-rank={kind}
      data-small={small || undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      {...rest}
    >
      <defs>
        <linearGradient id={rimId} x1="16%" y1="6%" x2="84%" y2="94%">
          <stop offset="0%" className="aw-stop-rim-hi" />
          <stop offset="45%" className="aw-stop-rim-mid" />
          <stop offset="100%" className="aw-stop-rim-deep" />
        </linearGradient>
        <radialGradient id={fldId} cx="32%" cy="28%" r="76%">
          <stop offset="0%" className="aw-stop-field-hi" />
          <stop offset="65%" className="aw-stop-field-mid" />
          <stop offset="100%" className="aw-stop-field-deep" />
        </radialGradient>
      </defs>

      {kind === 'other' ? (
        <g transform={aboutCenter(0.92)}>
          <path d={shape} className="aw-rank-plain-bg" />
          <path d={shape} className="aw-rank-plain-ring" transform={aboutCenter(0.86)} />
          <text
            x="48"
            y="49"
            textAnchor="middle"
            dominantBaseline="central"
            className="aw-rank-num aw-rank-num-plain"
            data-long={longText || undefined}
          >
            {n}
          </text>
        </g>
      ) : (
        <>
          {n === 1 && !small ? (
            <g className="aw-rank-crown">
              <path d="M32 21L36.5 7.5L48 15L59.5 7.5L64 21Z" className="aw-rank-crown-body" />
              <circle cx="36.5" cy="7" r="2.4" className="aw-rank-crown-tip" />
              <circle cx="48" cy="13.5" r="2.4" className="aw-rank-crown-tip" />
              <circle cx="59.5" cy="7" r="2.4" className="aw-rank-crown-tip" />
            </g>
          ) : null}
          {n === 1 && !small ? (
            <g className="aw-rank-laurel">
              <path d={LAUREL_LEFT} transform="translate(2 14) scale(.88)" />
              <path d={LAUREL_LEFT} transform="matrix(-1 0 0 1 94 14) scale(.88)" />
            </g>
          ) : null}
          <g transform={n === 1 && !small ? `translate(0 10) ${aboutCenter(0.72)}` : aboutCenter(0.9)}>
            <path d={shape} className="aw-rim-edge" transform="translate(0 2.6)" />
            <path d={shape} fill={`url(#${rimId})`} />
            <path d={shape} className="aw-rim-spec" transform={aboutCenter(0.94)} />
            <path d={shape} fill={`url(#${fldId})`} transform={aboutCenter(0.78)} />
            {n === 3 && !small ? <path d="M34 65L48 73L62 65" className="aw-rank-chev" /> : null}
            <text
              x="48"
              y="50.5"
              textAnchor="middle"
              dominantBaseline="central"
              className="aw-rank-num"
              data-shadow=""
              aria-hidden="true"
            >
              {n}
            </text>
            <text
              x="48"
              y="48.5"
              textAnchor="middle"
              dominantBaseline="central"
              className="aw-rank-num"
            >
              {n}
            </text>
          </g>
        </>
      )}
    </svg>
  )
}

/* -------------------------------------------------------------------------- */
/* <QuestBar steps done /> — Progress rail with die-struck prizes at stops     */
/* -------------------------------------------------------------------------- */

const DEFAULT_CYCLE: readonly PrizeKind[] = ['coin', 'star', 'gem', 'chest', 'crown']

function normalizeStops(steps: number | readonly QuestStop[], done: number, fallbackPrize?: PrizeKind) {
  if (typeof steps === 'number') {
    const total = Math.max(1, Math.round(steps))
    const list = Array.from({ length: total }, (_, i) => {
      const at = i + 1
      const prize: PrizeKind =
        fallbackPrize ?? (at === total ? 'chest' : DEFAULT_CYCLE[i % (DEFAULT_CYCLE.length - 1)]!)
      return {
        at,
        label: undefined as string | undefined,
        prize,
        tier: (at === total ? 'gold' : at >= total - 1 ? 'silver' : 'house') as AwardTier,
        reached: done >= at,
      }
    })
    return { total, stops: list }
  }
  const stops = steps.map((s, i) => {
    const at = s.at ?? i + 1
    return {
      at,
      label: s.label,
      prize: (s.prize ?? fallbackPrize ?? (i === steps.length - 1 ? 'chest' : 'star')) as PrizeKind,
      tier: (s.tier ?? (i === steps.length - 1 ? 'gold' : 'house')) as AwardTier,
      reached: s.reached ?? done >= at,
    }
  })
  const total = Math.max(1, ...stops.map((s) => s.at))
  return { total, stops }
}

export function QuestBar({
  steps,
  done,
  label,
  compact = false,
  prize,
  className,
  ...rest
}: QuestBarProps) {
  const uid = useId().replace(/[^\w-]/g, '')
  const { total, stops } = normalizeStops(steps, done, prize)
  const clampedDone = Math.max(0, Math.min(total, done))
  const pct = (clampedDone / total) * 100
  const complete = clampedDone >= total

  return (
    <div
      className={['aw-quest', className].filter(Boolean).join(' ')}
      data-compact={compact || undefined}
      data-complete={complete || undefined}
      role="progressbar"
      aria-valuenow={clampedDone}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-label={label ?? `${clampedDone} of ${total}`}
      {...rest}
    >
      <div className="aw-quest-rail">
        <div className="aw-quest-track">
          <div className="aw-quest-fill" style={{ inlineSize: `${pct}%` }} />
          {pct > 0 && pct < 100 ? (
            <span className="aw-quest-pip" style={{ insetInlineStart: `${pct}%` }} aria-hidden="true" />
          ) : null}
        </div>
        {stops.map((stop, idx) => {
          const left = (stop.at / total) * 100
          return (
            <div
              key={`${stop.at}-${idx}`}
              className="aw-quest-stop"
              data-reached={stop.reached || undefined}
              data-tier={stop.tier}
              style={{ insetInlineStart: `${left}%` }}
            >
              <span className="aw-quest-prize" aria-hidden="true">
                <svg width={compact ? 22 : 28} height={compact ? 22 : 28} viewBox="0 0 24 24">
                  {renderReliefParts(PRIZES[stop.prize], `${uid}-p${idx}`)}
                </svg>
              </span>
              {!compact && stop.label ? <span className="aw-quest-label">{stop.label}</span> : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}
