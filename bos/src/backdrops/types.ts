// origin: siso build. Shared types and catalogue of drawn grounds for bos/src/backdrops.
export const DRAWN_GROUNDS = [
  'contour',
  'mesh',
  'weave',
  'blinds',
  'dunes',
  'tide-dots',
  'blocks',
  'rain',
  'folds',
  'stars',
  'terrazzo',
  'ripples',
  'grain',
  'dusk-city',
  'ledger',
  'waves',
  'arch',
  'grid-dot',
] as const

export type DrawnGroundName = (typeof DRAWN_GROUNDS)[number]

/** Quiet subset suitable behind an empty page or a printed cover. */
export const QUIET_GROUNDS = [
  'contour',
  'ledger',
  'grid-dot',
  'weave',
  'folds',
  'arch',
  'grain',
  'ripples',
] as const

export type QuietGroundName = (typeof QUIET_GROUNDS)[number]

export type BackdropSide = 'light' | 'dark'

/** How strong the ground is: `paper` is the page's own white, `wash` a tint of the look's colour, `deep` that colour at night. */
export type BackdropTone = 'paper' | 'wash' | 'deep'
export const BACKDROP_TONES: readonly BackdropTone[] = ['paper', 'wash', 'deep']

/** Where the words stand, so the drawing keeps out of their way: along the start edge, or in the middle. */
export type BackdropQuiet = 'start' | 'center'

export interface BackdropCommon {
  /** How strong a drawn or plain ground is (default `paper`). A picture brings its own colour and ignores this. */
  tone?: BackdropTone
  /** Darkening/lightening veil strength from 0 (none) to 1 (solid). */
  dim?: number
  /** Gaussian blur on the ground in px (0 to 24). */
  blur?: number
  /** Subtle ambient motion when the OS allows motion. */
  moving?: boolean
}

export type BackdropValue = (
  | { kind: 'drawn'; name: DrawnGroundName }
  | { kind: 'picture'; url: string; focus?: [number, number]; side?: BackdropSide; alt?: string }
  | { kind: 'plain' }
) & BackdropCommon

export interface GroundSpec {
  name: DrawnGroundName
  /** Whether the ground uses a lightweight 2D canvas loop when moving. */
  canvas?: boolean
  /** Preferred quiet character for grouping or print covers. */
  quiet?: boolean
}

export const GROUND_SPECS: Record<DrawnGroundName, GroundSpec> = {
  contour: { name: 'contour', quiet: true },
  mesh: { name: 'mesh' },
  weave: { name: 'weave', quiet: true },
  blinds: { name: 'blinds' },
  dunes: { name: 'dunes' },
  'tide-dots': { name: 'tide-dots', canvas: true },
  blocks: { name: 'blocks' },
  rain: { name: 'rain', canvas: true },
  folds: { name: 'folds', quiet: true },
  stars: { name: 'stars' },
  terrazzo: { name: 'terrazzo' },
  ripples: { name: 'ripples', quiet: true },
  grain: { name: 'grain', quiet: true },
  'dusk-city': { name: 'dusk-city' },
  ledger: { name: 'ledger', quiet: true },
  waves: { name: 'waves' },
  arch: { name: 'arch', quiet: true },
  'grid-dot': { name: 'grid-dot', quiet: true },
}

export const isDrawnGround = (value: string): value is DrawnGroundName =>
  (DRAWN_GROUNDS as readonly string[]).includes(value)

export const clamp = (value: number, min: number, max: number): number =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min

export const clampFocus = (focus?: [number, number]): [number, number] =>
  focus ? [clamp(focus[0], 0, 1), clamp(focus[1], 0, 1)] : [0.5, 0.5]
