// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { pagesEn, pagesVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(pagesVi, pagesEn)
export type BosKey = Parameters<typeof bosT>[0]
