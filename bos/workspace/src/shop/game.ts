// origin: siso build. A small three-pick game inside a furnished room: choose three spots that each have at least two buyable things, up to
// three distinct products per spot, and a round sum that about half of all combinations keep under. Pure: no page, no server, no DOM.
import { minorDigits } from '@siso-blocks/bos'
import { canBuy } from './goods.ts'
import type { Piece, Room, Stood } from './room.ts'

export const GAME_SPOTS = 3
export const GAME_MOST_PER_SPOT = 3
const SHARE: readonly [low: number, high: number] = [0.4, 0.7]
/** Nice multipliers along each order of magnitude, paired with how round each feels (lower is rounder). */
const LADDER: readonly (readonly [m: number, rank: number])[] = [
  [1, 0], [2, 0], [5, 0],
  [3, 1], [4, 1], [6, 1], [8, 1],
  [1.5, 2], [2.5, 2], [7, 2], [9, 2],
  [3.5, 3], [4.5, 3], [7.5, 3],
]

export interface GameSpot { id: string; spot: Stood['spot']; items: Piece[] }
export interface RoomGame {
  /** Sum target in minor units (cents for USD, whole đồng for VND). */
  sum: number
  /** The three spots in play order. */
  spots: readonly [GameSpot, GameSpot, GameSpot]
  /** How many combinations of the offered items exist and how many fit at or under `sum`. */
  totalSets: number
  fitSets: number
  /** Seed used for this game (`${day}:${sceneId}`). */
  seed: string
  day: string
}

/** YYYY-MM-DD in the given time zone (defaults to UTC). */
export function dayString(now: number, zone?: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(now))
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
    const y = get('year'), m = get('month'), d = get('day')
    if (y && m && d) return `${y}-${m}-${d}`
  } catch { /* invalid zone falls back to UTC ISO date */ }
  return new Date(now).toISOString().slice(0, 10)
}

/** Deterministic FNV-1a 32-bit hash -> mulberry32 PRNG in [0, 1). */
export function rngOf(seed: string): () => number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 }
  let state = h >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!] }
  return out
}

const combos = <T>(lists: readonly (readonly T[])[]): T[][] => lists.reduce<T[][]>((acc, list) => acc.flatMap((prev) => list.map((item) => [...prev, item])), [[]])
const sumPrices = (items: readonly Piece[]) => items.reduce((n, one) => n + one.variant.price!, 0)

/** Buyable, priced, distinct products for a spot, sorted lowest price first. */
function shelfOf(stood: Stood): Piece[] {
  const byProduct = new Map<string, Piece>()
  const buyable = stood.could
    .filter((one) => canBuy(one.variant) && typeof one.variant.price === 'number' && one.variant.price > 0)
    .sort((a, b) => a.variant.price! - b.variant.price!)
  for (const one of buyable) if (!byProduct.has(one.product.id)) byProduct.set(one.product.id, one)
  return [...byProduct.values()]
}

/** Candidate round sums in minor units strictly between `minMinor` and `maxMinor`, paired with their roundness rank. */
export function roundSums(minMinor: number, maxMinor: number, currency: string): { sum: number; rank: number }[] {
  const unit = 10 ** minorDigits(currency)
  const minMajor = minMinor / unit, maxMajor = maxMinor / unit
  if (!(maxMajor > minMajor)) return []
  const seen = new Map<number, number>()
  const startPow = Math.max(0, Math.floor(Math.log10(Math.max(1, minMajor))) - 1)
  const endPow = Math.max(startPow, Math.ceil(Math.log10(Math.max(1, maxMajor))) + 1)
  for (let k = startPow; k <= endPow; k++) {
    const base = 10 ** k
    for (const [m, rank] of LADDER) {
      const major = Math.round(m * base)
      if (major <= 0) continue
      const sum = major * unit
      if (sum <= minMinor || sum >= maxMinor) continue
      const prev = seen.get(sum)
      if (prev === undefined || rank < prev) seen.set(sum, rank)
    }
  }
  return [...seen.entries()].map(([sum, rank]) => ({ sum, rank })).sort((a, b) => a.sum - b.sum)
}

/** Pick up to 3 items from a sorted spot shelf so low, middle and highest (or dearest that still fits with lows) are offered. */
function pickItems(shelf: readonly Piece[], sum?: number, othersLow = 0): Piece[] {
  if (shelf.length <= GAME_MOST_PER_SPOT) return [...shelf]
  const low = shelf[0]!
  const mid = shelf[Math.floor((shelf.length - 1) / 2)]!
  const fitHigh = sum !== undefined ? [...shelf].reverse().find((one) => one.variant.price! + othersLow <= sum) : undefined
  const high = fitHigh && fitHigh.variant.id !== mid.variant.id && fitHigh.variant.id !== low.variant.id ? fitHigh : shelf[shelf.length - 1]!
  const out = [low]
  if (mid.variant.id !== low.variant.id) out.push(mid)
  if (high.variant.id !== low.variant.id && high.variant.id !== mid.variant.id) out.push(high)
  return out
}

interface Candidate { sum: number; offer: [Piece[], Piece[], Piece[]]; totalSets: number; fitSets: number; inBand: boolean; dist: number; rank: number }

