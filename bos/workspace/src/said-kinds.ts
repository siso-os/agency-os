// origin: siso build. The single late/server gathering file for module words, history, worth, customer walls, role rules,
// and settings lines. Imported only by `base/gather-said.ts` (never by the first page). Forgetting a module or kind fails to compile.
import type { GatheredKind, GatheredKinds, GatheredPageModule } from './base/gather.ts'
import type { PageLine, SaidSpec } from './base/said-kind.ts'
import * as bespoke from './bespoke/said.ts'
import * as care from './care/said.ts'
import * as coach from './coach/said.ts'
import * as cover from './cover/said.ts'
import * as partners from './partners/said.ts'
import * as quests from './quests/said.ts'
import * as reach from './reach/said.ts'
import * as retainer from './retainer/said.ts'
import * as shows from './shows/said.ts'
import * as studio from './studio/said.ts'
import * as talent from './talent/said.ts'
import * as boards from './boards/said.ts'
import * as wins from './wins/said.ts'
import * as daily from './daily/said.ts'
import * as ways from './ways/said.ts'
import * as checks from './checks/said.ts'
import * as flow from './flow/said.ts'
import * as found from './found/said.ts'
import * as help from './help/said.ts'
import * as hiring from './hiring/said.ts'
import * as news from './news/said.ts'
import * as screens from './screens/said.ts'
import * as rules from './rules/said.ts'
import * as till from './till/said-kind.ts'
import * as deliver from './deliver/said.ts'
import * as supply from './supply/said.ts'
import * as buying from './buying/said.ts'
import * as debts from './debts/said.ts'
import * as rota from './rota/said.ts'
import * as after from './after/said.ts'
import * as time from './time/said.ts'
import * as pay from './pay/said.ts'
import * as profit from './profit/said.ts'
import * as bank from './bank/said-kind.ts'
import * as goods from './goods/said.ts'
import * as customers from './customers/said-kind.ts'
import * as outside from './outside/said.ts'
import * as calendar from './calendar/said.ts'
import * as numbers from './numbers/said.ts'
import * as docs from './docs/said.ts'
import * as files from './files/said.ts'
import * as marketing from './marketing/said-kind.ts'
import * as stock from './stock/said.ts'
import * as orders from './orders/said-kind.ts'
import * as money from './money/said.ts'
import * as repeats from './repeats/said.ts'
import * as inbox from './inbox/said.ts'
import * as making from './making/said.ts'
import * as stores from './stores/said.ts'
import * as accounts from './accounts/said.ts'
import * as claims from './claims/said.ts'
import * as training from './training/said.ts'
import * as revshare from './revshare/said.ts'
import * as postViews from './post-views/said.ts'
import * as targets from './targets/said.ts'
import * as clientDrive from './client-drive/said.ts'
import * as roomAutomations from './room-automations/said.ts'
import * as briefingnews from './briefingnews/said.ts'
import * as deck from './deck/said.ts'
import * as binsField from './bins-field/said.ts'

export const GATHERED_SAID: { [K in GatheredKind]: SaidSpec<GatheredKinds[K]> } = {
  ...retainer.said,
  ...coach.said,
  ...care.said,
  ...quests.said,
  ...partners.said,
  ...shows.said,
  ...reach.said,
  ...talent.said,
  ...cover.said,
  ...bespoke.said,
  ...studio.said,
  ...boards.said,
  ...wins.said,
  ...daily.said,
  ...ways.said,
  ...checks.said,
  ...flow.said,
  ...found.said,
  ...help.said,
  ...hiring.said,
  ...news.said,
  ...screens.said,
  ...rules.said,
  ...till.said,
  ...deliver.said,
  ...supply.said,
  ...buying.said,
  ...debts.said,
  ...rota.said,
  ...after.said,
  ...time.said,
  ...pay.said,
  ...profit.said,
  ...bank.said,
  ...goods.said,
  ...customers.said,
  ...outside.said,
  ...calendar.said,
  ...numbers.said,
  ...docs.said,
  ...files.said,
  ...marketing.said,
  ...stock.said,
  ...orders.said,
  ...money.said,
  ...repeats.said,
  ...inbox.said,
  ...making.said,
  ...stores.said,
  ...accounts.said,
  ...claims.said,
  ...training.said,
  ...revshare.said,
  ...postViews.said,
  ...targets.said,
  ...clientDrive.said,
  ...roomAutomations.said,
  ...briefingnews.said,
  ...deck.said,
  ...binsField.said,
}

export const GATHERED_LINES: Record<GatheredPageModule, PageLine> = {
  retainer: retainer.line,
  coach: coach.line,
  care: care.line,
  quests: quests.line,
  partners: partners.line,
  shows: shows.line,
  reach: reach.line,
  talent: talent.line,
  cover: cover.line,
  bespoke: bespoke.line,
  studio: studio.line,
  boards: boards.line,
  wins: wins.line,
  daily: daily.line,
  ways: ways.line,
  checks: checks.line,
  flow: flow.line,
  found: found.line,
  help: help.line,
  hiring: hiring.line,
  news: news.line,
  screens: screens.line,
  rules: rules.line,
  till: till.line,
  deliver: deliver.line,
  supply: supply.line,
  buying: buying.line,
  debts: debts.line,
  rota: rota.line,
  after: after.line,
  time: time.line,
  pay: pay.line,
  profit: profit.line,
  bank: bank.line,
  goods: goods.line,
  customers: customers.line,
  outside: outside.line,
  calendar: calendar.line,
  numbers: numbers.line,
  docs: docs.line,
  files: files.line,
  marketing: marketing.line,
  stock: stock.line,
  orders: orders.line,
  money: money.line,
  repeats: repeats.line,
  inbox: inbox.line,
  making: making.line,
  stores: stores.line,
  accounts: accounts.line,
  claims: claims.line,
  revshare: revshare.line,
  postViews: postViews.line,
  targets: targets.line,
  clientDrive: clientDrive.line,
  roomAutomations: roomAutomations.line,
  briefingnews: briefingnews.line,
  deck: deck.line,
}
