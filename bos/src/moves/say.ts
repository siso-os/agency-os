// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { movesEn, movesVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(movesVi, movesEn)
export type BosKey = Parameters<typeof bosT>[0]
