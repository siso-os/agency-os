// origin: siso build. The single late gathering file for module search and quick-starts. Imported only by `finds.tsx` (never by the first page).
// Every module declaring `finds: true` in its `kinds.ts` must appear here or `tsc` fails.
import type { GatheredFindId } from './base/gather.ts'
import type { Lang } from './base/kind.ts'
import { bespoke } from './bespoke/find.tsx'
import { care } from './care/find.tsx'
import { coach } from './coach/find.tsx'
import type { Module } from './modules.tsx'
import { quests } from './quests/find.tsx'
import { reach } from './reach/find.tsx'
import { retainer } from './retainer/find.tsx'
import { stores } from './stores/find.tsx'
import { repeats } from './repeats/find.tsx'
import { help } from './help/find.tsx'
import { accounts } from './accounts/find.tsx'
import { hiring } from './hiring/find.tsx'
import { news } from './news/find.tsx'
import { shows } from './shows/find.tsx'
import { studio } from './studio/find.tsx'
import { talent } from './talent/find.tsx'
import { boards } from './boards/find.tsx'
import { wins } from './wins/find.tsx'
import { checksFind } from './checks/find.tsx'
import { flowFind } from './flow/find.tsx'
import { screensFind } from './screens/find.tsx'
import { rulesFind } from './rules/find.tsx'
import { buyingFind } from './buying/find.tsx'
import { afterFind } from './after/find.tsx'
import { timeFinds } from './time/find.tsx'
import { calendarFinds } from './calendar/find-kind.tsx'
import { numbersFinds } from './numbers/find.tsx'
import { docsFinds } from './docs/find-kind.tsx'
import { filesFinds } from './files/find.tsx'
import { ordersFinds } from './orders/find.tsx'
import { moneyFinds } from './money/find.tsx'
import { inboxFinds } from './inbox/find.tsx'

export type FindFactory = (lang: Lang, t: (en: string, vi: string) => string) => Pick<Module, 'find' | 'starts'>

export const GATHERED_FINDS: Record<GatheredFindId, FindFactory> = {
  repeats,
  help,
  accounts,
  hiring,
  news,
  retainer,
  stores,
  coach,
  care,
  quests,
  shows,
  reach,
  talent,
  bespoke,
  studio,
  boards,
  wins,
  checks: checksFind,
  flow: flowFind,
  screens: screensFind,
  rules: rulesFind,
  buying: buyingFind,
  after: afterFind,
  time: timeFinds,
  calendar: calendarFinds,
  numbers: numbersFinds,
  docs: docsFinds,
  files: filesFinds,
  orders: ordersFinds,
  money: moneyFinds,
  inbox: inboxFinds,
}
