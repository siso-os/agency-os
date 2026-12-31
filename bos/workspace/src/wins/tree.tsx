// origin: siso build. How long somebody is here, as one tree: an acorn after two weeks, a swing in it after three months, a whole village
// in its branches after five years. Small it is a round window on the tree, with a ring for how far along the way to it somebody is.
import type { CSSProperties } from 'react'
import { CARD_PICTURES, type CardPicture } from '@siso-blocks/bos/cards'
import type { Rung } from '../base/model.ts'
import { longOf } from './road.ts'

/** Shorter than this many days; the picture; how close the window stands, and where it looks. */
const GROWS: readonly (readonly [number, CardPicture, number, string])[] = [
  [25, 'road-two-weeks', 2.3, '50% 78%'], [55, 'road-one-month', 2, '60% 86%'], [85, 'road-two-months', 1.7, '50% 70%'], [175, 'road-three-months', 1.35, '50% 72%'], [360, 'road-six-months', 1.16, '50% 60%'],
  [720, 'road-one-year', 1.16, '50% 60%'], [1090, 'road-two-years', 1.16, '50% 60%'], [1800, 'road-three-years', 1.16, '50% 60%'], [Infinity, 'road-five-years', 1.16, '50% 60%'],
]
const grownBy = (step: Pick<Rung, 'days' | 'months'>) => GROWS.find(([days]) => longOf(step) < days)!
export const treeOf = (step: Pick<Rung, 'days' | 'months'>): CardPicture => grownBy(step)[1]

/** `ahead`: not there yet. `share`: how far along the way to it, 0 to 1. */
export function Tree({ step, size, ahead, share }: { step: Pick<Rung, 'days' | 'months'>; size: number; ahead?: boolean; share?: number }) {
  const [, name, near, at] = grownBy(step)
  return <span className="ws-grown" aria-hidden="true" data-ahead={ahead || undefined} style={{ '--tree': `${size}px`, '--near': near, '--at': at, '--share': share ?? 0 } as CSSProperties}><i><img src={CARD_PICTURES[name].scene} alt="" loading="lazy" decoding="async" draggable={false} /></i></span>
}
