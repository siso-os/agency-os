// origin: siso build
// Renders a neutral clay spot illustration tinted live to the house's brand colour via CSS alpha mask and blend.
import type { CSSProperties, ReactElement } from 'react'
import { CLAY_BY_NAME, type ClaySpotName } from './clay-data.ts'
import { CLAY_FILES } from './clay-files.ts'
import './clay.css'

export interface ClaySpotProps {
  name: ClaySpotName
  /** Display width and height in CSS px. */
  size?: number
  /** Custom brand tint CSS colour; defaults to the active look's --sys-action. */
  tint?: string
  /** Medal or cup finish. An explicit tint overrides the finish colour. */
  tier?: 'brand' | 'bronze' | 'silver' | 'gold'
  /** Dim resting state (no brand saturation, calm waiting tone — never implies active data). */
  dim?: boolean
  /** Accessible description; omit when words stand beside the illustration. */
  label?: string
  className?: string
  style?: CSSProperties
}

export function ClaySpot({
  name,
  size = 160,
  tint,
  tier,
  dim = false,
  label,
  className,
  style,
}: ClaySpotProps): ReactElement {
  const urls = CLAY_FILES[name]
  const meta = CLAY_BY_NAME[name]
  const inline: CSSProperties = {
    inlineSize: size,
    blockSize: size,
    ...(tint ? ({ '--cl-tint': tint } as CSSProperties) : {}),
    ...style,
  }
  const maskStyle: CSSProperties = {
    maskImage: `url("${urls.paint}")`,
    WebkitMaskImage: `url("${urls.paint}")`,
  }

  return (
    <span
      className={['cl-spot', className].filter(Boolean).join(' ')}
      data-clay={name}
      data-family={meta.family}
      data-tier={tier}
      data-dim={dim ? '' : undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={inline}
    >
      <img
        src={urls.shape}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        draggable={false}
        className="cl-base"
      />
      {dim ? null : <span className="cl-paint" style={maskStyle} aria-hidden="true" />}
    </span>
  )
}
