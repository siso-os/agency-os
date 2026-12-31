// origin: siso build
// Shared types for the Agency OS awards family: medals, cards, progression badges, quest bars and shelves.
import type { HTMLAttributes } from 'react'

export type AwardTier = 'bronze' | 'silver' | 'gold' | 'house'

export type AwardShapeKind =
  | 'disc'
  | 'seal'
  | 'shield'
  | 'hex'
  | 'octagon'
  | 'rosette'
  | 'crest'
  | 'diamond'

export type AwardMounting = 'none' | 'ribbon' | 'banner' | 'wings'

export type AwardName =
  | 'first-sale'
  | 'ten-sales-day'
  | 'no-return-month'
  | 'answered-hour'
  | 'clean-week'
  | 'exact-stock'
  | 'perfect-shift'
  | 'early-bird'
  | 'night-watch'
  | 'five-stars'
  | 'returning-customer'
  | 'team-player'
  | 'taught-somebody'
  | 'inbox-zero'
  | 'hundred-deliveries'
  | 'first-show'
  | 'longest-show'
  | 'hit-goal'
  | 'talent-signed'
  | 'shared-script'
  | 'first-review'
  | 'zero-waste'
  | 'fastest-close'
  | 'big-ticket'
  | 'steady-hand'
  | 'first-hire'
  | 'saved-the-day'
  | 'sharp-eye'
  | 'clean-books'
  | 'on-budget'
  | 'paid-in-full'
  | 'hundred-orders'
  | 'thousand-customers'
  | 'founding-member'
  | 'opened-branch'
  | 'launched-product'
  | 'top-month'
  | 'mentor-five'
  | 'weekend-hero'
  | 'calm-crisis'

/** Visual ink role inside a sculpted 48x48 relief drawing. */
export type RelTone =
  | 'main'
  | 'soft'
  | 'deep'
  | 'accent'
  | 'cut'
  | 'line'
  | 'line-soft'
  | 'line-deep'
  | 'line-accent'
  | 'fine'

export interface RelPart {
  readonly t: RelTone
  readonly d: string
  /** Stroke width for line/cut/fine tones (defaults by tone). */
  readonly w?: number
  /** Hidden automatically at small sizes (<= 32 px) so the silhouette stays crisp. */
  readonly detail?: boolean
  /** Optional fill rule when a path contains an interior cutout. */
  readonly rule?: 'evenodd' | 'nonzero'
}

export interface AwardSpec {
  readonly name: AwardName
  readonly shape: AwardShapeKind
  readonly mounting: AwardMounting
  readonly defaultTier: AwardTier
  /** Slight vertical shift inside the medal field to visually centre the relief. */
  readonly lift?: number
  /** Relative scale factor inside the enamel field (default 1). */
  readonly scale?: number
  /** Optional short numeral stamped inside the relief ("10", "100"). */
  readonly stamp?: {
    readonly text: string
    readonly x: number
    readonly y: number
    readonly size: number
    readonly tone?: 'main' | 'deep' | 'accent'
  }
  readonly parts: readonly RelPart[]
}

export interface AwardProps extends Omit<HTMLAttributes<SVGSVGElement>, 'children'> {
  name: AwardName
  tier?: AwardTier
  /** 0 to 1 progress shown as a ring when locked (or subtle trim ring when set). */
  progress?: number
  locked?: boolean
  /** Pixel width and height (default 96). Crisp down to 24 px. */
  size?: number
  /** Accessible name for screen readers. Omit when decorative or captioned beside it. */
  label?: string
  /** Override the medal's natural ribbon/banner/wings mounting. */
  ribbon?: boolean
  /** Enables a gentle light sweep on hover. */
  sheen?: boolean
}

export interface AwardCardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  name: AwardName
  title: string
  tier?: AwardTier
  /** What the award was earned for (shown on back; short summary optionally under title). */
  description?: string
  /** Short line on the front beneath the title. */
  subtitle?: string
  /** Formatted date string for when it was earned (back face). */
  earnedAt?: string
  /** Person or team who granted it (back face). */
  awardedBy?: string
  /** Optional edition or serial string (back face). */
  serial?: string
  /** 0 to 1 progress when locked. */
  progress?: number
  locked?: boolean
  /** Optional caption next to progress bar when locked. */
  progressLabel?: string
  /** Plays the under-2s won celebration sequence. */
  won?: boolean
  /** Change to replay the won sequence. */
  wonKey?: string | number
  /** Controlled flip state. */
  flipped?: boolean
  onFlipChange?: (flipped: boolean) => void
  /** Disables click-to-flip if desired. */
  flippable?: boolean
  /** Label hints for the flip controls. */
  flipFrontLabel?: string
  flipBackLabel?: string
  earnedByLabel?: string
  earnedOnLabel?: string
  reasonLabel?: string
  /** Size of the medal inside the card (default 132). */
  medalSize?: number
}

export type PrizeKind = 'coin' | 'gem' | 'chest' | 'medal' | 'star' | 'crown'

export interface QuestStop {
  /** Step index (1-based) where this prize sits. Defaults to position in array. */
  at?: number
  label?: string
  prize?: PrizeKind
  tier?: AwardTier
  /** Explicit override if caller wants to mark a stop claimed/reached. */
  reached?: boolean
}

export interface QuestBarProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** Total step count OR explicit stops with prize metadata. */
  steps: number | readonly QuestStop[]
  /** Number of completed steps. */
  done: number
  /** Accessible description of progress. */
  label?: string
  /** Compact mode hides stop captions. */
  compact?: boolean
  /** Default prize kind for numeric steps. */
  prize?: PrizeKind
}

export interface AwardWallItem {
  id: string
  name: AwardName
  title: string
  tier: AwardTier
  description?: string
  earnedAt?: string
  awardedBy?: string
  serial?: string
  locked?: boolean
  progress?: number
  progressLabel?: string
}

export interface AwardWallProps extends Omit<HTMLAttributes<HTMLElement>, 'children' | 'onSelect'> {
  items: readonly AwardWallItem[]
  title?: string
  subtitle?: string
  /** Show filter chips (All / Earned / Locked / Tiers). */
  showFilters?: boolean
  /** Medals per shelf row on desktop (default 4). */
  columns?: number
  /** Size of medals standing on the shelf (default 84). */
  medalSize?: number
  /** Empty state message when `items` is empty. */
  emptyLabel?: string
  /** Called when a user clicks an award on the shelf. */
  onSelect?: (item: AwardWallItem) => void
  /** Clicking a medal opens an inline interactive AwardCard preview. */
  preview?: boolean
}
