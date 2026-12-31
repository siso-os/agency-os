// origin: siso build
// Shared types for reusable grounds, covers, and living shader backdrops.
import type { CSSProperties } from 'react'

export const LIVING_GROUNDS = [
  'silk',
  'aurora',
  'ink-water',
  'dawn-hills',
  'contours',
  'window-light',
  'dot-field',
  'sand-ripples',
  'caldera',
  'dusk-tide',
] as const

export const DRAWN_GROUNDS = [
  'layered-hills',
  'topo-map',
  'terrazzo',
  'woven-cloth',
  'paper-waves',
  'dusk-city',
  'plus-fade',
  'soft-leaves',
  'street-map',
  'arcs',
] as const

export const COVER_GROUNDS = [
  'cover-archway',
  'cover-folio',
  'cover-monolith',
  'cover-horizon',
  'cover-blueprint',
  'cover-bookmark',
  'cover-canopy',
  'cover-ribbon',
] as const

export const GROUND_NAMES = [
  ...LIVING_GROUNDS,
  ...DRAWN_GROUNDS,
  ...COVER_GROUNDS,
] as const

export type LivingGroundName = (typeof LIVING_GROUNDS)[number]
export type DrawnGroundName = (typeof DRAWN_GROUNDS)[number]
export type CoverGroundName = (typeof COVER_GROUNDS)[number]
export type GroundName = (typeof GROUND_NAMES)[number]

export type GroundKind = 'living' | 'drawn' | 'cover'
/** Which foreground colour holds at least 4.5:1 contrast over the ground. */
export type GroundText = 'ink' | 'white'

export interface GroundMeta {
  name: GroundName
  label: string
  /** The same name in Vietnamese. */
  vi: string
  kind: GroundKind
  /** Foreground text colour guaranteed to stay readable at 4.5:1+. */
  text: GroundText
  /** Old bos/src/backdrops/drawn-grounds.tsx names replaced by this entry. */
  replaces: readonly string[]
  /** Suggested workspace page and slot where the ground belongs. */
  place: string
  /** Short character note. */
  note: string
}

export interface GroundProps {
  name: GroundName
  /** Pause living motion and render a single settled frame. */
  still?: boolean
  /** Only its quiet stand-in, without a canvas: for a list of many small ones. */
  flat?: boolean
  /** Dial back contrast and texture so dense text sits effortlessly on top. */
  quiet?: boolean
  className?: string
  style?: CSSProperties
}

export interface ShaderPalette {
  surface: [number, number, number]
  canvas: [number, number, number]
  sunken: [number, number, number]
  action: [number, number, number]
  actionSoft: [number, number, number]
  actionDeep: [number, number, number]
  ink: [number, number, number]
  muted: [number, number, number]
  line: [number, number, number]
  gold: [number, number, number]
  isDark: number
}
