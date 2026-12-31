// origin: siso build. A price for some days begins and ends by the clock, with nobody writing anything: this says when a page has to read its prices again.
import { useNow } from '@siso-blocks/bos'
import type { Row } from '../base/model.ts'
import { lastTurn } from '../goods-prices/deals.ts'

export const useTurn = (rows: readonly Row[]): number => lastTurn(rows, useNow(60_000))
