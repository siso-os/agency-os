// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { controlEn, controlVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(controlVi, controlEn)
export type BosKey = Parameters<typeof bosT>[0]
