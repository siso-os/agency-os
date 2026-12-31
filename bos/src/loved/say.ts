// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { lovedEn, lovedVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(lovedVi, lovedEn)
export type BosKey = Parameters<typeof bosT>[0]
