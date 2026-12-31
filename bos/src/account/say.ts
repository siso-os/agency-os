// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { accountEn, accountVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(accountVi, accountEn)
export type BosKey = Parameters<typeof bosT>[0]
