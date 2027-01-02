// origin: siso build. Server-side gathering for every module in `./kinds.ts`. Exported as pure getters (no top-level spreads)
// so Vite tree-shakes writes, turnsSight and forget to zero bytes in the browser while TypeScript rejects any missing rule.
import type { GatheredKind, GatheredKinds } from './base/gather.ts'
import type { ModuleRequest, ForgetRule, PlainlyFn, SeesFor, SeesFn, SeesOther, SignedFn, TurnsSightFn, WritesFn } from './base/server-kind.ts'
import * as retainer from './retainer/server.ts'
import * as coach from './coach/server.ts'
import * as care from './care/server.ts'
import * as quests from './quests/server.ts'
import * as partners from './partners/server.ts'
import * as shows from './shows/server.ts'
import * as reach from './reach/server.ts'
import * as talent from './talent/server.ts'
import * as cover from './cover/server.ts'
import * as bespoke from './bespoke/server.ts'
import * as studio from './studio/server.ts'
import * as boards from './boards/server.ts'
import * as wins from './wins/server.ts'
import * as daily from './daily/server.ts'
import * as ways from './ways/server.ts'
import * as checks from './checks/server.ts'
import * as flow from './flow/server.ts'
import * as found from './found/server.ts'
import * as help from './help/server.ts'
import * as hiring from './hiring/server.ts'
import * as news from './news/server.ts'
import * as screens from './screens/server.ts'
import * as rules from './rules/server.ts'
import * as till from './till/server.ts'
import * as deliver from './deliver/server.ts'
import * as supply from './supply/server.ts'
import * as buying from './buying/server.ts'
import * as debts from './debts/server.ts'
import * as rota from './rota/server.ts'
import * as after from './after/server.ts'
import * as time from './time/server.ts'
import * as pay from './pay/server.ts'
import * as profit from './profit/server.ts'
import * as bank from './bank/server.ts'
import * as goods from './goods/server.ts'
import * as customers from './customers/server.ts'
import * as outside from './outside/server.ts'
import * as calendar from './calendar/server.ts'
import * as numbers from './numbers/server.ts'
import * as docs from './docs/server.ts'
import * as files from './files/server.ts'
import * as marketing from './marketing/server.ts'
import * as stock from './stock/server.ts'
import * as orders from './orders/server.ts'
import * as money from './money/server.ts'
import * as repeats from './repeats/server.ts'
import * as inbox from './inbox/server.ts'
import * as making from './making/server.ts'
import * as stores from './stores/server.ts'
import * as accounts from './accounts/server.ts'
import * as claims from './claims/server.ts'
import * as training from './training/server.ts'
import * as revshare from './revshare/server.ts'
import * as postViews from './post-views/server.ts'
import * as targets from './targets/server.ts'
import * as clientDrive from './client-drive/server.ts'
import * as roomAutomations from './room-automations/server.ts'
import * as briefingnews from './briefingnews/server.ts'
import * as deck from './deck/server.ts'
import * as binsField from './bins-field/server.ts'

// Use the same imports for optional requests. The keys must stay in step with the browser's module list.
type Modules = typeof import('./kinds.ts')
type ServerModules = { [K in keyof Modules]: { sees: SeesFor<Modules[K]>; requests?: readonly ModuleRequest[] } }
const serverModules = (): ServerModules => ({
  retainer,
  coach,
  care,
  quests,
  partners,
  shows,
  reach,
  talent,
  cover,
  bespoke,
  studio,
  boards,
  wins,
  daily,
  ways,
  checks,
  flow,
  found,
  help,
  hiring,
  news,
  screens,
  rules,
  till,
  deliver,
  supply,
  buying,
  debts,
  rota,
  after,
  time,
  pay,
  profit,
  bank,
  goods,
  customers,
  outside,
  calendar,
  numbers,
  docs,
  files,
  marketing,
  stock,
  orders,
  money,
  repeats,
  inbox,
  making,
  stores,
  accounts,
  claims,
  training,
  revshare,
  postViews,
  targets,
  clientDrive,
  roomAutomations,
  briefingnews,
  deck,
  binsField,
})

export function gatheredRequests(): ModuleRequest[] {
  return Object.entries(serverModules()).flatMap(([id, mod]) => {
    for (const route of mod.requests ?? []) {
      const valid = 'customerPage' in route
        ? id === 'customers' && route.path.startsWith('/trade/')
        : id === 'binsField'
          ? route.path === '/bins' || route.path.startsWith('/bins/') || route.path === '/site-ready' || route.path.startsWith('/site-ready/')
          : route.path.startsWith(`/modules/${id}/`)
      if (!valid) throw new Error(`Request outside ${id}: ${route.path}`)
      if (!('customerPage' in route) && route.own && !Object.hasOwn(mod.sees, route.own)) throw new Error(`Request own outside ${id}: ${route.own}`)
    }
    return mod.requests ?? []
  })
}

// Older kinds keep their storage and menu order while their module takes over their rules.
export const gatheredSees = (): { [K in GatheredKind]: SeesFn<GatheredKinds[K]> } & typeof marketing.otherSees =>
  Object.assign({}, marketing.otherSees, ...Object.values(serverModules()).map(mod => mod.sees))

