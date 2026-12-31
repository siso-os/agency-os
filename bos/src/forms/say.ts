// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { formsEn, formsVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(formsVi, formsEn)
export type BosKey = Parameters<typeof bosT>[0]
