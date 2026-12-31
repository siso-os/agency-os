// origin: siso build. Server-only rules for Buying (`buy`, `invoice`, `rate`): who sees, who writes and customer erasure. Never imported by the browser.
import type { World } from '../base/line.ts'
import { same, slim } from '../base/merge.ts'
import type { Batch, Buy, BuyLine, Kind, Kinds } from '../base/model.ts'
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { goodRate } from '../pay/abroad.ts'
import { hiddenSupplier, limitsOf, noPrices } from '../roles/api.ts'
import type { buying } from './kinds.ts'
import { finance } from './accounts.ts'
import { partsOf } from './open.ts'
import { costs } from './sums.ts'
import { soundTops } from './tops.ts'

interface PendingStep {
  of: Kind
  item: string
  was: Partial<Kinds[Kind]> | null
  now: Partial<Kinds[Kind]> | null
  had: Kinds[Kind] | null
  whole: Kinds[Kind] | null
}

/**
 * When a cost-blind user updates a priced purchase (e.g. receiving goods into stock),
 * their client only had the price-stripped `lines`. Restore hidden line prices from `was`
 * when the client left them `undefined`, while leaving any forged price intact so `stopped()` rejects it.
 * The supplier's code goes the same way for whoever may not see suppliers: what that supplier has left is counted by it.
 */
export function keepBuyCosts(here: World, who: string, was: Buy, now: Buy): Buy {
  const limits = limitsOf(here, here.one('person', who))
  const prices = noPrices(here, limits, was), codes = hiddenSupplier(limits)
  if (!limits.length || (!prices && !codes)) return now
  const byId = new Map(was.lines.map((line) => [line.id, line]))
  let restored = false
  const lines = now.lines.map((given) => {
    const prev = byId.get(given.id)
    if (!prev) return given
    let line = given
    if (codes && given.supplierCode === undefined && prev.supplierCode !== undefined && given.stock === prev.stock) {
      restored = true
      line = { ...given, supplierCode: prev.supplierCode }
    }
    if (!prices) return line
    if (line.price !== undefined || line.percent !== undefined || line.off !== undefined) return line
    if (prev.price === undefined && prev.percent === undefined && prev.off === undefined) return line
    restored = true
    return {
      ...line,
      ...(prev.price !== undefined ? { price: prev.price } : {}),
      ...(prev.percent !== undefined ? { percent: prev.percent } : {}),
      ...(prev.off !== undefined ? { off: prev.off } : {}),
    }
  })
  return restored ? { ...now, lines } : now
}

/**
 * receive() writes the remainder first. For the rights check only, put its missing
 * lines back in the original order. A partial quantity does not change a unit price.
 * Only an exact split may do this. Both submitted halves still face the price check.
 */
export function joinedReceipt(here: World, who: string, had: Buy, came: Buy, step: PendingStep[]): Buy {
  if (had.state !== 'draft' || came.state !== 'in' || came.lines.length >= had.lines.length) return came
  const rest = step.filter(one => one.of === 'buy' && !one.had && (one.whole as Buy | null)?.rest === had.id)
  const waiting = rest.length === 1 ? rest[0]!.whole as Buy : undefined
  if (waiting?.state !== 'draft' || waiting.order !== had.order || here.one('buy', waiting.id) !== waiting) return came
  const received = new Map(came.lines.map(line => [line.id, line]))
  const parts = partsOf(had, new Map(had.lines.map(line => [line.id, received.get(line.id)?.count ?? 0])))
  const goods = (lines: BuyLine[]) => lines.map(({ id, stock, count }) => [id, stock, count])
  if (!same(goods(parts.here), goods(came.lines)) || !same(goods(parts.rest), goods(waiting.lines))) return came
  const pending = new Map(keepBuyCosts(here, who, had, waiting).lines.map(line => [line.id, line]))
  return { ...came, lines: had.lines.map(line => received.get(line.id) ?? pending.get(line.id)!) }
}

/**
 * Part of a purchase came. Whoever wrote down what is still awaited may not have seen the supplier or the prices, so the
 * server takes those from the purchase itself, and shares what is off a line the way `receive` does. The one that came says
 * which purchase waits for the rest: what a supplier has left is counted along that.
 */
export function keepBuyRest(step: PendingStep[]): void {
  for (const edit of step) {
    const rest = edit.of === 'buy' && !edit.had ? (edit.whole as Buy | null) : null
    const from = rest?.rest ? step.find((one) => one.of === 'buy' && one.item === rest.rest) : undefined
    const had = from?.had as Buy | null | undefined, came = from?.whole as Buy | null | undefined
    if (!rest || !from || had?.state !== 'draft' || came?.state !== 'in') continue
    const parts = partsOf(had, new Map(had.lines.map((line) => [line.id, came.lines.find((one) => one.id === line.id)?.count ?? 0])))
    const kept = (line: BuyLine, some: BuyLine[]): BuyLine => {
      const asked = had.lines.find((one) => one.id === line.id && one.stock === line.stock)
      if (!asked) return line
      const { price: _price, percent: _percent, off: _off, supplierCode: _code, ...one } = line, off = some.find((each) => each.id === line.id)?.off
      return { ...one, ...(asked.price !== undefined ? { price: asked.price } : {}), ...(asked.percent !== undefined ? { percent: asked.percent } : {}), ...(off !== undefined ? { off } : {}), ...(asked.supplierCode !== undefined ? { supplierCode: asked.supplierCode } : {}) }
    }
    const { from: _from, ...others } = rest
    edit.whole = { ...others, ...(had.from ? { from: had.from } : {}), who: had.who, lines: rest.lines.map((line) => kept(line, parts.rest)) }
    from.whole = { ...came, remainingBuy: rest.id, lines: came.lines.map((line) => { const { off: _off, ...one } = line, off = parts.here.find((each) => each.id === line.id)?.off; return off !== undefined ? { ...one, off } : one }) }
    Object.assign(edit, slim(edit.had, edit.whole))
    Object.assign(from, slim(from.had, from.whole))
  }
}

