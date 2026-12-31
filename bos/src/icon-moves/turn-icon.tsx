// origin: siso build
// TurnIcon: morphing two-state (and three-state send -> spinner -> check) icon component in the 24-unit kit hand.
import { useId, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import { resolveGlyphName, TURN_GLYPHS, type GlyphParts, type TurnGlyphName } from './turn-glyphs.ts'
import './icon-moves.css'

export type TurnStage = 'idle' | 'busy' | 'done'
export type TurnTone = 'auto' | 'plain' | 'action'

export interface TurnIconProps {
  /** Starting icon name (or alias such as "close", "done", "unlock"). */
  from: string
  /** Ending icon name (or alias). */
  to: string
  /** Two-state toggle: false shows `from`, true shows `to`. Ignored when `stage` is set. */
  on?: boolean
  /** Three-state flow for sending (idle = arrow, busy = spinner, done = check). */
  stage?: TurnStage
  /** Width and height in px or any CSS length. */
  size?: number | string
  /** Accessible name. Omit when an adjacent label already describes the control. */
  label?: string
  /** Colour mode: `auto` tints ok/gold/crit where meaningful; `plain` stays currentColor. */
  tone?: TurnTone
  /** Disable movement for this instance. */
  still?: boolean
  className?: string
  style?: CSSProperties
}

const PEN = { strokeWidth: 1.5, vectorEffect: 'non-scaling-stroke' } as const

function renderParts(parts: GlyphParts, keyPrefix: string): ReactNode {
  return (
    <>
      {parts.body ? <path key={`${keyPrefix}-b`} d={parts.body} data-ic="body" {...PEN} /> : null}
      {parts.cut ? <path key={`${keyPrefix}-c`} d={parts.cut} data-ic="cut" {...PEN} /> : null}
      {parts.line ? <path key={`${keyPrefix}-l`} d={parts.line} {...PEN} /> : null}
      {parts.solid ? <path key={`${keyPrefix}-s`} d={parts.solid} fill="currentColor" stroke="none" /> : null}
      {parts.dot ? <path key={`${keyPrefix}-d`} d={parts.dot} data-ic="dot" fill="currentColor" stroke="none" /> : null}
    </>
  )
}

function pairIdOf(from: TurnGlyphName, to: TurnGlyphName): string {
  if (from === 'plus' && to === 'x') return 'plus-close'
  if (from === 'menu' && to === 'x') return 'menu-close'
  if (from === 'play' && to === 'pause') return 'play-pause'
  if (from === 'copy' && (to === 'check' || to === 'done')) return 'copy-done'
  if (from === 'eye' && to === 'eye-off') return 'eye-shut'
  if (from === 'lock' && to === 'unlock') return 'lock-unlock'
  if (from === 'sun' && to === 'moon') return 'sun-moon'
  if (from === 'bell' && to === 'bell-off') return 'bell-off'
  if (from === 'heart' && to === 'heart-full') return 'heart-fill'
  if (from === 'star' && to === 'star-full') return 'star-fill'
  if (from === 'mic' && to === 'mic-off') return 'mic-off'
  if (from === 'camera' && to === 'camera-off') return 'camera-off'
  if (from === 'chevron-down' && to === 'chevron-up') return 'chevron-flip'
  if (from === 'send' && (to === 'check' || to === 'done')) return 'send-flow'
  if (from === 'wifi' && to === 'wifi-off') return 'wifi-off'
  if (from === 'thumb' && to === 'thumb-full') return 'thumb-fill'
  if (from === 'bookmark' && to === 'bookmark-full') return 'bookmark-fill'
  if (from === 'pin' && to === 'pin-off') return 'pin-off'
  if (from === 'expand' && to === 'shrink') return 'expand-shrink'
  if (from === 'volume' && to === 'volume-off') return 'volume-off'
  if (from === 'filter' && to === 'filter-off') return 'filter-off'
  if (from === 'save' && to === 'saved') return 'save-saved'
  if (from === 'cart' && to === 'cart-full') return 'cart-full'
  if (from === 'live' && to === 'off-air') return 'live-off'
  return 'swap'
}

const SLASH = 'M3.75 3.75L20.25 20.25'
const HEART_D = 'M12 20.25C6.5 16.5 3 13 3 8.75A5 5 0 0 1 12 6.5A5 5 0 0 1 21 8.75C21 13 17.5 16.5 12 20.25Z'
const STAR_D = 'M12 3L14.5 9.25L21.25 9.75L16 14L17.75 20.75L12 17L6.25 20.75L8 14L2.75 9.75L9.5 9.25Z'
const THUMB_D = 'M7.5 10.5L11.25 3.75A2.25 2.25 0 0 1 13.5 6V9.75H18A2.25 2.25 0 0 1 20.25 12.5L19 18.5A2.25 2.25 0 0 1 16.75 20.25H3.75V10.5Z'
const BOOKMARK_D = 'M6 4.75A2 2 0 0 1 8 2.75H16A2 2 0 0 1 18 4.75V21.25L12 17L6 21.25Z'
const SAVE_BODY = 'M5.25 3H16.5L21 7.5V18.75A2.25 2.25 0 0 1 18.75 21H5.25A2.25 2.25 0 0 1 3 18.75V5.25A2.25 2.25 0 0 1 5.25 3Z'
const CHECK_D = 'M4 12.5L9.5 18L20 6'

function drawPair(pair: string, from: TurnGlyphName, to: TurnGlyphName, uid: string): ReactNode {
  switch (pair) {
    case 'plus-close':
      return (
        <g className="im-p-plus">
          <path d="M12 4.5V19.5M4.5 12H19.5" {...PEN} />
        </g>
      )

    case 'menu-close':
      return (
        <>
          <path className="im-p-bar-top" d="M3.75 6.75H20.25" {...PEN} />
          <path className="im-p-bar-mid" d="M3.75 12H20.25" {...PEN} />
          <path className="im-p-bar-bot" d="M3.75 17.25H20.25" {...PEN} />
        </>
      )

    case 'play-pause':
      return (
        <>
          <path className="im-p-play" data-ic="body" d="M6.5 4.25L19.25 12L6.5 19.75Z" {...PEN} />
          <path className="im-p-pause-l" data-ic="body" d="M6.5 4.5H8.75A1.25 1.25 0 0 1 10 5.75V18.25A1.25 1.25 0 0 1 8.75 19.5H6.5A1.25 1.25 0 0 1 5.25 18.25V5.75A1.25 1.25 0 0 1 6.5 4.5Z" {...PEN} />
          <path className="im-p-pause-r" data-ic="body" d="M15.25 4.5H17.5A1.25 1.25 0 0 1 18.75 5.75V18.25A1.25 1.25 0 0 1 17.5 19.5H15.25A1.25 1.25 0 0 1 14 18.25V5.75A1.25 1.25 0 0 1 15.25 4.5Z" {...PEN} />
        </>
      )

    case 'copy-done':
      return (
        <>
          <g className="im-p-copy">
            <path className="im-p-copy-back" d="M15.75 8.25V5.25A2.25 2.25 0 0 0 13.5 3H5.25A2.25 2.25 0 0 0 3 5.25V13.5A2.25 2.25 0 0 0 5.25 15.75H8.25" {...PEN} />
            <path className="im-p-copy-front" data-ic="body" d="M10.5 8.25H18.75A2.25 2.25 0 0 1 21 10.5V18.75A2.25 2.25 0 0 1 18.75 21H10.5A2.25 2.25 0 0 1 8.25 18.75V10.5A2.25 2.25 0 0 1 10.5 8.25Z" {...PEN} />
          </g>
          <path className="im-p-check" pathLength={1} d={CHECK_D} {...PEN} />
        </>
      )

    case 'eye-shut': {
      const mId = `${uid}-eye`
      return (
        <>
          <defs>
            <mask id={mId}>
              <rect x="-2" y="-2" width="28" height="28" fill="white" />
              <path className="im-p-slash-mask" pathLength={1} d={SLASH} stroke="black" strokeWidth="4.2" strokeLinecap="round" fill="none" />
            </mask>
          </defs>
          <g mask={`url(#${mId})`}>
            <g className="im-p-eye-open">
              <path className="im-p-eye-shape" data-ic="body" d="M2 12C4.25 7.5 7.75 5.25 12 5.25C16.25 5.25 19.75 7.5 22 12C19.75 16.5 16.25 18.75 12 18.75C7.75 18.75 4.25 16.5 2 12Z" {...PEN} />
              <path className="im-p-eye-pupil" data-ic="dot" d="M9.25 12A2.75 2.75 0 1 0 14.75 12A2.75 2.75 0 1 0 9.25 12Z" fill="currentColor" stroke="none" />
            </g>
            <path className="im-p-eye-shut" d="M2.5 11.5C5.25 15.25 8.5 17 12 17C15.5 17 18.75 15.25 21.5 11.5" {...PEN} />
          </g>
          <path className="im-p-slash" pathLength={1} d={SLASH} {...PEN} />
        </>
      )
    }

    case 'lock-unlock':
      return (
        <>
          <g className="im-p-lock-shackle">
            <path d="M8.25 11.25V7.5A3.75 3.75 0 0 1 15.75 7.5V11.25" {...PEN} />
          </g>
          <g className="im-p-lock-body">
            <path data-ic="body" d="M7.5 11.25H16.5A2.25 2.25 0 0 1 18.75 13.5V18A2.25 2.25 0 0 1 16.5 20.25H7.5A2.25 2.25 0 0 1 5.25 18V13.5A2.25 2.25 0 0 1 7.5 11.25Z" {...PEN} />
            <path data-ic="cut" d="M12 15V16.5" {...PEN} />
          </g>
        </>
      )

    case 'sun-moon':
      return (
        <>
          <g className="im-p-sun">
            <path className="im-p-sun-core" data-ic="body" d="M8 12A4 4 0 1 0 16 12A4 4 0 1 0 8 12Z" {...PEN} />
            <path className="im-p-sun-rays" d="M18.75 12H21.5M16.75 16.75L18.25 18.25M12 18.75V21.5M7.25 16.75L5.75 18.25M5.25 12H2.5M7.25 7.25L5.75 5.75M12 5.25V2.5M16.75 7.25L18.25 5.75" {...PEN} />
          </g>
          <g className="im-p-moon">
            <path data-ic="body" d="M21 14A9 9 0 1 1 10 3A7.25 7.25 0 0 0 21 14Z" {...PEN} />
          </g>
        </>
      )

    case 'bell-off': {
      const mId = `${uid}-bell`
      return (
        <>
          <defs>
            <mask id={mId}>
              <rect x="-2" y="-2" width="28" height="28" fill="white" />
              <path className="im-p-slash-mask" pathLength={1} d={SLASH} stroke="black" strokeWidth="4.2" strokeLinecap="round" fill="none" />
            </mask>
          </defs>
          <g className="im-p-bell" mask={`url(#${mId})`}>
            <path data-ic="body" d="M5.25 16.25V9.5A6.75 6.75 0 0 1 18.75 9.5V16.25Z" {...PEN} />
            <path d="M3.25 16.25H20.75" {...PEN} />
            <path className="im-p-bell-dot" d="M9.5 18.25H14.5A2.5 2.5 0 0 1 9.5 18.25Z" fill="currentColor" stroke="none" />
          </g>
          <path className="im-p-slash" pathLength={1} d={SLASH} {...PEN} />
        </>
      )
    }

    case 'heart-fill':
      return (
        <>
          <g className="im-p-sparks" fill="none">
            <path d="M12 1V3.25M12 20.75V23M1.5 7.5L3.5 8.5M22.5 7.5L20.5 8.5" {...PEN} />
          </g>
          <g className="im-p-heart">
            <path className="im-p-fill-base" data-ic="body" d={HEART_D} {...PEN} />
            <path className="im-p-fill-solid" d={HEART_D} stroke="none" />
          </g>
        </>
      )

    case 'star-fill':
      return (
        <>
          <g className="im-p-sparks im-p-sparks-star" fill="none">
            <path d="M12 0.75V2.75M22 7.25L20 8.25M19.25 21L17.75 19.5M4.75 21L6.25 19.5M2 7.25L4 8.25" {...PEN} />
          </g>
          <g className="im-p-star">
            <path className="im-p-fill-base" data-ic="body" d={STAR_D} {...PEN} />
            <path className="im-p-fill-solid" d={STAR_D} stroke="none" />
          </g>
        </>
      )

    case 'mic-off': {
      const mId = `${uid}-mic`
      return (
        <>
          <defs>
            <mask id={mId}>
              <rect x="-2" y="-2" width="28" height="28" fill="white" />
              <path className="im-p-slash-mask" pathLength={1} d={SLASH} stroke="black" strokeWidth="4.2" strokeLinecap="round" fill="none" />
            </mask>
          </defs>
          <g className="im-p-mic" mask={`url(#${mId})`}>
            <path data-ic="body" d="M12 2.25A3.75 3.75 0 0 1 15.75 6V10.25A3.75 3.75 0 0 1 12 14A3.75 3.75 0 0 1 8.25 10.25V6A3.75 3.75 0 0 1 12 2.25Z" {...PEN} />
            <path d="M4.75 11A7.25 7.25 0 0 0 19.25 11M12 18.25V21.5M8.5 21.5H15.5" {...PEN} />
          </g>
          <path className="im-p-slash" pathLength={1} d={SLASH} {...PEN} />
        </>
      )
    }

    case 'camera-off': {
      const mId = `${uid}-cam`
      return (
        <>
          <defs>
            <mask id={mId}>
              <rect x="-2" y="-2" width="28" height="28" fill="white" />
              <path className="im-p-slash-mask" pathLength={1} d={SLASH} stroke="black" strokeWidth="4.2" strokeLinecap="round" fill="none" />
            </mask>
          </defs>
          <g className="im-p-cam" mask={`url(#${mId})`}>
            <path data-ic="body" d="M2.25 9A2.25 2.25 0 0 1 4.5 6.75H7.5L9 3.75H15L16.5 6.75H19.5A2.25 2.25 0 0 1 21.75 9V18A2.25 2.25 0 0 1 19.5 20.25H4.5A2.25 2.25 0 0 1 2.25 18Z" {...PEN} />
            <path className="im-p-cam-lens" data-ic="cut" d="M8.5 13.25A3.5 3.5 0 1 0 15.5 13.25A3.5 3.5 0 1 0 8.5 13.25Z" {...PEN} />
          </g>
          <path className="im-p-slash" pathLength={1} d={SLASH} {...PEN} />
        </>
      )
    }

    case 'chevron-flip':
      return (
        <g className="im-p-chev">
          <path d="M5.5 9L12 15.5L18.5 9" {...PEN} />
        </g>
      )

    case 'send-flow':
      return (
        <>
          <g className="im-p-send-plane">
            <path data-ic="body" d="M21 3L3 9.75L10.5 13.5L14.25 21Z" {...PEN} />
            <path data-ic="cut" d="M21 3L10.5 13.5" {...PEN} />
          </g>
          <g className="im-p-send-spin">
            <path d="M12 3.25A8.75 8.75 0 1 1 3.75 9" {...PEN} />
          </g>
          <path className="im-p-check" pathLength={1} d={CHECK_D} {...PEN} />
        </>
      )

    case 'wifi-off': {
      const mId = `${uid}-wifi`
      return (
        <>
          <defs>
            <mask id={mId}>
              <rect x="-2" y="-2" width="28" height="28" fill="white" />
              <path className="im-p-slash-mask" pathLength={1} d={SLASH} stroke="black" strokeWidth="4.2" strokeLinecap="round" fill="none" />
            </mask>
          </defs>
          <g className="im-p-wifi" mask={`url(#${mId})`}>
            <path className="im-p-w3" d="M2.25 8.25A14 14 0 0 1 21.75 8.25" {...PEN} />
            <path className="im-p-w2" d="M5.5 12A9.25 9.25 0 0 1 18.5 12" {...PEN} />
            <path className="im-p-w1" d="M9 15.5A4.5 4.5 0 0 1 15 15.5" {...PEN} />
            <path d="M10.5 18.5A1.5 1.5 0 1 0 13.5 18.5A1.5 1.5 0 1 0 10.5 18.5Z" fill="currentColor" stroke="none" />
          </g>
          <path className="im-p-slash" pathLength={1} d={SLASH} {...PEN} />
        </>
      )
    }

    case 'thumb-fill':
      return (
        <>
          <g className="im-p-sparks im-p-sparks-thumb" fill="none">
            <path d="M14.5 1.75L16.25 3.75M19.25 4.75L21.5 3.75" {...PEN} />
          </g>
          <g className="im-p-thumb">
            <path className="im-p-fill-base" data-ic="body" d={THUMB_D} {...PEN} />
            <path className="im-p-fill-solid" d={THUMB_D} stroke="none" />
            <path className="im-p-thumb-cuff" data-ic="cut" d="M7.5 10.5V20.25" {...PEN} />
          </g>
        </>
      )

    case 'bookmark-fill': {
      const clipId = `${uid}-bm`
      return (
        <>
          <defs>
            <clipPath id={clipId}>
              <rect className="im-p-bm-rect" x="4" y="2" width="16" height="20" />
            </clipPath>
          </defs>
          <g className="im-p-bm">
            <path className="im-p-fill-base" data-ic="body" d={BOOKMARK_D} {...PEN} />
            <path className="im-p-fill-solid" d={BOOKMARK_D} clipPath={`url(#${clipId})`} stroke="none" />
          </g>
        </>
      )
    }

    case 'pin-off': {
      const mId = `${uid}-pin`
      return (
        <>
          <defs>
            <mask id={mId}>
              <rect x="-2" y="-2" width="28" height="28" fill="white" />
              <path className="im-p-slash-mask" pathLength={1} d="M3.5 3.5L20.5 20.5" stroke="black" strokeWidth="4.2" strokeLinecap="round" fill="none" />
            </mask>
          </defs>
          <g className="im-p-pin" mask={`url(#${mId})`}>
            <path data-ic="body" d="M9.25 3H14.75V9.5L18.5 13.25V15H5.5V13.25L9.25 9.5Z" {...PEN} />
            <path d="M7.25 3H16.75M12 15V21" {...PEN} />
          </g>
          <path className="im-p-slash" pathLength={1} d="M3.5 3.5L20.5 20.5" {...PEN} />
        </>
      )
    }

    case 'expand-shrink':
      return (
        <>
          <g className="im-p-exp-ur">
            <path d="M14.25 3.75H20.25V9.75M20 4L13.75 10.25" {...PEN} />
          </g>
          <g className="im-p-exp-dl">
            <path d="M9.75 20.25H3.75V14.25M4 20L10.25 13.75" {...PEN} />
          </g>
        </>
      )

    case 'volume-off':
      return (
        <>
          <path className="im-p-vol-cone" data-ic="body" d="M2.75 9H6.5L11.75 4.5V19.5L6.5 15H2.75Z" {...PEN} />
          <path className="im-p-vol-w1" d="M15.25 8.5A5 5 0 0 1 15.25 15.5" {...PEN} />
          <path className="im-p-vol-w2" d="M18 5.5A9.25 9.25 0 0 1 18 18.5" {...PEN} />
          <path className="im-p-vol-x1" pathLength={1} d="M15.5 9.25L21 14.75" {...PEN} />
          <path className="im-p-vol-x2" pathLength={1} d="M21 9.25L15.5 14.75" {...PEN} />
        </>
      )

    case 'filter-off':
      return (
        <>
          <path className="im-p-filter" data-ic="body" d="M3 4.25H21L14.25 12.25V17.75L9.75 20V12.25Z" {...PEN} />
          <g className="im-p-filter-x">
            <path d="M15.25 14.75L20.75 20.25M20.75 14.75L15.25 20.25" {...PEN} />
          </g>
        </>
      )

    case 'save-saved':
      return (
        <>
          <g className="im-p-save">
            <path data-ic="body" d={SAVE_BODY} {...PEN} />
            <path data-ic="cut" d="M7.5 3V8.25H14.5V3" {...PEN} />
            <path className="im-p-save-tray" data-ic="cut" d="M6.75 21V13.5H17.25V21" {...PEN} />
            <path className="im-p-save-tick" pathLength={1} d="M8.5 16L11 18.5L15.75 13.5" {...PEN} />
          </g>
        </>
      )

    case 'cart-full':
      return (
        <>
          <g className="im-p-cart">
            <g className="im-p-cart-parcel">
              <path d="M10.5 2H17.25A1.25 1.25 0 0 1 18.5 3.25V7.25H9.25V3.25A1.25 1.25 0 0 1 10.5 2Z" stroke="currentColor" strokeWidth={1.35} vectorEffect="non-scaling-stroke" />
              <path d="M12.5 2V5.25H15.25V2" stroke="currentColor" strokeWidth={1.2} vectorEffect="non-scaling-stroke" fill="none" />
            </g>
            <path data-ic="body" d="M6.75 7.25H21.25L19.25 14.75H8.25Z" {...PEN} />
            <path d="M2.75 3.5H6L6.75 7.25" {...PEN} />
            <path d="M8 19A1.75 1.75 0 1 0 11.5 19A1.75 1.75 0 1 0 8 19ZM16 19A1.75 1.75 0 1 0 19.5 19A1.75 1.75 0 1 0 16 19Z" fill="currentColor" stroke="none" />
          </g>
        </>
      )

    case 'live-off': {
      const mId = `${uid}-live`
      return (
        <>
          <defs>
            <mask id={mId}>
              <rect x="-2" y="-2" width="28" height="28" fill="white" />
              <path className="im-p-slash-mask" pathLength={1} d={SLASH} stroke="black" strokeWidth="4.2" strokeLinecap="round" fill="none" />
            </mask>
          </defs>
          <g className="im-p-live" mask={`url(#${mId})`}>
            <path className="im-p-lw2" d="M5 5A10 10 0 0 0 5 19M19 5A10 10 0 0 1 19 19" {...PEN} />
            <path className="im-p-lw1" d="M8 8A5.75 5.75 0 0 0 8 16M16 8A5.75 5.75 0 0 1 16 16" {...PEN} />
            <path className="im-p-live-dot" d="M10 12A2 2 0 1 0 14 12A2 2 0 1 0 10 12Z" stroke="none" />
          </g>
          <path className="im-p-slash" pathLength={1} d={SLASH} {...PEN} />
        </>
      )
    }

    default: {
      const a = TURN_GLYPHS[from]
      const b = TURN_GLYPHS[to]
      return (
        <>
          <g className="im-p-swap-from">{renderParts(a, 'f')}</g>
          <g className="im-p-swap-to">{renderParts(b, 't')}</g>
        </>
      )
    }
  }
}

/** Morphs cleanly between two icon states (or idle -> busy -> done for sending). */
export function TurnIcon({
  from,
  to,
  on = false,
  stage,
  size = 20,
  label,
  tone = 'auto',
  still = false,
  className,
  style,
}: TurnIconProps): ReactElement {
  const uid = useId()
  const f = resolveGlyphName(from)
  const t = resolveGlyphName(to)
  const pair = pairIdOf(f, t)
  const stateKey: TurnStage = stage ?? (on ? 'done' : 'idle')

  const [anim, setAnim] = useState<{ prev: TurnStage; moved: boolean }>({ prev: stateKey, moved: false })
  if (anim.prev !== stateKey) {
    setAnim({ prev: stateKey, moved: true })
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ? `im-turn ${className}` : 'im-turn'}
      data-pair={pair}
      data-on={stateKey === 'done' ? 'true' : 'false'}
      data-stage={stateKey}
      data-tone={tone}
      data-still={still ? 'true' : undefined}
      data-moved={anim.moved && !still ? 'true' : undefined}
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
      style={style}
    >
      {drawPair(pair, f, t, uid)}
    </svg>
  )
}
