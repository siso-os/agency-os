// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { peopleEn, peopleVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(peopleVi, peopleEn)
export type BosKey = Parameters<typeof bosT>[0]