export const gatheredSeesOther = (): readonly SeesOther[] => [
  retainer.seesOther,
]

export const gatheredWrites = (): { [K in GatheredKind]: WritesFn<GatheredKinds[K]> } => ({
  ...retainer.writes,
  ...coach.writes,
  ...care.writes,
  ...quests.writes,
  ...partners.writes,
  ...shows.writes,
  ...reach.writes,
  ...talent.writes,
  ...cover.writes,
  ...bespoke.writes,
  ...studio.writes,
  ...boards.writes,
  ...wins.writes,
  ...daily.writes,
  ...ways.writes,
  ...checks.writes,
  ...flow.writes,
  ...found.writes,
  ...help.writes,
  ...hiring.writes,
  ...news.writes,
  ...screens.writes,
  ...rules.writes,
  ...till.writes,
  ...deliver.writes,
  ...supply.writes,
  ...buying.writes,
  ...debts.writes,
  ...rota.writes,
  ...after.writes,
  ...time.writes,
  ...pay.writes,
  ...profit.writes,
  ...bank.writes,
  ...goods.writes,
  ...customers.writes,
  ...outside.writes,
  ...calendar.writes,
  ...numbers.writes,
  ...docs.writes,
  ...files.writes,
  ...marketing.writes,
  ...stock.writes,
  ...orders.writes,
  ...money.writes,
  ...repeats.writes,
  ...inbox.writes,
  ...making.writes,
  ...stores.writes,
  ...accounts.writes,
  ...claims.writes,
  ...training.writes,
  ...revshare.writes,
  ...postViews.writes,
  ...targets.writes,
  ...clientDrive.writes,
  ...roomAutomations.writes,
  ...briefingnews.writes,
  ...deck.writes,
  ...binsField.writes,
})

export const gatheredPlainly = (): { [K in GatheredKind]?: PlainlyFn<GatheredKinds[K]> } => ({
  ...supply.plainly,
  ...coach.plainly,
  ...hiring.plainly,
  ...quests.plainly,
  ...talent.plainly,
  ...rota.plainly,
  ...time.plainly,
  ...pay.plainly,
  ...calendar.plainly,
  ...flow.plainly,
  ...orders.plainly,
  ...accounts.plainly,
})

export const gatheredSigned = (): { [K in GatheredKind]?: SignedFn<GatheredKinds[K]> } => ({
  ...supply.signed,
  ...boards.signed,
  ...calendar.signed,
  ...daily.signed,
  ...checks.signed,
  ...till.signed,
  ...after.signed,
  ...time.signed,
  ...customers.signed,
  ...files.signed,
  ...orders.signed,
})

export const gatheredTurnsSight = (): { [K in GatheredKind]?: TurnsSightFn } => ({
  ...retainer.turnsSight,
  ...coach.turnsSight,
  ...hiring.turnsSight,
  ...ways.turnsSight,
  ...checks.turnsSight,
  ...flow.turnsSight,
  ...screens.turnsSight,
  ...rota.turnsSight,
  ...time.turnsSight,
  ...calendar.turnsSight,
  ...numbers.turnsSight,
  ...docs.turnsSight,
})

export const gatheredForget = (): { [K in GatheredKind]: ForgetRule } => ({
  ...retainer.forget,
  ...coach.forget,
  ...care.forget,
  ...quests.forget,
  ...partners.forget,
  ...shows.forget,
  ...reach.forget,
  ...talent.forget,
  ...cover.forget,
  ...bespoke.forget,
  ...studio.forget,
  ...boards.forget,
  ...wins.forget,
  ...daily.forget,
  ...ways.forget,
  ...checks.forget,
  ...flow.forget,
  ...found.forget,
  ...help.forget,
  ...hiring.forget,
  ...news.forget,
  ...screens.forget,
  ...rules.forget,
  ...till.forget,
  ...deliver.forget,
  ...supply.forget,
  ...buying.forget,
  ...debts.forget,
  ...rota.forget,
  ...after.forget,
  ...time.forget,
  ...pay.forget,
  ...profit.forget,
  ...bank.forget,
  ...goods.forget,
  ...customers.forget,
  ...outside.forget,
  ...calendar.forget,
  ...numbers.forget,
  ...docs.forget,
  ...files.forget,
  ...marketing.forget,
  ...stock.forget,
  ...orders.forget,
  ...money.forget,
  ...repeats.forget,
  ...inbox.forget,
  ...making.forget,
  ...stores.forget,
  ...accounts.forget,
  ...claims.forget,
  ...training.forget,
  ...revshare.forget,
  ...postViews.forget,
  ...targets.forget,
  ...clientDrive.forget,
  ...roomAutomations.forget,
  ...briefingnews.forget,
  ...deck.forget,
  ...binsField.forget,
})

// Pack handlers used by the workspace HTTP routes.
export { askByKey, boardFor } from './supply/bare.ts'
export { importMedia, mediaLibrary, mediaTaxonomy } from './client-drive/index.ts'
