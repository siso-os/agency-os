// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { backdropsEn, backdropsVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(backdropsVi, backdropsEn)
export type BosKey = Parameters<typeof bosT>[0]
