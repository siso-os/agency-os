// origin: siso build (x50-bank). Every bank entry, in job order. Pure data: bos/bin/bank-json.mjs reads it with node.
import { MONEY_ENTRIES } from './money/catalogue.ts'
import { DOCUMENTS_ENTRIES } from './docs/catalogue.ts'
import { STOCK_ENTRIES } from './stock/catalogue.ts'
import { PEOPLE_ENTRIES } from './people/catalogue.ts'
import { CUSTOMERS_ENTRIES } from './customers/catalogue.ts'
import { OPERATIONS_ENTRIES } from './ops/catalogue.ts'
import { ANALYTICS_ENTRIES } from './analytics/catalogue.ts'
import { AI_ENTRIES } from './ai/catalogue.ts'
import { GAME_ENTRIES } from './game/catalogue.ts'
import { PAGES_ENTRIES } from './pages/catalogue.ts'
import { ACCESS_ENTRIES } from './access/catalogue.ts'
import { PROFILE_ENTRIES } from './profile/catalogue.ts'
import { BACKDROPS_ENTRIES } from './backdrops/catalogue.ts'
import { BOARDS_ENTRIES } from './boards/catalogue.ts'
import { TOGETHER_ENTRIES } from './together/catalogue.ts'
import { ACCOUNT_ENTRIES } from './account/catalogue.ts'
import { SHOP_ENTRIES } from './shop/catalogue.ts'
import { FORMS_ENTRIES } from './forms/catalogue.ts'
import { CONTROL_ENTRIES } from './control/catalogue.ts'
import { LOVED_ENTRIES } from './loved/catalogue.ts'
import { MOVES_ENTRIES } from './moves/catalogue.ts'
import { LIVELY_ENTRIES } from './lively/catalogue.ts'
import { CHARTS_ENTRIES } from './charts/catalogue.ts'
import { GRID_ENTRIES } from './grid/catalogue.ts'
import { HANDOVER_ENTRIES } from './handover/catalogue.ts'
import { PART_ENTRIES as SCREEN_PARTS } from './parts/catalogue.ts'
import { DRAWN_ENTRIES } from './parts/drawn-catalogue.ts'
import type { BankEntry, PartEntry } from './core/entry.ts'

export const PART_ENTRIES: PartEntry[] = [...SCREEN_PARTS, ...DRAWN_ENTRIES]

export const BANK: BankEntry[] = [
  ...MONEY_ENTRIES, ...DOCUMENTS_ENTRIES, ...STOCK_ENTRIES, ...PEOPLE_ENTRIES,
  ...CUSTOMERS_ENTRIES, ...OPERATIONS_ENTRIES, ...ANALYTICS_ENTRIES, ...AI_ENTRIES, ...GAME_ENTRIES, ...PAGES_ENTRIES,
  ...ACCESS_ENTRIES, ...PROFILE_ENTRIES, ...BACKDROPS_ENTRIES, ...BOARDS_ENTRIES, ...TOGETHER_ENTRIES, ...ACCOUNT_ENTRIES, ...CONTROL_ENTRIES, ...FORMS_ENTRIES, ...SHOP_ENTRIES, ...LOVED_ENTRIES, ...MOVES_ENTRIES, ...LIVELY_ENTRIES, ...CHARTS_ENTRIES, ...GRID_ENTRIES, ...HANDOVER_ENTRIES,
]
