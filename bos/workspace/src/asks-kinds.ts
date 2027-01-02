// origin: siso build. The single late gathering file for module asks. Imported only by `asks.ts` (never by the first page).
// Every module declaring `asks: true` in its `kinds.ts` must appear here or `tsc` fails.
import { askApart } from './asks-late.ts'
import type { Box } from './base/box.ts'
import type { GatheredAskId } from './base/gather.ts'
import type { Lang } from './base/kind.ts'
import type { Ask } from './modules.tsx'
import { questAsks } from './quests/asks.ts'
import { studioAsks } from './studio/asks.ts'
import { winsAsks } from './wins/asks.ts'
import { dailyAsks } from './daily/asks.ts'
import { waysAsks } from './ways/asks.ts'
import { checksAsks } from './checks/asks.ts'
import { flowAsks } from './flow/asks.ts'
import { screensAsks } from './screens/asks.ts'
import { buyingAsks } from './buying/asks.ts'
import { rotaAsks } from './rota/asks.ts'
import { timeAsks } from './time/asks.ts'
import { payAsks } from './pay/asks.ts'
import { customersAsks } from './customers/asks.ts'
import { outsideAsks } from './outside/asks-kind.ts'
import { calendarAsks } from './calendar/asks.ts'
import { docsAsks } from './docs/asks.ts'
import { ordersAsks } from './orders/asks.ts'
import { supplyAsks } from './supply/asks.ts'
import { moneyAsks } from './money/asks.ts'
import { inboxAsks } from './inbox/asks.ts'

export const GATHERED_ASKS: Record<GatheredAskId, (box: Box, lang: Lang) => Ask[]> = {
  accounts: askApart(box => box.all('accounts').some(one => one.request?.state === 'waiting'), () => import('./accounts/asks.ts').then(all => all.asksOf)),
  help: askApart((box) => box.all('helpmiss').some((one) => one.n >= 3 && !one.off), () => import('./help/asks.ts').then((all) => all.asksOf)),
  hiring: askApart((box) => box.all('hopeful').some((one) => !one.end || (one.end.is === 'yes' && !one.person)), () => import('./hiring/asks.ts').then((all) => all.asksOf)),
  news: askApart((box) => box.all('newsletter').some((one) => !one.out), () => import('./news/asks.ts').then((all) => all.asksOf)),
  repeats: askApart((box) => box.all('repeat').some((one) => one.state === 'rest'), () => import('./repeats/asks.ts').then((all) => all.asksOf)),
  stores: askApart((box) => box.all('stores').length > 0, () => import('./stores/asks.ts').then((all) => all.asksOf)),
  retainer: askApart((box) => box.all('deal').length > 0, () => import('./retainer/asks.ts').then((all) => all.asksOf)),
  coach: askApart((box) => box.all('rubric').length > 0, () => import('./coach/asks.ts').then((all) => all.asksOf)),
  care: askApart((box) => box.all('incident').length > 0, () => import('./care/asks.ts').then((all) => all.asksOf)),
  quests: questAsks,
  partners: askApart(
    (box) => !!box.one('house', 'house')?.partners && box.all('buyer').some((one) => one.partner),
    () => import('./partners/asks.ts').then((all) => all.partnerAsks),
  ),
  shows: askApart((box) => box.all('show').length > 0, () => import('./shows/asks.ts').then((all) => all.showsAsks)),
  talent: askApart((box) => box.all('talent').length > 0, () => import('./talent/asks.ts').then((all) => all.talentAsks)),
  cover: askApart((box) => box.all('desk').length > 0, () => import('./cover/asks.ts').then((all) => all.asksOf)),
  bespoke: askApart((box) => box.all('commission').length > 0, () => import('./bespoke/asks.ts').then((all) => all.bespokeAsks)),
  stock: askApart((box) => box.all('slip').some((one) => one.state === 'draft' && !!one.handed), () => import('./stock/asks.ts').then((all) => all.stockAsks)),
  studio: studioAsks,
  wins: winsAsks,
  daily: dailyAsks,
  ways: waysAsks,
  checks: checksAsks,
  flow: flowAsks,
  screens: screensAsks,
  buying: buyingAsks,
  rota: rotaAsks,
  time: timeAsks,
  pay: payAsks,
  customers: customersAsks,
  outside: outsideAsks,
  calendar: calendarAsks,
  docs: docsAsks,
  orders: ordersAsks,
  supply: supplyAsks,
  money: moneyAsks,
  inbox: inboxAsks,
}
