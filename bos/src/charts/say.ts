// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { chartsEn, chartsVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(chartsVi, chartsEn)
export type BosKey = Parameters<typeof bosT>[0]
