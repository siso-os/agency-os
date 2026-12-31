// origin: siso build
// <Award />: sculpted die-struck enamel medals with real rims, bevels, ribbons, wings and locked progress rings.
import { useId, type ReactNode } from 'react'
import { AWARDS } from './catalog.ts'
import {
  MEDAL_SHAPES,
  MILLED_TICKS,
  PROGRESS_RING,
  SHAPE_FIT,
  SUNBURST_FLUTES,
  WING_LEFT,
  aboutCenter,
  starPath,
} from './shapes.ts'
import type { AwardProps, RelPart } from './types.ts'
import './awards.css'

const STROKE_WIDTH: Record<string, number> = {
  cut: 2,
  line: 2.6,
  'line-soft': 2.4,
  'line-deep': 2.2,
  'line-accent': 2.4,
  fine: 1.6,
}

export function renderReliefParts(parts: readonly RelPart[], prefix: string): ReactNode {
  return parts.map((p, i) => {
    const isLine = p.t === 'line' || p.t === 'line-soft' || p.t === 'line-deep' || p.t === 'line-accent' || p.t === 'fine'
    const isCutStroke = p.t === 'cut' && p.w !== undefined && !p.d.includes('Z')
    return (
      <path
        key={`${prefix}-${i}`}
        d={p.d}
        className={`aw-rel-${p.t}`}
        data-detail={p.detail ? '' : undefined}
        fill={isLine || isCutStroke ? 'none' : undefined}
        fillRule={p.rule}
        strokeWidth={isLine || isCutStroke ? (p.w ?? STROKE_WIDTH[p.t] ?? 2) : undefined}
        strokeLinecap={isLine || isCutStroke ? 'round' : undefined}
        strokeLinejoin={isLine || isCutStroke ? 'round' : undefined}
      />
    )
  })
}

