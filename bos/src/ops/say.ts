// origin: siso build. The words the parts in this folder show.
import { wordsOf } from '../core/say.ts'
import { operationsEn, operationsVi } from './words.ts'

export const { useBosT, bosT } = wordsOf(operationsVi, operationsEn)
export type BosKey = Parameters<typeof bosT>[0]
