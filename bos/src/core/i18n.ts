// origin: siso build (x50-bank). The bank's own catalog: shared words (./words.ts) plus one file per job
// (../<job>/words.ts). Same mechanism as the kit (@siso-blocks/ui defineCatalog): English must have every Vietnamese key or
// tsc fails; the page language is the kit's, so a switch re-renders bank parts too.
import { defineCatalog, makeT, getLocale, useT, type Vars } from '@siso-blocks/ui'
import { coreEn, coreVi } from './words.ts'
import { moneyEn, moneyVi } from '../money/words.ts'
import { documentsEn, documentsVi } from '../docs/words.ts'
import { stockEn, stockVi } from '../stock/words.ts'
import { peopleEn, peopleVi } from '../people/words.ts'
import { customersEn, customersVi } from '../customers/words.ts'
import { operationsEn, operationsVi } from '../ops/words.ts'
import { analyticsEn, analyticsVi } from '../analytics/words.ts'
import { aiEn, aiVi } from '../ai/words.ts'
import { gameEn, gameVi } from '../game/words.ts'
import { pagesEn, pagesVi } from '../pages/words.ts'
import { accessEn, accessVi } from '../access/words.ts'
import { profileEn, profileVi } from '../profile/words.ts'
import { backdropsEn, backdropsVi } from '../backdrops/words.ts'
import { boardsEn, boardsVi } from '../boards/words.ts'
import { togetherEn, togetherVi } from '../together/words.ts'
import { accountEn, accountVi } from '../account/words.ts'
import { controlEn, controlVi } from '../control/words.ts'
import { formsEn, formsVi } from '../forms/words.ts'
import { shopEn, shopVi } from '../shop/words.ts'
import { chartsEn, chartsVi } from '../charts/words.ts'
import { lovedEn, lovedVi } from '../loved/words.ts'
import { movesEn, movesVi } from '../moves/words.ts'
import { livelyEn, livelyVi } from '../lively/words.ts'
import { handoverEn, handoverVi } from '../handover/words.ts'
import { gridEn, gridVi } from '../grid/words.ts'

const vi = { ...coreVi, ...moneyVi, ...documentsVi, ...stockVi, ...peopleVi, ...customersVi, ...operationsVi, ...analyticsVi, ...aiVi, ...gameVi, ...pagesVi, ...accessVi, ...profileVi, ...backdropsVi, ...boardsVi, ...togetherVi, ...accountVi, ...controlVi, ...formsVi, ...shopVi, ...lovedVi, ...movesVi, ...livelyVi, ...chartsVi, ...gridVi, ...handoverVi }
const en = { ...coreEn, ...moneyEn, ...documentsEn, ...stockEn, ...peopleEn, ...customersEn, ...operationsEn, ...analyticsEn, ...aiEn, ...gameEn, ...pagesEn, ...accessEn, ...profileEn, ...backdropsEn, ...boardsEn, ...togetherEn, ...accountEn, ...controlEn, ...formsEn, ...shopEn, ...lovedEn, ...movesEn, ...livelyEn, ...chartsEn, ...gridEn, ...handoverEn }

/** Every word the bank shows, Vietnamese and English. */
export const BOS_MESSAGES = defineCatalog(vi, en)
export type BosKey = Extract<keyof typeof vi, string>

/** t() for the bank inside React (re-renders on a language switch). */
export const useBosT = () => useT(BOS_MESSAGES)
/** t() outside React: reads the language when called. */
export const bosT = (key: BosKey, vars?: Vars) => makeT(BOS_MESSAGES, getLocale())(key, vars)
