// origin: siso build
// <AwardCard />: 3D pointer-tilting collector card with front/back flip and an under-2s won celebration.
import { useState, type CSSProperties } from 'react'
import { RotateCcw } from 'lucide-react'
import { Award } from './award.tsx'
import { AWARDS } from './catalog.ts'
import { useTilt } from './use-tilt.ts'
import { useWon } from './use-won.ts'
import type { AwardCardProps } from './types.ts'
import './awards.css'

const BURST_PARTICLES: readonly { dx: string; dy: string; rot: string; delay: string; size: string; kind: 'star' | 'shard' }[] = [
  { dx: '-94px', dy: '-62px', rot: '-42deg', delay: '120ms', size: '10px', kind: 'star' },
  { dx: '96px', dy: '-58px', rot: '48deg', delay: '140ms', size: '11px', kind: 'star' },
  { dx: '-112px', dy: '12px', rot: '-75deg', delay: '180ms', size: '9px', kind: 'shard' },
  { dx: '114px', dy: '16px', rot: '82deg', delay: '190ms', size: '9px', kind: 'shard' },
  { dx: '-76px', dy: '78px', rot: '-110deg', delay: '220ms', size: '8px', kind: 'star' },
  { dx: '78px', dy: '80px', rot: '105deg', delay: '210ms', size: '8px', kind: 'star' },
  { dx: '-46px', dy: '-96px', rot: '-25deg', delay: '160ms', size: '8px', kind: 'shard' },
  { dx: '48px', dy: '-98px', rot: '30deg', delay: '150ms', size: '8px', kind: 'shard' },
  { dx: '0px', dy: '-108px', rot: '12deg', delay: '130ms', size: '12px', kind: 'star' },
  { dx: '-18px', dy: '96px', rot: '-55deg', delay: '240ms', size: '7px', kind: 'shard' },
  { dx: '26px', dy: '94px', rot: '60deg', delay: '250ms', size: '7px', kind: 'shard' },
  { dx: '68px', dy: '-18px', rot: '140deg', delay: '200ms', size: '7px', kind: 'star' },
]