/**
 * When a cost-blind receiver takes a priced purchase into stock (`draft -> in`),
 * their client created `batch` records without `cents`. Stamp each batch's landed unit cost
 * from the server's full purchase so COGS and stock valuation stay accurate while costs remain hidden from the receiver.
 */
export function stampBuyBatchCosts(here: World, who: string, step: PendingStep[]): void {
  const limits = limitsOf(here, here.one('person', who))
  if (!limits.length) return
  for (const one of step) {
    if (one.of !== 'buy') continue
    const was = one.had as Buy | null
    const now = one.whole as Buy | null
    if (!was || !now || was.state !== 'draft' || now.state !== 'in') continue
    if (!noPrices(here, limits, now)) continue
    const each = costs(now)
    for (let idx = 0; idx < now.lines.length; idx++) {
      const line = now.lines[idx]!
      const unit = each[idx]
      if (!line.batch || unit === undefined) continue
      const batchStep = step.find((s) => s.of === 'batch' && s.item === line.batch && s.whole)
      if (!batchStep) continue
      const b = batchStep.whole as Batch
      if (b.cents !== undefined || b.total !== undefined) continue
      const nextBatch: Batch = { ...b, cents: unit }
      batchStep.whole = nextBatch
      Object.assign(batchStep, slim(batchStep.had, nextBatch))
    }
  }
}

export const sees: SeesFor<typeof buying> = {
  supplierBank: (me, _one, { here }) => finance(here, me),
  supplierCredit: (me, _one, { here }) => finance(here, me),
  shipment: (me, _one, { here }) => finance(here, me),
  buy: (me, _one, { tills }) => tills(me),
  invoice: (me, _one, { tills }) => tills(me),
  rate: (me, _one, { inside }) => inside(me),
}

export { requests } from './requests.ts'

export const writes: WritesFor<typeof buying> = {
  supplierBank: () => 'server',
  supplierCredit: () => 'server',
  shipment: () => 'server',
  buy: ({ me, was, now, here, same }) => {
    if (!now) return was!.state === 'draft' || 'fixed'
    if (!same(was?.remainingBuy, now.remainingBuy)) return 'server'
    if (!same(was?.credits, now.credits)) return 'server'
    if (now.tops && !(same(was?.tops, now.tops) && was?.extra === now.extra) && !soundTops(now, here.one('house', 'house')!.currency)) return 'fixed'
    if (!was) return now.by === me.id && now.steps.every((one) => one.by === me.id) ? true : 'name'
    if (was.by !== now.by) return 'fixed'
    const last = was.steps.at(-1), back = last?.by === me.id && Date.now() - last.at < 3_600_000 && same(now.steps, was.steps.slice(0, -1))
    if (!back && !(same(now.steps.slice(0, was.steps.length), was.steps) && now.steps.slice(was.steps.length).every((one) => one.by === me.id) && (now.fixes ?? []).slice((was.fixes ?? []).length).every((one) => one.by === me.id))) return 'name'
    // Once it is in, the goods on it change only with a reason, in the name of whoever puts it right; within the hour they may take that back.
    const goods = (one: typeof now) => one.lines.map(({ id, stock, count }) => [id, stock, count]), had = was.fixes ?? [], has = now.fixes ?? [], taken = has.length === had.length - 1 && same(has, had.slice(0, -1)) && had.at(-1)!.by === me.id && Date.now() - had.at(-1)!.at < 3_600_000
    if (was.state === 'in' && !taken && !same(has.slice(0, had.length), had)) return 'fixed'
    return was.state === 'draft' || back ? true : (now.state !== 'draft' && (was.state === 'in' || now.state === 'off') && (same(goods(was), goods(now)) || (was.state === 'in' && now.state === 'in' && now.lines.length > 0 && (taken || has.length > had.length))) && was.currency === now.currency) || 'fixed'
  },
  invoice: ({ me, was, now, here, same }) => {
    if (!now) return !here.one('buy', was!.buy) || 'fixed'
    if (!was) return now.by === me.id || 'name'
    const buy = here.one('buy', was.buy), live = !!buy && buy.state !== 'off'
    return (was.by === now.by && was.file === now.file && was.name === now.name && (!live || (was.buy === now.buy && same(was.read, now.read) && same(was.took, now.took)))) || 'fixed'
  },
  rate: ({ me, was, now, here, isOwner }) => (!now || was || !goodRate(now, here.one('house', 'house')!.currency) ? 'fixed' : !isOwner(me) ? 'owner' : (now.by === me.id && !now.source) || 'name'),
}

export const forget: ForgetFor<typeof buying> = {
  supplierBank: 'open',
  supplierCredit: 'open',
  shipment: 'open',
  buy: 'open',
  invoice: 'open',
  rate: 'open',
}
