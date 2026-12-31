// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { handoverEn, handoverVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(handoverVi, handoverEn)
export type BosKey = Parameters<typeof bosT>[0]
