import type { Rival } from '../base/model.ts'

const DAY = 86400000
export const defaults = { lower: 5, higher: 5, widen: 5, sources: 2, quiet: 7, age: 7, outlier: 50 }
export type Limits = typeof defaults
export const bounds: Record<keyof Limits, [number,number]> = {
  lower: [1,100], higher: [1,100], widen: [1,100], sources: [1,100], quiet: [0,365], age: [1,365], outlier: [10,90],
}
export function goodLimits(values: Limits) {
  return !!values && (Object.keys(bounds) as (keyof Limits)[]).every(key => {
    const [lo,hi] = bounds[key]
    return Number.isInteger(values[key]) && values[key] >= lo && values[key] <= hi
  })
}

export type Zone = 'lower' | 'higher' | 'level' | 'stale'
export interface Alert { kind: Exclude<Zone,'level'>; sent: number; points: number; shop: string }
export interface PositionState {
  at: number; since: number; zone: Zone; points: number
  /** Last delivery, per direction, survives a return to normal. */
  sent: Partial<Record<Alert['kind'],Alert>>
}

export function transition(previous: PositionState | undefined, now: number, ours: number, checked: number,
  market: { low: number; sources: number; shop: string }, policy = defaults): PositionState {
  const limits = goodLimits(policy) ? policy : defaults
  const points = Math.round(Math.abs(market.low - ours) * 10000 / ours)
  const zone: Zone = now - checked > limits.age * DAY ? 'stale'
    : market.low < ours && points >= limits.lower * 100 ? 'lower'
    : market.low > ours && market.sources >= limits.sources && points >= limits.higher * 100 ? 'higher' : 'level'
  const changed = previous?.zone !== zone
  const sent = { ...previous?.sent }
  if (zone !== 'level') {
    const last = sent[zone]
    const widened = zone !== 'stale' && !changed && !!last && points - last.points >= limits.widen * 100
    const quiet = last && now - last.sent < limits.quiet * DAY
    // Delivery is an in-app alert on the committed record. First good look establishes the baseline.
    if ((zone === 'stale' && changed) || (previous && zone !== 'stale' && (widened || (changed && !quiet)))) {
      sent[zone] = { kind: zone, sent: now, points: zone === 'stale' ? 0 : points, shop: market.shop }
    }
  }
  return { at: now, since: changed ? now : previous!.since, zone, points, sent }
}

export function newest(rivals: readonly Rival[]) {
  return rivals.reduce<PositionState | undefined>((best, rival) =>
    rival.position && (!best || rival.position.at >= best.at) ? rival.position : best, undefined)
}
