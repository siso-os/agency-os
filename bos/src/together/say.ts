// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { togetherEn, togetherVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(togetherVi, togetherEn)
export type BosKey = Parameters<typeof bosT>[0]
