// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { livelyEn, livelyVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(livelyVi, livelyEn)
export type BosKey = Parameters<typeof bosT>[0]