export function AwardCard({
  name,
  title,
  tier,
  description,
  subtitle,
  earnedAt,
  awardedBy,
  serial,
  progress,
  locked = false,
  progressLabel,
  won = false,
  wonKey,
  flipped: flippedProp,
  onFlipChange,
  flippable = true,
  flipFrontLabel = 'Details',
  flipBackLabel = 'Front',
  earnedByLabel = 'Awarded by',
  earnedOnLabel = 'Earned',
  reasonLabel = 'Earned for',
  medalSize = 132,
  className,
  style,
  ...rest
}: AwardCardProps) {
  const [innerFlipped, setInnerFlipped] = useState(false)
  const flipped = flippedProp ?? innerFlipped
  const spec = AWARDS[name]
  const activeTier = tier ?? spec.defaultTier
  const tilt = useTilt(true)
  const { playing, cycle } = useWon(won && !locked, wonKey)
  const clamped = progress === undefined ? undefined : Math.min(1, Math.max(0, progress))

  const toggleFlip = () => {
    if (!flippable) return
    const next = !flipped
    if (flippedProp === undefined) setInnerFlipped(next)
    onFlipChange?.(next)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!flippable) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      toggleFlip()
    }
  }

  const cls = ['aw-card-scene', className].filter(Boolean).join(' ')
  const tierLabel = activeTier.charAt(0).toUpperCase() + activeTier.slice(1)

  return (
    <div
      className={cls}
      data-tier={activeTier}
      data-locked={locked || undefined}
      data-flipped={flipped || undefined}
      data-won={playing || undefined}
      data-tilting={tilt.tilting || undefined}
      style={style}
      {...rest}
    >
      <div
        ref={tilt.ref}
        className="aw-card-rotator"
        onPointerEnter={tilt.onPointerEnter}
        onPointerMove={tilt.onPointerMove}
        onPointerLeave={tilt.onPointerLeave}
        onClick={flippable ? toggleFlip : undefined}
        onKeyDown={flippable ? onKeyDown : undefined}
        role={flippable ? 'button' : undefined}
        tabIndex={flippable ? 0 : undefined}
        aria-pressed={flippable ? flipped : undefined}
        aria-label={flippable ? `${title}. ${flipped ? flipBackLabel : flipFrontLabel}` : title}
      >
        {/* FRONT FACE */}
        <div className="aw-card-face aw-card-front">
          <div className="aw-card-bg" aria-hidden="true" />
          <div className="aw-card-frame" aria-hidden="true" />
          <div className="aw-card-glare" aria-hidden="true" />
          <div className="aw-card-top">
            <span className="aw-card-tier" data-tier={activeTier}>
              {tierLabel}
            </span>
            {flippable ? (
              <span className="aw-card-hint" aria-hidden="true">
                <RotateCcw size={12} />
                {flipFrontLabel}
              </span>
            ) : null}
          </div>

          <div className="aw-card-stage">
            <div className="aw-card-shine" aria-hidden="true" />
            {playing ? (
              <div key={cycle} className="aw-burst" aria-hidden="true">
                <i className="aw-burst-ring" />
                <i className="aw-burst-rays" />
                {BURST_PARTICLES.map((p, i) => (
                  <span
                    key={i}
                    className={`aw-particle aw-particle-${p.kind}`}
                    style={
                      {
                        '--aw-dx': p.dx,
                        '--aw-dy': p.dy,
                        '--aw-rot': p.rot,
                        '--aw-delay': p.delay,
                        '--aw-sz': p.size,
                      } as CSSProperties
                    }
                  />
                ))}
              </div>
            ) : null}
            <div className="aw-card-medal">
              <Award name={name} tier={activeTier} locked={locked} progress={progress} size={medalSize} sheen={false} />
            </div>
          </div>

          <div className="aw-card-body">
            <h3 className="aw-card-title">{title}</h3>
            {subtitle ? <p className="aw-card-sub">{subtitle}</p> : null}
            {locked && clamped !== undefined ? (
              <div className="aw-card-prog">
                <div className="aw-card-prog-track">
                  <i style={{ transform: `scaleX(${clamped})` }} />
                </div>
                {progressLabel ? <span>{progressLabel}</span> : <span>{Math.round(clamped * 100)}%</span>}
              </div>
            ) : null}
          </div>
          {playing ? <div key={`s${cycle}`} className="aw-card-sheen-sweep" aria-hidden="true" /> : null}
        </div>

        {/* BACK FACE */}
        <div className="aw-card-face aw-card-back">
          <div className="aw-card-frame" aria-hidden="true" />
          <div className="aw-card-glare" aria-hidden="true" />
          <div className="aw-card-back-head">
            <Award name={name} tier={activeTier} locked={locked} progress={progress} size={42} sheen={false} />
            <div>
              <span className="aw-card-tier" data-tier={activeTier}>
                {tierLabel}
              </span>
              <h3 className="aw-card-back-title">{title}</h3>
            </div>
          </div>

          <dl className="aw-card-meta">
            {description ? (
              <div>
                <dt>{reasonLabel}</dt>
                <dd>{description}</dd>
              </div>
            ) : null}
            {earnedAt ? (
              <div>
                <dt>{earnedOnLabel}</dt>
                <dd>{earnedAt}</dd>
              </div>
            ) : null}
            {awardedBy ? (
              <div>
                <dt>{earnedByLabel}</dt>
                <dd>{awardedBy}</dd>
              </div>
            ) : null}
          </dl>

          <div className="aw-card-back-foot">
            {serial ? <span className="aw-card-serial">{serial}</span> : <span />}
            {flippable ? (
              <span className="aw-card-hint" aria-hidden="true">
                <RotateCcw size={12} />
                {flipBackLabel}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
