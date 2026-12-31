// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { gameEn, gameVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(gameVi, gameEn)
export type BosKey = Parameters<typeof bosT>[0]
