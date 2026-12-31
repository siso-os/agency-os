// origin: siso build. Automatic backdrop choice by trade, time of day, look and person.
// Same person + trade + time bucket always resolves to the same backdrop every day.
import { useMemo } from 'react'
import type { Look } from '../frame/looks.ts'
import { GROUNDS } from '../pictures/index.ts'
import type { BackdropTone, BackdropValue, DrawnGroundName } from './types.ts'

export type TradeKey =
  | 'kitchen'
  | 'law'
  | 'yard'
  | 'studio'
  | 'clinic'
  | 'retail'
  | 'office'
  | 'field'

export type DayPart = 'morning' | 'midday' | 'evening' | 'night'

export interface TradeProfile {
  /** Ordered candidates: morning/midday lean toward the front, evening/night toward the back. */
  grounds: readonly [DrawnGroundName, DrawnGroundName, DrawnGroundName, DrawnGroundName]
  /** The kit's own pictures that suit the trade: one for the day, one for the evening. */
  pictures: readonly [string, string]
  /** Whether calm motion suits the trade by default. */
  moving: boolean
}

/** One place to edit trade-to-backdrop choices. */
export const TRADES: Record<TradeKey, TradeProfile> = {
  kitchen: {
    grounds: ['weave', 'terrazzo', 'dunes', 'blinds'],
    pictures: ['kitchen pass', 'terrazzo and brass'],
    moving: false,
  },
  law: {
    grounds: ['ledger', 'arch', 'folds', 'contour'],
    pictures: ['law library', 'folded cloth'],
    moving: false,
  },
  yard: {
    grounds: ['blocks', 'grid-dot', 'contour', 'dusk-city'],
    pictures: ['parts shelf', 'print workshop'],
    moving: false,
  },
  studio: {
    grounds: ['waves', 'mesh', 'folds', 'arch'],
    pictures: ['sound studio', 'folded cloth'],
    moving: true,
  },
  clinic: {
    grounds: ['ripples', 'tide-dots', 'grain', 'dunes'],
    pictures: ['plant nursery', 'harbour'],
    moving: true,
  },
  retail: {
    grounds: ['terrazzo', 'blinds', 'weave', 'waves'],
    pictures: ['terrazzo and brass', 'folded cloth'],
    moving: false,
  },
  office: {
    grounds: ['contour', 'grid-dot', 'mesh', 'stars'],
    pictures: ['harbour', 'rainy city'],
    moving: false,
  },
  field: {
    grounds: ['dunes', 'contour', 'grain', 'rain'],
    pictures: ['fields and river', 'mountain road'],
    moving: true,
  },
}

const TRADE_ALIASES: Record<string, TradeKey> = {
  restaurant: 'kitchen',
  cafe: 'kitchen',
  bakery: 'kitchen',
  food: 'kitchen',
  kitchen: 'kitchen',
  law: 'law',
  legal: 'law',
  accounting: 'law',
  finance: 'law',
  yard: 'yard',
  parts: 'yard',
  warehouse: 'yard',
  rental: 'yard',
  rentals: 'yard',
  workshop: 'yard',
  logistics: 'yard',
  studio: 'studio',
  design: 'studio',
  media: 'studio',
  agency: 'studio',
  architecture: 'studio',
  clinic: 'clinic',
  health: 'clinic',
  dental: 'clinic',
  wellness: 'clinic',
  spa: 'clinic',
  retail: 'retail',
  shop: 'retail',
  store: 'retail',
  boutique: 'retail',
  office: 'office',
  software: 'office',
  saas: 'office',
  team: 'office',
  field: 'field',
  farm: 'field',
  outdoor: 'field',
  travel: 'field',
  music: 'studio',
  creators: 'studio',
  youtube: 'studio',
  recruiting: 'office',
  staffing: 'office',
  distribution: 'yard',
  hotel: 'retail',
  salon: 'retail',
  construction: 'yard',
}

