// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { aiEn, aiVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(aiVi, aiEn)
export type BosKey = Parameters<typeof bosT>[0]
