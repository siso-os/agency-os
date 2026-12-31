// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { stockEn, stockVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(stockVi, stockEn)
export type BosKey = Parameters<typeof bosT>[0]
