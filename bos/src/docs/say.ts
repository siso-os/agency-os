// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { documentsEn, documentsVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(documentsVi, documentsEn)
export type BosKey = Parameters<typeof bosT>[0]