function bestForTriple(shelves: readonly [Piece[], Piece[], Piece[]], currency: string): Candidate | null {
  const initialOffers = shelves.map((s) => pickItems(s)) as [Piece[], Piece[], Piece[]]
  const lows = initialOffers.map((o) => o[0]!.variant.price!)
  const minSum = initialOffers.reduce((n, o) => n + o[0]!.variant.price!, 0)
  const maxSum = shelves.reduce((n, s) => n + s[s.length - 1]!.variant.price!, 0)
  if (minSum >= maxSum) return null
  const sums = roundSums(minSum, maxSum, currency)
  const allFallback = [...new Set([...sums, { sum: Math.round((minSum + maxSum) / 2), rank: 9 }])]
  let best: Candidate | null = null
  for (const { sum, rank } of allFallback) {
    if (rank === 9 && best) break
    const offer = shelves.map((s, i) => {
      const othersLow = lows.reduce((n, p, j) => (j === i ? n : n + p), 0)
      return pickItems(s, sum, othersLow)
    }) as [Piece[], Piece[], Piece[]]
    const all = combos(offer)
    const fitSets = all.filter((set) => sumPrices(set) <= sum).length
    if (fitSets === 0 || fitSets === all.length) continue
    const ratio = fitSets / all.length
    const inBand = ratio >= SHARE[0] && ratio <= SHARE[1]
    const dist = Math.abs(ratio - 0.5)
    const cand: Candidate = { sum, offer, totalSets: all.length, fitSets, inBand, dist, rank }
    if (!best) { best = cand; continue }
    if (cand.inBand !== best.inBand) { if (cand.inBand) best = cand; continue }
    if (Math.abs(cand.dist - best.dist) > 0.001) { if (cand.dist < best.dist) best = cand; continue }
    if (cand.rank !== best.rank) { if (cand.rank < best.rank) best = cand; continue }
    if (cand.sum < best.sum) best = cand
  }
  return best
}

/** Build the room's game for the given day and currency, or null when the room cannot make a fair three-spot game. */
export function gameOf(room: Room | null, currency: string, day: string): RoomGame | null {
  if (!room) return null
  const eligible = room.spots
    .map((stood) => ({ stood, shelf: shelfOf(stood) }))
    .filter((entry) => entry.shelf.length >= 2)
  if (eligible.length < GAME_SPOTS) return null

  const seed = `${day}:${room.scene.id}`
  const rand = rngOf(seed)
  const named = room.scene.game?.spots?.filter(Boolean)
  let pickedTriples: (typeof eligible)[] = []

  if (named && named.length > 0) {
    const byId = new Map(eligible.map((entry) => [entry.stood.spot.id, entry]))
    const unique: typeof eligible = []
    for (const id of named) {
      const entry = byId.get(id)
      if (entry && !unique.includes(entry)) unique.push(entry)
    }
    if (unique.length < GAME_SPOTS) return null
    const chosen = unique.length === GAME_SPOTS ? unique : shuffled(unique, rand).slice(0, GAME_SPOTS)
    pickedTriples = [chosen]
  } else {
    const order = shuffled(eligible, rand)
    // Examine deterministic candidate triples, preferring one with an in-band round sum.
    for (let i = 0; i < order.length - 2 && pickedTriples.length < 12; i++) {
      for (let j = i + 1; j < order.length - 1 && pickedTriples.length < 12; j++) {
        for (let k = j + 1; k < order.length && pickedTriples.length < 12; k++) {
          pickedTriples.push([order[i]!, order[j]!, order[k]!])
        }
      }
    }
  }

  let bestPick: { triple: typeof eligible; cand: Candidate } | null = null
  for (const triple of pickedTriples) {
    const cand = bestForTriple([triple[0]!.shelf, triple[1]!.shelf, triple[2]!.shelf], currency)
    if (!cand) continue
    if (!bestPick) { bestPick = { triple, cand }; if (cand.inBand) break; continue }
    if (cand.inBand && !bestPick.cand.inBand) { bestPick = { triple, cand }; break }
    if (cand.inBand === bestPick.cand.inBand && cand.dist < bestPick.cand.dist) bestPick = { triple, cand }
  }
  if (!bestPick) return null

  const spots = bestPick.triple.map((entry, idx): GameSpot => ({
    id: entry.stood.spot.id,
    spot: entry.stood.spot,
    items: shuffled(bestPick!.cand.offer[idx]!, rand),
  })) as unknown as readonly [GameSpot, GameSpot, GameSpot]

  return { sum: bestPick.cand.sum, spots, totalSets: bestPick.cand.totalSets, fitSets: bestPick.cand.fitSets, seed, day }
}

export const spentOf = (game: RoomGame, picks: Record<string, string>): number =>
  game.spots.reduce((sum, spot) => sum + (spot.items.find((one) => one.variant.id === picks[spot.id])?.variant.price ?? 0), 0)

export const completeOf = (game: RoomGame, picks: Record<string, string>): boolean =>
  game.spots.every((spot) => spot.items.some((one) => one.variant.id === picks[spot.id]))

/** A set that fits at or under `game.sum`, changing as few of the visitor's picks as possible, then closest to the sum. */
export function helpOf(game: RoomGame, picks: Record<string, string>): Record<string, string> {
  const best = combos(game.spots.map((s) => s.items))
    .filter((set) => sumPrices(set) <= game.sum)
    .map((set) => ({
      set,
      changed: set.filter((one, i) => picks[game.spots[i]!.id] !== one.variant.id).length,
      total: sumPrices(set),
    }))
    .sort((a, b) => a.changed - b.changed || b.total - a.total)[0]
  const out: Record<string, string> = {}
  if (best) game.spots.forEach((spot, i) => { out[spot.id] = best.set[i]!.variant.id })
  return out
}
