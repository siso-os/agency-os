// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { boardsEn, boardsVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(boardsVi, boardsEn)
export type BosKey = Parameters<typeof bosT>[0]