export function Award({
  name,
  tier,
  progress,
  locked = false,
  size = 96,
  label,
  ribbon,
  sheen = true,
  className,
  style,
  ...rest
}: AwardProps) {
  const uid = useId().replace(/[^\w-]/g, '')
  const spec = AWARDS[name]
  const activeTier = tier ?? spec.defaultTier
  const fit = SHAPE_FIT[spec.shape]
  const outer = MEDAL_SHAPES[spec.shape]
  const mounting = ribbon === undefined ? spec.mounting : ribbon ? 'ribbon' : 'none'
  const small = size <= 32
  const clampedProgress = progress === undefined ? undefined : Math.min(1, Math.max(0, progress))
  const hasProgress = clampedProgress !== undefined && clampedProgress > 0

  // Make room for top ribbon or bottom swallowtail banner without overflowing the 96x96 box.
  const bodyScale = mounting === 'ribbon' ? 0.78 : mounting === 'banner' ? 0.84 : mounting === 'wings' ? 0.8 : 0.9
  const bodyY = mounting === 'ribbon' ? 8 : mounting === 'banner' ? -6 : 0
  const claspLift = spec.shape === 'shield' || spec.shape === 'crest' ? 4 : spec.shape === 'diamond' ? 2 : 0
  const reliefSize = 44 * fit.room * (spec.scale ?? 1)
  const reliefLift = fit.lift + (spec.lift ?? 0)
  const reliefTx = `translate(${48 - reliefSize / 2} ${48 + reliefLift - reliefSize / 2}) scale(${reliefSize / 48})`

  const rimGrad = `${uid}-rim`
  const fieldGrad = `${uid}-fld`
  const sheenGrad = `${uid}-shn`
  const clipField = `${uid}-clf`
  const clipBody = `${uid}-clb`
  const reliefGrad = `${uid}-rel`

  const cls = ['aw-award', className].filter(Boolean).join(' ')

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      className={cls}
      data-award={name}
      data-tier={activeTier}
      data-shape={spec.shape}
      data-mount={mounting}
      data-locked={locked || undefined}
      data-small={small || undefined}
      data-sheen={sheen && !locked ? '' : undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={style}
      {...rest}
    >
      <defs>
        <linearGradient id={rimGrad} x1="14%" y1="6%" x2="86%" y2="94%">
          <stop offset="0%" className="aw-stop-rim-hi" />
          <stop offset="36%" className="aw-stop-rim-mid" />
          <stop offset="72%" className="aw-stop-rim-base" />
          <stop offset="100%" className="aw-stop-rim-deep" />
        </linearGradient>
        <radialGradient id={fieldGrad} cx="32%" cy="26%" r="78%">
          <stop offset="0%" className="aw-stop-field-hi" />
          <stop offset="58%" className="aw-stop-field-mid" />
          <stop offset="100%" className="aw-stop-field-deep" />
        </radialGradient>
        <linearGradient id={sheenGrad} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" className="aw-stop-sheen-a" />
          <stop offset="52%" className="aw-stop-sheen-b" />
          <stop offset="100%" className="aw-stop-sheen-c" />
        </linearGradient>
        <linearGradient id={reliefGrad} x1="20%" y1="10%" x2="82%" y2="90%">
          <stop offset="0%" className="aw-stop-rel-hi" />
          <stop offset="58%" className="aw-stop-rel-mid" />
          <stop offset="100%" className="aw-stop-rel-deep" />
        </linearGradient>
        <clipPath id={clipField}>
          <path d={outer} transform={aboutCenter(fit.field)} />
        </clipPath>
        <clipPath id={clipBody}>
          <path d={outer} />
        </clipPath>
      </defs>

      {/* Locked progress ring framing the quiet outline */}
      {locked ? (
        <g className="aw-ring">
          <path d={PROGRESS_RING} className="aw-ring-track" />
          {hasProgress ? (
            <path
              d={PROGRESS_RING}
              className="aw-ring-fill"
              pathLength={1}
              strokeDasharray={`${clampedProgress} 1`}
              transform="rotate(-90 48 48)"
            />
          ) : null}
        </g>
      ) : null}

      {/* Top pleated ribbon mounting */}
      {mounting === 'ribbon' && !small ? (
        <g className={locked ? 'aw-ribbon aw-ribbon-locked' : 'aw-ribbon'}>
          <path d="M27 5H42L48 25L38 25L27 5Z" className="aw-rib-left" />
          <path d="M69 5H54L48 25L58 25L69 5Z" className="aw-rib-right" />
          <path d="M33.5 5H37.5L44.5 24H41.5Z" className="aw-rib-stripe" data-detail="" />
          <path d="M62.5 5H58.5L51.5 24H54.5Z" className="aw-rib-stripe" data-detail="" />
          <path d="M26 5H70A2 2 0 0 1 70 9H26A2 2 0 0 1 26 5Z" className="aw-rib-bar" />
          <rect x="42.5" y={21 + claspLift * 0.5} width="11" height="5.5" rx="2" className="aw-clasp" />
          <circle cx="48" cy={27.5 + claspLift * 0.7} r="4.2" className="aw-jump-ring" />
        </g>
      ) : null}

      {/* Sculpted side wings mounting */}
      {mounting === 'wings' && !small ? (
        <g className={locked ? 'aw-wings aw-wings-locked' : 'aw-wings'}>
          <path d={WING_LEFT} className="aw-wing-shade" transform="translate(0 1.6)" />
          <path d={WING_LEFT} className="aw-wing-body" />
          <path d={WING_LEFT} className="aw-wing-shade" transform="matrix(-1 0 0 1 96 1.6)" />
          <path d={WING_LEFT} className="aw-wing-body" transform="matrix(-1 0 0 1 96 0)" />
        </g>
      ) : null}

      {/* Medal body group */}
      <g transform={`translate(0 ${bodyY}) ${aboutCenter(bodyScale)}`}>
        {locked ? (
          <>
            {/* Quiet die-cast locked silhouette with subtle dashed inner bezel */}
            <path d={outer} className="aw-lock-body" />
            <path d={outer} className="aw-lock-bezel" transform={aboutCenter(fit.field)} />
            <g transform={reliefTx} className="aw-lock-relief">
              {renderReliefParts(spec.parts, uid)}
              {spec.stamp ? (
                <text
                  x={spec.stamp.x}
                  y={spec.stamp.y}
                  fontSize={spec.stamp.size}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="aw-stamp"
                >
                  {spec.stamp.text}
                </text>
              ) : null}
            </g>
          </>
        ) : (
          <>
            {/* Deep underside rim lip for physical coin thickness */}
            <path d={outer} className="aw-rim-edge" transform="translate(0 2.6)" />
            {/* Main beveled metallic rim */}
            <path d={outer} fill={`url(#${rimGrad})`} className="aw-rim" />
            {/* Top-left crisp rim catchlight */}
            <path d={outer} className="aw-rim-spec" transform={aboutCenter(0.955)} />
            {/* Optional fine milled coin ticks on circular / octagonal rims */}
            {fit.milled ? (
              <path d={MILLED_TICKS} className="aw-milled" data-detail="" />
            ) : null}
            {/* Recessed inner step channel */}
            <path d={outer} className="aw-channel" transform={aboutCenter(fit.field + 0.04)} />
            {/* Rich enamel field */}
            <path d={outer} fill={`url(#${fieldGrad})`} transform={aboutCenter(fit.field)} />
            {/* Subtle engraved sunburst flutes inside the enamel */}
            <g clipPath={`url(#${clipField})`}>
              <path d={SUNBURST_FLUTES} className="aw-flutes" data-detail="" />
              <path d={outer} className="aw-inner-ring" transform={aboutCenter(fit.ring)} data-detail="" />
              {/* Top-left spherical dome glassless light sweep */}
              <path d="M-8 -8H68L26 98H-8Z" fill={`url(#${sheenGrad})`} className="aw-dome-light" />
            </g>
            {/* Raised relief drop-shadow (engraved relief depth) */}
            <g transform={`translate(0 1.8) ${reliefTx}`} className="aw-relief-shadow" aria-hidden="true">
              {renderReliefParts(spec.parts, `${uid}s`)}
            </g>
            {/* Raised sculpted relief */}
            <g
              transform={reliefTx}
              className="aw-relief"
              style={{ ['--aw-rel-fill' as string]: `url(#${reliefGrad})` }}
            >
              {renderReliefParts(spec.parts, uid)}
              {spec.stamp ? (
                <text
                  x={spec.stamp.x}
                  y={spec.stamp.y}
                  fontSize={spec.stamp.size}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className={`aw-stamp aw-stamp-${spec.stamp.tone ?? 'deep'}`}
                >
                  {spec.stamp.text}
                </text>
              ) : null}
            </g>
            {/* Hover specular sweep clipped to medal body */}
            {sheen && !small ? (
              <g clipPath={`url(#${clipBody})`} className="aw-sweep-wrap">
                <path d="M-36 -10H-10L-40 108H-66Z" className="aw-sweep" />
              </g>
            ) : null}
          </>
        )}
      </g>

      {/* Bottom swallowtail banner mounting */}
      {mounting === 'banner' && !small ? (
        <g className={locked ? 'aw-banner aw-banner-locked' : 'aw-banner'}>
          <path d="M12 73H28L32 89L20 84.5L9 89Z" className="aw-ban-tail" />
          <path d="M84 73H68L64 89L76 84.5L87 89Z" className="aw-ban-tail" />
          <path d="M18 71H78A3.2 3.2 0 0 1 81.2 74.2V81.2A3.2 3.2 0 0 1 78 84.4H18A3.2 3.2 0 0 1 14.8 81.2V74.2A3.2 3.2 0 0 1 18 71Z" className="aw-ban-shade" transform="translate(0 2.2)" />
          <path d="M18 69H78A3.2 3.2 0 0 1 81.2 72.2V79.2A3.2 3.2 0 0 1 78 82.4H18A3.2 3.2 0 0 1 14.8 79.2V72.2A3.2 3.2 0 0 1 18 69Z" className="aw-ban-bar" />
          <path d="M21 72.5H75" className="aw-ban-stitch" data-detail="" />
          <path d={starPath(48, 75.7, 4.8)} className="aw-ban-star" />
        </g>
      ) : null}
    </svg>
  )
}
