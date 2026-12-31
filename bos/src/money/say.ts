// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { moneyEn, moneyVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(moneyVi, moneyEn)
export type BosKey = Parameters<typeof bosT>[0]
