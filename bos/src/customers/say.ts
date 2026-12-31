// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { customersEn, customersVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(customersVi, customersEn)
export type BosKey = Parameters<typeof bosT>[0]
