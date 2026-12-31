// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { accessEn, accessVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(accessVi, accessEn)
export type BosKey = Parameters<typeof bosT>[0]
