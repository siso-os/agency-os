// origin: siso build. Deterministic quiet grounds for campaigns, posts, letters and adverts that have no photo yet.
import type { GroundName } from '@siso-blocks/bos/grounds'

export type CoverKind = 'campaign' | 'post' | 'letter' | 'advert'

const POOLS: Record<CoverKind, readonly GroundName[]> = {
  campaign: ['cover-horizon', 'cover-ribbon', 'dawn-hills', 'layered-hills'],
  post: ['silk', 'paper-waves', 'woven-cloth', 'soft-leaves', 'arcs', 'window-light'],
  letter: ['cover-folio', 'cover-bookmark', 'ink-water', 'window-light'],
  advert: ['cover-ribbon', 'cover-horizon', 'arcs', 'contours', 'plus-fade', 'dot-field'],
}

export const PICK_GROUNDS: readonly { name: GroundName; en: string; vi: string }[] = [
  { name: 'silk', en: 'Silk', vi: 'Lụa' },
  { name: 'paper-waves', en: 'Paper waves', vi: 'Sóng giấy' },
  { name: 'woven-cloth', en: 'Woven cloth', vi: 'Vải dệt' },
  { name: 'soft-leaves', en: 'Leaves', vi: 'Lá mềm' },
  { name: 'arcs', en: 'Arcs', vi: 'Cung tròn' },
  { name: 'cover-horizon', en: 'Horizon', vi: 'Chân trời' },
  { name: 'cover-ribbon', en: 'Ribbon', vi: 'Dải ruy-băng' },
  { name: 'cover-folio', en: 'Folio', vi: 'Tờ gấp' },
]

function hash(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return h >>> 0
}

export function groundFor(kind: CoverKind, id: string): GroundName {
  const pool = POOLS[kind]
  return pool[hash(`${kind}:${id}`) % pool.length]!
}
