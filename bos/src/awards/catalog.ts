// origin: siso build
// Complete catalog of the forty universal business awards, keyed by award name.
import { RELIEFS_A } from './reliefs-a.ts'
import { RELIEFS_B } from './reliefs-b.ts'
import type { AwardName, AwardSpec } from './types.ts'

export const AWARD_LIST: readonly AwardSpec[] = [...RELIEFS_A, ...RELIEFS_B]

export const AWARD_NAMES: readonly AwardName[] = AWARD_LIST.map((a) => a.name)

export const AWARDS: Record<AwardName, AwardSpec> = Object.fromEntries(
  AWARD_LIST.map((spec) => [spec.name, spec]),
) as Record<AwardName, AwardSpec>

export const isAwardName = (name: string): name is AwardName => Object.hasOwn(AWARDS, name)
