// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { gridEn, gridVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(gridVi, gridEn)
export type BosKey = Parameters<typeof bosT>[0]