export interface AutoBackdropInput {
  /** Business trade (e.g. 'kitchen', 'law', 'yard', 'studio', or free synonym like 'cafe'). */
  trade?: string
  /** Current kit look (e.g. 'harbour', 'claret', 'moss', 'ink'). */
  look?: Look | string
  /** Current date/time or ISO string; only the hour of day is used so the choice holds steady every day. */
  now?: Date | string | number
  /** What to choose from: drawings (default), the kit's own pictures, or a picture morning and evening with drawings between. */
  from?: 'drawn' | 'pictures' | 'both'
  /** Holds one strength all day instead of following the time. */
  tone?: BackdropTone
  /** Stable person identifier (id or email) so two people in one shop get distinct grounds. */
  person?: string
}

/** FNV-1a 32-bit string hash for deterministic, stable picks. */
function hashString(input: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

export function resolveTrade(trade?: string): TradeKey {
  if (!trade) return 'office'
  const key = trade.trim().toLowerCase()
  // "law-firms" and "Aviation parts" name their trade in one of their words.
  return TRADE_ALIASES[key] ?? key.split(/[^a-z]+/).map((word) => TRADE_ALIASES[word]).find(Boolean) ?? 'office'
}

export function dayPartOf(now?: Date | string | number): DayPart {
  const date = now == null ? new Date() : now instanceof Date ? now : new Date(now)
  const hour = Number.isNaN(date.getTime()) ? 10 : date.getHours()
  if (hour >= 5 && hour < 11) return 'morning'
  if (hour >= 11 && hour < 17) return 'midday'
  if (hour >= 17 && hour < 21) return 'evening'
  return 'night'
}

const DAY_OFFSET: Record<DayPart, number> = {
  morning: 0,
  midday: 1,
  evening: 2,
  night: 3,
}

/** The page follows the day: a wash of colour while people work, the same colour at night once they are nearly done. */
const DAY_TONE: Record<DayPart, BackdropTone> = {
  morning: 'wash',
  midday: 'wash',
  evening: 'deep',
  night: 'deep',
}

/**
 * Pure function returning a well-matched BackdropValue when a person has not picked one.
 * Depends only on trade, time-of-day bucket and person — never on the calendar date. The look colours it by itself.
 */
export function autoBackdrop({ trade, now, person, from = 'drawn', tone }: AutoBackdropInput = {}): BackdropValue {
  const tradeKey = resolveTrade(trade)
  const profile = TRADES[tradeKey]
  const part = dayPartOf(now)
  const personHash = person ? hashString(`${tradeKey}:${person}`) : 0

  // Night leans cleanly toward calmer atmospheric grounds when available.
  const index = (personHash + DAY_OFFSET[part]) % profile.grounds.length
  const picked = part === 'night' && tradeKey === 'office'
    ? (personHash % 2 === 0 ? 'stars' : 'dusk-city')
    : profile.grounds[index]!

  const late = part === 'evening' || part === 'night'
  if (from === 'pictures' || (from === 'both' && part !== 'midday')) {
    const picture = GROUNDS.find((ground) => ground.name === profile.pictures[late ? 1 : 0])
    if (picture) return { kind: 'picture', url: picture.url, side: picture.side, dim: 0, blur: 0 }
  }

  return {
    kind: 'drawn',
    name: picked,
    tone: tone ?? DAY_TONE[part],
    dim: 0,
    blur: 0,
    moving: profile.moving && part !== 'night',
  }
}

const HOUR_OF: Record<DayPart, string> = {
  morning: '2026-01-01T08:00:00',
  midday: '2026-01-01T14:00:00',
  evening: '2026-01-01T19:00:00',
  night: '2026-01-01T23:00:00',
}

/** React hook wrapper around `autoBackdrop`. */
export function useAutoBackdrop(input: AutoBackdropInput = {}): BackdropValue {
  const { trade, now, person, from, tone } = input
  const part = dayPartOf(now)
  return useMemo(() => autoBackdrop({ trade, now: HOUR_OF[part], person, from, tone }), [trade, part, person, from, tone])
}
