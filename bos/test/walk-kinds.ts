// Test-only gathering for every module's `walk.ts` fixture, so test data never ships with server code.
// TypeScript rejects any gathered kind missing a walk fixture.
import type { GatheredKind, GatheredKinds } from '../workspace/src/base/gather.ts'
import type { WalkCtx, WalkFn } from '../workspace/src/base/server-kind.ts'
import * as retainer from '../workspace/src/retainer/walk.ts'
import * as coach from '../workspace/src/coach/walk.ts'
import * as care from '../workspace/src/care/walk.ts'
import * as quests from '../workspace/src/quests/walk.ts'
import * as partners from '../workspace/src/partners/walk.ts'
import * as shows from '../workspace/src/shows/walk.ts'
import * as reach from '../workspace/src/reach/walk.ts'
import * as talent from '../workspace/src/talent/walk.ts'
import * as cover from '../workspace/src/cover/walk.ts'
import * as bespoke from '../workspace/src/bespoke/walk.ts'
import * as studio from '../workspace/src/studio/walk.ts'
import * as boards from '../workspace/src/boards/walk.ts'
import * as wins from '../workspace/src/wins/walk.ts'
import * as daily from '../workspace/src/daily/walk.ts'
import * as ways from '../workspace/src/ways/walk.ts'
import * as checks from '../workspace/src/checks/walk.ts'
import * as flow from '../workspace/src/flow/walk.ts'
import * as found from '../workspace/src/found/walk.ts'
import * as help from '../workspace/src/help/walk.ts'
import * as hiring from '../workspace/src/hiring/walk.ts'
import * as news from '../workspace/src/news/walk.ts'
import * as screens from '../workspace/src/screens/walk.ts'
import * as rules from '../workspace/src/rules/walk.ts'
import * as till from '../workspace/src/till/walk.ts'
import * as deliver from '../workspace/src/deliver/walk.ts'
import * as supply from '../workspace/src/supply/walk.ts'
import * as buying from '../workspace/src/buying/walk.ts'
import * as debts from '../workspace/src/debts/walk.ts'
import * as rota from '../workspace/src/rota/walk.ts'
import * as after from '../workspace/src/after/walk.ts'
import * as time from '../workspace/src/time/walk.ts'
import * as pay from '../workspace/src/pay/walk.ts'
import * as profit from '../workspace/src/profit/walk.ts'
import * as bank from '../workspace/src/bank/walk.ts'
import * as goods from '../workspace/src/goods/walk.ts'
import * as customers from '../workspace/src/customers/walk.ts'
import * as outside from '../workspace/src/outside/walk.ts'
import * as calendar from '../workspace/src/calendar/walk.ts'
import * as numbers from '../workspace/src/numbers/walk.ts'
import * as docs from '../workspace/src/docs/walk.ts'
import * as files from '../workspace/src/files/walk.ts'
import * as marketing from '../workspace/src/marketing/walk.ts'
import * as stock from '../workspace/src/stock/walk.ts'
import * as orders from '../workspace/src/orders/walk.ts'
import * as money from '../workspace/src/money/walk.ts'
import * as repeats from '../workspace/src/repeats/walk.ts'
import * as inbox from '../workspace/src/inbox/walk.ts'
import * as making from '../workspace/src/making/walk.ts'
import * as stores from '../workspace/src/stores/walk.ts'
import * as accounts from '../workspace/src/accounts/walk.ts'
import * as claims from '../workspace/src/claims/walk.ts'
import * as training from '../workspace/src/training/walk.ts'
import * as revshare from '../workspace/src/revshare/walk.ts'
import * as postViews from '../workspace/src/post-views/walk.ts'
import * as targets from '../workspace/src/targets/walk.ts'
import * as clientDrive from '../workspace/src/client-drive/walk.ts'
import * as roomAutomations from '../workspace/src/room-automations/walk.ts'
import * as briefingnews from '../workspace/src/briefingnews/walk.ts'
import * as deck from '../workspace/src/deck/walk.ts'
import * as binsField from '../workspace/src/bins-field/walk.ts'

export const gatheredWalk = (ctx: WalkCtx): { [K in GatheredKind]: GatheredKinds[K][] } => {
  const all: { [K in GatheredKind]: WalkFn<GatheredKinds[K]> } = {
    ...retainer.walk,
    ...coach.walk,
    ...care.walk,
    ...quests.walk,
    ...partners.walk,
    ...shows.walk,
    ...reach.walk,
    ...talent.walk,
    ...cover.walk,
    ...bespoke.walk,
    ...studio.walk,
    ...boards.walk,
    ...wins.walk,
    ...daily.walk,
    ...ways.walk,
    ...checks.walk,
    ...flow.walk,
    ...found.walk,
    ...help.walk,
    ...hiring.walk,
    ...news.walk,
    ...screens.walk,
    ...rules.walk,
    ...till.walk,
    ...deliver.walk,
    ...supply.walk,
    ...buying.walk,
    ...debts.walk,
    ...rota.walk,
    ...after.walk,
    ...time.walk,
    ...pay.walk,
    ...profit.walk,
    ...bank.walk,
    ...goods.walk,
    ...customers.walk,
    ...outside.walk,
    ...calendar.walk,
    ...numbers.walk,
    ...docs.walk,
    ...files.walk,
    ...marketing.walk,
    ...stock.walk,
    ...orders.walk,
    ...money.walk,
    ...repeats.walk,
    ...inbox.walk,
    ...making.walk,
    ...stores.walk,
    ...accounts.walk,
    ...claims.walk,
    ...training.walk,
    ...revshare.walk,
    ...postViews.walk,
    ...targets.walk,
    ...clientDrive.walk,
    ...roomAutomations.walk,
    ...briefingnews.walk,
    ...deck.walk,
    ...binsField.walk,
  }
  return Object.fromEntries(
    Object.entries(all).map(([key, make]) => [key, (make as WalkFn<unknown>)(ctx)]),
  ) as { [K in GatheredKind]: GatheredKinds[K][] }
}
