// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { analyticsEn, analyticsVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(analyticsVi, analyticsEn)
export type BosKey = Parameters<typeof bosT>[0]
