// Check actual paths from TypeScript, including nested lists and maps. Reference
// fields and product descriptions are kept even if their contents look like names.
import { join, resolve } from 'node:path'
import { API, TypeFlags, type Symbol as Named, type Type } from 'typescript/unstable/sync'
import { afterAll, expect, it } from 'vitest'
import { rule } from '../workspace/src/server/erase-links.ts'
const root = resolve(import.meta.dirname, '../..'), api = new API({ cwd: root }), project = api.updateSnapshot({ openProjects: [join(root, 'tsconfig.web.json')] }).getProjects()[0]!, checker = project.checker
afterAll(() => { api.close() })
let kinds: Type | undefined
project.program.getSourceFile(join(root, 'bos/workspace/src/base/model.ts'))!.forEachChild((one: any) => { if (one.name?.text === 'Kinds') kinds = checker.getTypeAtLocation(one.name) })
const every = checker.getPropertiesOfType(kinds!).map((one: Named) => ({ kind: one.name, type: checker.getTypeOfSymbol(one)! }))
const identifiers = new Set('id by row order bill thread day on from until number currency key code tax percent seller whose group line stock pieces batch drawer step'.split(' '))
// `client` is decided kind by kind: in the six agency modules it is the id of the customer's row, in a booking it is a name somebody typed.
const kept: Record<string, string> = {
  accord: 'signed.seal yes.seal',
  bill: 'again channel due heap lines.buy lines.sku lines.words of offset ours paid reason repeat run sent shareRun.month subSource turns undone.paid undone.reason carrier payMethod',
  booking: 'talent toClient toTalent',
  buyer: 'partner.level partner.levelBefore.level partner.levelDrop.to partner.own.goods partner.own.groups partner.person partner.route pointsHistory.of',
  care: 'did.doneOn rule',
  case: 'flow steps.fill.choices steps.fill.help steps.fill.unit steps.fill.words steps.help steps.late.takeover steps.who steps.words trail.to',
  claim: 'good piece quote.lines.rate quote.lines.words swap what',
  clientpost: 'account client form',
  clientroom: 'client',
  codBatch: 'batchRef carrier file lines.batchRef lines.carrier lines.orderId lines.parcelId lines.settledAt lines.trackingCode settledAt',
  codDispute: 'batchRef carrier orderId parcelId trackingCode',
  commission: 'maker marks.try size sort wants',
  coupon: 'gift name usedOn',
  day: 'books people resource',
  deal: 'aside.item months.items months.month onboarding repeat terms.word',
  driveitem: 'client type',
  entry: 'account did.habit fed mark namedRefs providerId statement was.back.why was.habit',
  errand: 'care claim good piece steps.choices steps.help steps.unit steps.words',
  fleetTrip: 'cancelWhy driver note stops.doneBy stops.parcel vehicle warning',
  handover: 'accounts note open.desk open.owner to',
  incident: 'called page who',
  job: 'agent held.turn on.at read workflow.run',
  known: 'lead partner',
  offset: 'did.old.debt did.old.pay did.pays',
  openingDebt: 'due paid.offset paid.turns',
  optout: 'keys',
  order: 'heard ahead asked.wrote back.counter.replacement came.first.ad came.first.campaign came.first.content came.first.medium came.first.route came.first.source came.first.title came.last.ad came.last.campaign came.last.content came.last.medium came.last.route came.last.source came.last.title channel claim desk edits.now.lines.words edits.was.lines.words einvoice gift.name lines.colour lines.words market.at market.bought market.carrier parked partnerCode placed.again.held placed.again.next placed.again.then placed.card placed.days placed.shop placed.way priceException quote.advert quote.closeMonth quote.col quote.conversion quote.deposit quote.likes quote.plan quote.versions.deposit quote.versions.lines.colour quote.versions.lines.words reissuedFrom reissuedTo saw.lines.colour saw.lines.words subSource supplierBuys supplierPicks.colour supplierPicks.press supplierReview.request time unknownCostLog.lines.words',
  parcel: 'carrier driver picked',
  payment: 'again offset reason turns',
  piece: 'genuine.pending.name genuine.pending.phone own.fault own.photos',
  posttarget: 'account client forms month zone',
  priceException: 'asked.words decidedBy forOrder items tier',
  query: 'due partner',
  reach: 'callDay chase finder handed.to quietFrom quietUntil source won.refId zone',
  repeat: 'lines.buy lines.sku lines.words next once.buy once.sku once.words',
  report: 'file lines.parcel mark reference',
  returnRequest: 'approveKey exchange.name lines.words settled.backIds settled.exchangeOrderId settled.paymentId',
  roomrule: 'client room',
  roomrun: 'client event message room rule',
  row: 'colourOf came.first.ad came.first.campaign came.first.content came.first.medium came.first.route came.first.source came.first.title came.last.ad came.last.campaign came.last.content came.last.medium came.last.route came.last.source came.last.title again.start article.link article.writer bins.* dataIssues.kind dataIssues.note deals.field deals.off.why deals.why distinct.reason goes maker notBefore priceSign.field priceSign.reason priceWaitFrom.runId sellingNotes.body slips.why table unlike waitsFor far reapprove.channels rivalDecisions.chosenUrl rivalDecisions.shop rivalDecisions.systemState rivalDecisions.systemUrl rivalSearch.history.engine rivalSearch.lastEngine rivalSearch.query rivalSearch.results.domain rivalSearch.results.engine rivalSearch.results.flags rivalSearch.results.method rivalSearch.results.title rivalSearch.results.url',
  score: 'judge lines.*.at rubric who',
  shareinvoice: 'client lines.fx lines.sale rates.into rates.rate rates.source',
  sharesale: 'claim client',
  shortlist: 'liked talents',
  siteCheck: 'items.label items.slots.hint items.slots.label items.spec',
  tradeIn: 'kindId kindName payment receivedBy returnedBy',
  transit: 'before chased.again expected holder opening',
  triOffset: 'bridge customerRow settled.payments supplierName supplierRow',
  trip: 'ahead.supplier cover.recorded to undoes',
  viewaccount: 'client',
  viewsnap: 'account client',
}
it('every open text path on a linked kind has a decision', () => {
  const missing = new Set<string>()
  for (const { kind, type } of every) {
    const policy = rule(kind)
    if (!policy) {
      const refs = checker.getPropertiesOfType(type).filter(s => !(checker.getNonNullableType(checker.getTypeOfSymbol(s)!)!.flags & TypeFlags.Number)).map(s => s.name)
      // Product rows and supplier-side order references have no customer owner.
      if (refs.some(k => ['row','customerRow','thread','order','bill'].includes(k)) &&
        !'asset batch buy factOffer make prepaid productProposal rival sellAsk'.split(' ').includes(kind)) missing.add(kind)
      continue
    }
    const fields = policy.fields
    if (fields === '*') continue
    const walk = (t: Type, path: string, seen: Set<Type>) => {
      if (fields.includes(path) || seen.has(t)) return
      if (t.flags & TypeFlags.Union) { for (const child of (t as any).getTypes()) walk(child, path, seen); return }
      if (t.flags & (TypeFlags.String | TypeFlags.TemplateLiteral | TypeFlags.Any | TypeFlags.Unknown)) {
        if (!identifiers.has(path.split('.').at(-1)!) && !kept[kind]?.split(' ').includes(path)) missing.add(kind + '.' + path)
      } else if (t.flags & (TypeFlags.Object | TypeFlags.Intersection)) {
        const next = new Set(seen).add(t)
        if (checker.isArrayType(t) || checker.isTupleType(t)) { for (const child of checker.getTypeArguments(t as never)) walk(child, path, next); return }
        for (const index of checker.getIndexInfosOfType(t)) walk(index.valueType, path + '.*', next)
        for (const prop of checker.getPropertiesOfType(t)) walk(checker.getTypeOfSymbol(prop)!, path ? path + '.' + prop.name : prop.name, next)
      }
    }
    walk(type, '', new Set())
  }
  expect(every.length).toBeGreaterThan(170)
  expect([...missing]).toEqual([])
})
