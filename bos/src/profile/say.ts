// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { profileEn, profileVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(profileVi, profileEn)
export type BosKey = Parameters<typeof bosT>[0]
