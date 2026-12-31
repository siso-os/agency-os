// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { shopEn, shopVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(shopVi, shopEn)
export type BosKey = Parameters<typeof bosT>[0]
