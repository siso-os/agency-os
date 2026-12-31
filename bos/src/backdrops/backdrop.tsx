// uihub: siso:bos-backdrop
// Fills its container behind whatever stands on top: one of eighteen drawn grounds in the look's colours, a picture with
// focus point and automatic WCAG 4.5:1 scrim, or a plain surface. Sets data-side="light|dark" so words choose clean ink.
import { useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import { usePageMode } from '../hooks/page.ts'
import { useScrim } from './use-scrim.ts'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { DrawnGround } from './drawn-grounds.tsx'
import { fallbackScrim, sampleImageScrim, type ScrimResult } from './scrim.ts'
import { BACKDROP_TONES, clamp, clampFocus, isDrawnGround, type BackdropQuiet, type BackdropSide, type BackdropValue } from './types.ts'
import './backdrops.css'

export interface BackdropProps extends BosCommon {
  /** Which ground to draw behind the children. */
  value: BackdropValue
  /** Content shown on top of the ground. */
  children?: ReactNode
  /** Keeps the drawing away from the words: they stand along the start edge, or in the middle. */
  quiet?: BackdropQuiet
  /** Overrides auto-detected 'light' | 'dark' side when using a drawn or plain ground. */
  side?: BackdropSide
  /** Called once a picture fails to load so the host can show a message or pick another. */
  onImageError?: (url: string) => void
  /** Compact decorative preview (skips BosFrame wrapper padding, keeps exact visual box). */
  preview?: boolean
  style?: CSSProperties
}

export function Backdrop({
  value,
  children,
  quiet,
  side: forcedSide,
  onImageError,
  preview,
  style,
  status,
  why,
  onRetry,
  className,
}: BackdropProps): ReactElement {
  const t = useBosT()
  const docMode = usePageMode()
  const imgRef = useRef<HTMLImageElement | null>(null)
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null)
  const [sampled, setSampled] = useState<{ url: string; result: ScrimResult } | null>(null)

  const pictureUrl = value.kind === 'picture' ? value.url : ''
  const pictureSide = value.kind === 'picture' ? value.side : undefined
  const focus = value.kind === 'picture' ? clampFocus(value.focus) : ([0.5, 0.5] as [number, number])
  const pictureBroken = value.kind === 'picture' && (!pictureUrl || brokenUrl === pictureUrl)
  const blur = clamp(value.blur ?? 0, 0, 24)
  const userDim = clamp(value.dim ?? 0, 0, 1)
  const moving = Boolean(value.moving)
  const tone = value.kind !== 'picture' && value.tone && BACKDROP_TONES.includes(value.tone) ? value.tone : 'paper'

  // A picture the browser already holds never says it has loaded: read it here.
  useScrim(imgRef, value.kind === 'picture' && !pictureBroken ? pictureUrl : '', focus, forcedSide ?? pictureSide, setSampled)

  const activePictureScrim: ScrimResult =
    value.kind === 'picture' && !pictureBroken
      ? sampled && sampled.url === pictureUrl
        ? sampled.result
        : fallbackScrim(forcedSide ?? pictureSide ?? 'dark')
      : { side: forcedSide ?? docMode, scrim: 0, luminance: docMode === 'dark' ? 0.16 : 0.96 }

  const side: BackdropSide =
    value.kind === 'picture' && !pictureBroken
      ? activePictureScrim.side
      : tone === 'deep' ? 'dark' : forcedSide ?? docMode

  // Effective scrim combines automatic contrast guarantee (for pictures) with user's dim slider.
  const effectiveScrim =
    value.kind === 'picture' && !pictureBroken
      ? Math.max(activePictureScrim.scrim, userDim)
      : userDim

  const cssVars = {
    ...style,
    '--bd-blur': `${blur}px`,
    '--bd-scrim': String(Math.round(effectiveScrim * 1000) / 1000),
    '--bd-focus-x': `${Math.round(focus[0] * 100)}%`,
    '--bd-focus-y': `${Math.round(focus[1] * 100)}%`,
  } as CSSProperties

  const groundName = value.kind === 'drawn' && isDrawnGround(value.name) ? value.name : 'contour'

  const content = (
    <div
      className={['bos bos-backdrop', preview && 'bos-backdrop-preview', className].filter(Boolean).join(' ')}
      data-kind={pictureBroken ? 'plain' : value.kind}
      data-ground={value.kind === 'drawn' ? groundName : undefined}
      data-side={side}
      data-tone={tone === 'paper' ? undefined : tone}
      data-quiet={quiet}
      data-picture-mode={value.kind === 'picture' && !pictureBroken ? 'true' : undefined}
      data-moving={moving || undefined}
      style={cssVars}
    >
      {value.kind === 'drawn' ? (
        <div className="bos-bd-media" aria-hidden="true">
          <DrawnGround key={`${tone}-${docMode}`} name={groundName} moving={moving} />
        </div>
      ) : value.kind === 'picture' && !pictureBroken ? (
        <div className="bos-bd-media" aria-hidden="true">
          <img
            ref={imgRef}
            className="bos-bd-img"
            src={pictureUrl}
            alt={value.alt ?? ''}
            decoding="async"
            crossOrigin="anonymous"
            onLoad={(event) => {
              const res = sampleImageScrim(event.currentTarget, focus, forcedSide ?? pictureSide)
              if (res) setSampled({ url: pictureUrl, result: res })
            }}
            onError={() => {
              setBrokenUrl(pictureUrl)
              onImageError?.(pictureUrl)
            }}
          />
        </div>
      ) : null}
      <div className="bos-bd-scrim" aria-hidden="true" />
      <div className="bos-bd-body">{children}</div>
    </div>
  )

  if (preview) return content
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('backdrop.label')} height={200}>
      {() => content}
    </BosFrame>
  )
}
