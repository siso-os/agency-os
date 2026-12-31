// Consolidated multi-purchase import shipments (`buying/`, built on top of `extras.ts`, `tops.ts`, `sums.ts`, `pay/abroad.ts`).
// Holds several purchases under one shipment with FX rate and shared freight/duty/port costs spread by value, weight or count
// (exact BigInt Hamilton split to the last minor unit). Draft purchases take their share directly into `tops`/`extra`;
// already-received purchases get a late-cost adjustment proposal rather than silently rewriting locked history.
import { newId, type Abroad, type Buy, type BuyFix, type BuyLine, type BuyTop, type Change, type Rate, type Trip } from '../base/model.ts'
import type { ServerHere } from '../base/server-kind.ts'
import { dayKey } from '../fields/values.ts'
import { atHome, freshOn, ratesOf, readRate } from '../pay/abroad.ts'
import { takesOf } from '../stock/load.ts'
import { allocateLandedCost, currency as isoCurrency, day as isoDay, minor, type Basis, type ChargeKind, type ReceiptLine } from '../shop-rules/index.ts'
import { finance } from './accounts.ts'
import type { Shipment, ShipmentAdjustment, ShipmentCost, ShipmentCostKind } from './kinds.ts'
import { costs as buyUnitCosts, lineSum } from './sums.ts'
import { WAYS, perOf, topsOf, topsSum } from './tops.ts'

export const COST_KINDS: readonly ShipmentCostKind[] = ['freight', 'duty', 'port', 'insurance', 'customs', 'inland', 'other']
const validDay = (value: string): boolean => { try { isoDay(value); return true } catch { return false } }
const validCurrency = (value: string): boolean => { try { isoCurrency(value); return true } catch { return false } }
const posInt = (n: unknown): n is number => {
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n <= 0) return false
  try { minor(BigInt(n), 1n); return true } catch { return false }
}
const chargeKindFor = (kind: ShipmentCostKind): ChargeKind =>
  kind === 'freight' ? 'freight'
    : kind === 'duty' || kind === 'customs' ? 'customs_duty'
    : kind === 'insurance' ? 'insurance'
    : 'handling'
const basisFor = (by: BuyTop['by']): Basis => (by === 'count' ? 'quantity' : by)
const weightKey = (buyId: string, lineId: string) => `${buyId}:${lineId}`

export function nextShipmentNumber(all: readonly Pick<Shipment, 'number'>[]): string {
  const max = Math.max(0, ...all.map((one) => Number(/(\d+)$/.exec(one.number)?.[1] ?? 0)))
  return `SH${String(max + 1).padStart(6, '0')}`
}

export interface ShipmentLineRef {
  buyId: string
  buyNumber: string
  buyState: Buy['state']
  lineId: string
  stock: string
  words: string
  count: number
  value: number
  kg?: number
}

export interface ShipmentPreview {
  costs: ShipmentCost[]
  lines: (ShipmentLineRef & { share: number; byCost: Record<string, number>; mode: 'direct' | 'proposal' })[]
  buys: { buyId: string; buyNumber: string; state: Buy['state']; share: number; mode: 'direct' | 'proposal' }[]
  total: number
  directTotal: number
  proposalTotal: number
}

function lineWeightKg(here: ServerHere, shipment: Shipment, buyId: string, line: BuyLine): number | undefined {
  const override = shipment.weights?.[weightKey(buyId, line.id)]
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) return override
  if (typeof line.kg === 'number' && Number.isFinite(line.kg) && line.kg > 0) return line.kg
  const row = here.one('row', line.stock)
  const table = row ? here.one('table', row.table) : undefined
  const kg = row && table ? takesOf(table, row).kg : undefined
  return typeof kg === 'number' && Number.isFinite(kg) && kg > 0 ? kg : undefined
}

function shipmentLines(here: ServerHere, shipment: Shipment): ShipmentLineRef[] {
  const refs: ShipmentLineRef[] = []
  const buys = shipment.buys
    .map((id) => here.one('buy', id))
    .filter((b): b is Buy => !!b && b.state !== 'off')
    .sort((a, z) => a.id.localeCompare(z.id))
  for (const buy of buys) {
    for (const line of [...buy.lines].sort((a, z) => a.id.localeCompare(z.id))) {
      if (!(line.count > 0)) continue
      let value = 0
      try { value = lineSum(line) ?? 0 } catch { value = 0 }
      const kg = lineWeightKg(here, shipment, buy.id, line)
      refs.push({
        buyId: buy.id,
        buyNumber: buy.number,
        buyState: buy.state,
        lineId: line.id,
        stock: line.stock,
        words: line.words,
        count: line.count,
        value,
        ...(kg !== undefined ? { kg } : {}),
      })
    }
  }
  return refs
}

/** Pure dry-run allocation of all pending shipment costs across every live purchase line in the shipment. */
export function previewShipment(here: ServerHere, shipment: Shipment): { ok: true; preview: ShipmentPreview } | { ok: false; error: string; missingWeight?: string[] } {
  const pending = shipment.costs.filter((c) => c.state === 'pending')
  const refs = shipmentLines(here, shipment)
  if (!pending.length) {
    return { ok: true, preview: { costs: [], lines: [], buys: [], total: 0, directTotal: 0, proposalTotal: 0 } }
  }
  if (!refs.length) return { ok: false, error: 'no_purchase_lines' }

  const byLine = refs.map(() => ({ share: 0, byCost: {} as Record<string, number> }))
  const byBuy = new Map<string, { buyId: string; buyNumber: string; state: Buy['state']; share: number; mode: 'direct' | 'proposal' }>()
  for (const r of refs) {
    if (!byBuy.has(r.buyId)) {
      byBuy.set(r.buyId, { buyId: r.buyId, buyNumber: r.buyNumber, state: r.buyState, share: 0, mode: r.buyState === 'draft' ? 'direct' : 'proposal' })
    }
  }

  let total = 0
  for (const cost of pending) {
    if (cost.by === 'weight') {
      const missing = refs.filter((r) => r.kg === undefined).map((r) => weightKey(r.buyId, r.lineId))
      if (missing.length) return { ok: false, error: 'missing_weight', missingWeight: missing }
    }
    const active = refs.flatMap((r, i) => {
      const measure = cost.by === 'value' ? r.value : cost.by === 'count' ? r.count : r.kg! * r.count
      return measure > 0 ? [{ r, i }] : []
    })
    if (!active.length) return { ok: false, error: 'zero_weight' }
    const receiptLines: ReceiptLine[] = active.map(({ r }) => ({
      lineId: weightKey(r.buyId, r.lineId),
      valueMinor: cost.by === 'value' ? BigInt(r.value) : BigInt(Math.max(1, r.value)),
      quantity: BigInt(Math.max(1, Math.round(r.count * 10_000))),
      ...(cost.by === 'weight' ? { weight: BigInt(Math.max(1, Math.round(r.kg! * r.count * 10_000))) } : {}),
    }))
    let allocation: ReturnType<typeof allocateLandedCost>
    try {
      allocation = allocateLandedCost(receiptLines, [{
        kind: chargeKindFor(cost.kind),
        basis: basisFor(cost.by),
        amountMinor: minor(BigInt(cost.cents)),
      }])
    } catch { return { ok: false, error: 'zero_weight' } }
    refs.forEach((_r, i) => { byLine[i]!.byCost[cost.id] = 0 })
    active.forEach(({ r, i }, idx) => {
      const part = Number(allocation.lines[idx]!.allocatedMinor)
      byLine[i]!.share += part
      byLine[i]!.byCost[cost.id] = part
      byBuy.get(r.buyId)!.share += part
    })
    total += cost.cents
  }

  const lines = refs.map((r, i) => ({
    ...r,
    share: byLine[i]!.share,
    byCost: byLine[i]!.byCost,
    mode: r.buyState === 'draft' ? ('direct' as const) : ('proposal' as const),
  }))
  const buys = [...byBuy.values()]
  const directTotal = buys.filter((b) => b.mode === 'direct').reduce((n, b) => n + b.share, 0)
  const proposalTotal = buys.filter((b) => b.mode === 'proposal').reduce((n, b) => n + b.share, 0)
  return { ok: true, preview: { costs: pending, lines, buys, total, directTotal, proposalTotal } }
}

function resolveFx(
  here: ServerHere,
  home: string,
  currency: string,
  day: string,
  explicitRate: string | undefined,
  explicitPer: Rate['per'] | undefined,
  shipmentRate: Shipment['rate'],
  shipmentCurrency: string,
): { rate: string; per: Rate['per']; on: string } | undefined {
  if (currency === home) return undefined
  const lang = here.one('house', 'house')?.lang ?? 'en'
  if (explicitRate !== undefined && explicitRate.trim()) {
    const clean = readRate(explicitRate, lang)
    if (!clean) return undefined
    return { rate: clean, per: explicitPer ?? perOf(home), on: day }
  }
  if (shipmentRate && shipmentCurrency === currency) return shipmentRate
  const fresh = freshOn(ratesOf(here), currency, day)
  return fresh ? { rate: fresh.rate, per: fresh.per, on: fresh.from } : undefined
}

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

/** Server handler for POST /modules/buying/shipments. */
export async function shipmentsCall(
  here: ServerHere,
  who: string,
  body: Record<string, unknown>,
  commit: (changes: Change[]) => Promise<boolean>,
  now = Date.now(),
): Promise<Response> {
  const me = here.one('person', who)
  if (!finance(here, me)) return reply({ error: 'forbidden' }, 403)
  const house = here.one('house', 'house')
  const home = house?.currency ?? 'VND'
  const today = dayKey(now)
  const action = body.action

  if (action === 'list') {
    const items = [...here.all('shipment')].sort((a, z) => z.at - a.at || z.id.localeCompare(a.id))
    return reply({ items })
  }

  if (action === 'create') {
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : ''
    if (!name) return reply({ error: 'name_required' }, 400)
    const day = typeof body.day === 'string' && body.day.trim() ? body.day.trim() : today
    if (!validDay(day)) return reply({ error: 'invalid_day' }, 400)
    const rawCurrency = typeof body.currency === 'string' ? body.currency.trim() : ''
    if (body.currency !== undefined && rawCurrency && !validCurrency(rawCurrency)) return reply({ error: 'invalid_currency' }, 400)
    const currency = rawCurrency || home
    const rateInput = typeof body.rate === 'string' ? body.rate : undefined
    const perInput = body.per === 'ours' || body.per === 'theirs' ? body.per : undefined
    let rate: Shipment['rate']
    if (currency !== home) {
      rate = resolveFx(here, home, currency, day, rateInput, perInput, undefined, currency)
      if (rateInput && !rate) return reply({ error: 'invalid_rate' }, 422)
    }
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 500) : undefined
    const shipment: Shipment = {
      id: newId(),
      number: nextShipmentNumber(here.all('shipment')),
      name,
      state: 'open',
      day,
      currency,
      ...(rate ? { rate } : {}),
      buys: [],
      costs: [],
      adjustments: [],
      ...(note ? { note } : {}),
      steps: [{ to: 'open', by: who, at: now }],
      by: who,
      at: now,
    }
    await commit([{ id: newId(), of: 'shipment', item: shipment.id, was: null, now: shipment, by: who, at: now }])
    return reply({ shipment })
  }

  const shipmentId = typeof body.shipmentId === 'string' ? body.shipmentId.trim() : ''
  const shipment = here.one('shipment', shipmentId)
  if (!shipment) return reply({ error: 'not_found' }, 404)

  if (action === 'preview') {
    const out = previewShipment(here, shipment)
    return out.ok ? reply(out.preview) : reply({ error: out.error, ...(out.missingWeight ? { missingWeight: out.missingWeight } : {}) }, 400)
  }

  if (action === 'attach') {
    if (shipment.state !== 'open') return reply({ error: 'not_open' }, 409)
    const buyId = typeof body.buyId === 'string' ? body.buyId.trim() : ''
    const buy = here.one('buy', buyId)
    if (!buy) return reply({ error: 'buy_not_found' }, 404)
    if (buy.state === 'off') return reply({ error: 'buy_cancelled' }, 400)
    if (shipment.buys.includes(buy.id)) return reply({ shipment })
    const other = here.all('shipment').find((s) => s.id !== shipment.id && s.state !== 'cancelled' && s.buys.includes(buy.id))
    if (other) return reply({ error: 'already_in_shipment', shipment: other.number }, 409)
    const next: Shipment = { ...shipment, buys: [...shipment.buys, buy.id] }
    await commit([{ id: newId(), of: 'shipment', item: shipment.id, was: shipment, now: next, by: who, at: now }])
    return reply({ shipment: next })
  }

  if (action === 'detach') {
    if (shipment.state !== 'open') return reply({ error: 'not_open' }, 409)
    const buyId = typeof body.buyId === 'string' ? body.buyId.trim() : ''
    if (!shipment.buys.includes(buyId)) return reply({ error: 'not_attached' }, 404)
    const buy = here.one('buy', buyId)
    const hasPosted = buy?.tops?.some((t) => t.id.startsWith(`sh-${shipment.id}-`)) || shipment.adjustments.some((a) => a.buy === buyId)
    if (hasPosted) return reply({ error: 'already_allocated' }, 409)
    const next: Shipment = { ...shipment, buys: shipment.buys.filter((id) => id !== buyId) }
    await commit([{ id: newId(), of: 'shipment', item: shipment.id, was: shipment, now: next, by: who, at: now }])
    return reply({ shipment: next })
  }

  if (action === 'set_weights') {
    if (shipment.state !== 'open') return reply({ error: 'not_open' }, 409)
    if (!body.weights || typeof body.weights !== 'object' || Array.isArray(body.weights)) return reply({ error: 'invalid_weights' }, 400)
    const weights: Record<string, number> = { ...(shipment.weights ?? {}) }
    for (const [k, v] of Object.entries(body.weights as Record<string, unknown>)) {
      if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return reply({ error: 'invalid_weight', key: k }, 422)
      weights[k] = v
    }
    const next: Shipment = { ...shipment, weights }
    await commit([{ id: newId(), of: 'shipment', item: shipment.id, was: shipment, now: next, by: who, at: now }])
    return reply({ shipment: next })
  }

  if (action === 'add_cost') {
    if (shipment.state !== 'open') return reply({ error: 'not_open' }, 409)
    const kind = body.kind
    if (typeof kind !== 'string' || !COST_KINDS.includes(kind as ShipmentCostKind)) return reply({ error: 'invalid_kind' }, 422)
    const by = body.by
    if (typeof by !== 'string' || !WAYS.includes(by as BuyTop['by'])) return reply({ error: 'invalid_basis' }, 422)
    if (!posInt(body.amount)) return reply({ error: 'invalid_amount' }, 400)
    const rawCurrency = typeof body.currency === 'string' ? body.currency.trim() : ''
    if (body.currency !== undefined && rawCurrency && !validCurrency(rawCurrency)) return reply({ error: 'invalid_currency' }, 400)
    const currency = rawCurrency || shipment.currency
    const day = typeof body.day === 'string' && body.day.trim() ? body.day.trim() : shipment.day
    if (!validDay(day)) return reply({ error: 'invalid_day' }, 400)
    const words = (typeof body.words === 'string' ? body.words.trim() : '').slice(0, 100) || kind

    let cents = body.amount
    let of: Abroad | undefined
    if (currency !== home) {
      const rateInput = typeof body.rate === 'string' ? body.rate : undefined
      const perInput = body.per === 'ours' || body.per === 'theirs' ? body.per : undefined
      const fx = resolveFx(here, home, currency, day, rateInput, perInput, shipment.rate, shipment.currency)
      if (!fx) return reply({ error: 'missing_rate' }, 400)
      cents = atHome(body.amount, home, { currency, rate: fx.rate, per: fx.per })
      if (!posInt(cents)) return reply({ error: 'invalid_amount' }, 400)
      of = { currency, cents: body.amount, rate: fx.rate, per: fx.per, on: fx.on }
    }
    const cost: ShipmentCost = {
      id: newId(),
      kind: kind as ShipmentCostKind,
      words,
      cents,
      by: by as BuyTop['by'],
      ...(of ? { of } : {}),
      day,
      state: 'pending',
      byWho: who,
      at: now,
    }
    const next: Shipment = { ...shipment, costs: [...shipment.costs, cost] }
    await commit([{ id: newId(), of: 'shipment', item: shipment.id, was: shipment, now: next, by: who, at: now }])
    return reply({ cost, shipment: next })
  }

  if (action === 'remove_cost') {
    if (shipment.state !== 'open') return reply({ error: 'not_open' }, 409)
    const costId = typeof body.costId === 'string' ? body.costId.trim() : ''
    const existing = shipment.costs.find((c) => c.id === costId)
    if (!existing) return reply({ error: 'cost_not_found' }, 404)
    if (existing.state !== 'pending') return reply({ error: 'cost_already_posted' }, 409)
    const next: Shipment = { ...shipment, costs: shipment.costs.map((c) => (c.id === costId ? { ...c, state: 'removed' } : c)) }
    await commit([{ id: newId(), of: 'shipment', item: shipment.id, was: shipment, now: next, by: who, at: now }])
    return reply({ shipment: next })
  }

  if (action === 'post') {
    if (shipment.state !== 'open') return reply({ error: 'not_open' }, 409)
    const pending = shipment.costs.filter((c) => c.state === 'pending')
    if (!pending.length) return reply({ error: 'no_pending_costs' }, 400)
    const out = previewShipment(here, shipment)
    if (!out.ok) return reply({ error: out.error, ...(out.missingWeight ? { missingWeight: out.missingWeight } : {}) }, 400)

    const { preview } = out
    const changes: Change[] = []
    const newAdjustments: ShipmentAdjustment[] = []

    // Apply per purchase: draft purchases get BuyTops directly; received purchases get proposed adjustments.
    for (const b of preview.buys) {
      const buy = here.one('buy', b.buyId)
      if (!buy || buy.state === 'off') continue
      const buyLines = preview.lines.filter((l) => l.buyId === buy.id)
      if (buy.state === 'draft') {
        const currentTops = topsOf(buy)
        const addedTops: BuyTop[] = []
        for (const cost of pending) {
          const buyShare = buyLines.reduce((sum, l) => sum + (l.byCost[cost.id] ?? 0), 0)
          if (buyShare <= 0) continue
          addedTops.push({ id: `sh-${shipment.id}-${cost.id}`, words: `${shipment.number} ${cost.words}`.slice(0, 100), cents: buyShare, by: cost.by })
        }
        if (addedTops.length) {
          const allTops = [...currentTops, ...addedTops]
          const needWeight = pending.some((c) => c.by === 'weight')
          const nextLines = needWeight
            ? buy.lines.map((line) => {
                const kg = lineWeightKg(here, shipment, buy.id, line)
                return kg !== undefined ? { ...line, kg } : line
              })
            : buy.lines
          const nextBuy: Buy = { ...buy, lines: nextLines, tops: allTops, extra: topsSum(allTops) }
          changes.push({ id: newId(), of: 'buy', item: buy.id, was: buy, now: nextBuy, by: who, at: now })
        }
      } else if (buy.state === 'in') {
        for (const cost of pending) {
          const perLine = buyLines
            .map((l) => ({ lineId: l.lineId, stock: l.stock, cents: l.byCost[cost.id] ?? 0 }))
            .filter((l) => l.cents > 0)
          const sum = perLine.reduce((n, l) => n + l.cents, 0)
          if (sum <= 0) continue
          newAdjustments.push({
            id: newId(),
            costId: cost.id,
            buy: buy.id,
            buyNumber: buy.number,
            cents: sum,
            lines: perLine,
            state: 'proposed',
            by: who,
            at: now,
          })
        }
      }
    }

    const postedIds = new Set(pending.map((c) => c.id))
    const nextShipment: Shipment = {
      ...shipment,
      costs: shipment.costs.map((c) => (postedIds.has(c.id) ? { ...c, state: 'posted' } : c)),
      adjustments: [...shipment.adjustments, ...newAdjustments],
    }
    changes.unshift({ id: newId(), of: 'shipment', item: shipment.id, was: shipment, now: nextShipment, by: who, at: now })
    await commit(changes)
    return reply({
      shipment: nextShipment,
      postedCosts: pending.length,
      directTotal: preview.directTotal,
      proposalTotal: preview.proposalTotal,
      adjustments: newAdjustments,
    })
  }

  if (action === 'close' || action === 'reopen' || action === 'cancel') {
    const why = typeof body.why === 'string' && body.why.trim() ? body.why.trim().slice(0, 300) : undefined
    if (action === 'close') {
      if (shipment.state !== 'open') return reply({ error: 'not_open' }, 409)
      const next: Shipment = { ...shipment, state: 'closed', steps: [...shipment.steps, { to: 'closed', by: who, at: now, ...(why ? { why } : {}) }] }
      await commit([{ id: newId(), of: 'shipment', item: shipment.id, was: shipment, now: next, by: who, at: now }])
      return reply({ shipment: next })
    }
    if (action === 'reopen') {
      if (shipment.state !== 'closed') return reply({ error: 'not_closed' }, 409)
      const next: Shipment = { ...shipment, state: 'open', steps: [...shipment.steps, { to: 'open', by: who, at: now, ...(why ? { why } : {}) }] }
      await commit([{ id: newId(), of: 'shipment', item: shipment.id, was: shipment, now: next, by: who, at: now }])
      return reply({ shipment: next })
    }
    // cancel
    if (shipment.state !== 'open') return reply({ error: 'not_open' }, 409)
    if (shipment.costs.some((c) => c.state === 'posted')) return reply({ error: 'has_posted_costs' }, 409)
    const next: Shipment = { ...shipment, state: 'cancelled', steps: [...shipment.steps, { to: 'cancelled', by: who, at: now, ...(why ? { why } : {}) }] }
    await commit([{ id: newId(), of: 'shipment', item: shipment.id, was: shipment, now: next, by: who, at: now }])
    return reply({ shipment: next })
  }

  if (action === 'decide_adjustment') {
    const adjustmentId = typeof body.adjustmentId === 'string' ? body.adjustmentId.trim() : ''
    const approve = body.approve
    if (typeof approve !== 'boolean') return reply({ error: 'invalid_decision' }, 400)
    const adj = shipment.adjustments.find((a) => a.id === adjustmentId)
    if (!adj) return reply({ error: 'adjustment_not_found' }, 404)
    if (adj.state !== 'proposed') return reply({ error: 'already_decided' }, 409)
    const why = typeof body.why === 'string' && body.why.trim() ? body.why.trim().slice(0, 300) : undefined
    if (!approve && !why) return reply({ error: 'reason_required' }, 422)

    const changes: Change[] = []
    if (approve) {
      const buy = here.one('buy', adj.buy)
      if (!buy || buy.state !== 'in') return reply({ error: 'buy_not_received' }, 409)
      const cost = shipment.costs.find((c) => c.id === adj.costId)
      const currentTops = topsOf(buy)
      const nextTops: BuyTop[] = [
        ...currentTops,
        { id: `sh-${shipment.id}-${adj.costId}`, words: `${shipment.number} ${cost?.words ?? 'late cost'}`.slice(0, 100), cents: adj.cents, by: cost?.by ?? 'value' },
      ]
      const nextLines = cost?.by === 'weight'
        ? buy.lines.map((line) => {
            const kg = lineWeightKg(here, shipment, buy.id, line)
            return kg !== undefined ? { ...line, kg } : line
          })
        : buy.lines
      const fix: BuyFix = {
        by: who,
        at: now,
        why: why || `${shipment.number}: late import cost`,
        was: {
          day: buy.day,
          ...(buy.due ? { due: buy.due } : {}),
          ...(buy.bill ? { bill: buy.bill } : {}),
          ...(buy.note ? { note: buy.note } : {}),
          ...(buy.off ? { off: buy.off } : {}),
          ...(buy.extra ? { extra: buy.extra } : {}),
          ...(buy.tops ? { tops: buy.tops } : {}),
          ...(buy.vat ? { vat: buy.vat } : {}),
          prices: Object.fromEntries(buy.lines.map((one) => [one.id, one.price])),
        },
      }
      const nextBuy: Buy = { ...buy, lines: nextLines, tops: nextTops, extra: topsSum(nextTops), fixes: [...(buy.fixes ?? []), fix] }
      changes.push({ id: newId(), of: 'buy', item: buy.id, was: buy, now: nextBuy, by: who, at: now })

      // Emit cost-adjustment Trip for each line that has a live stock batch so FIFO valuation reflects the approved late cost.
      const newCosts = buyUnitCosts(nextBuy)
      nextBuy.lines.forEach((line, idx) => {
        const cents = newCosts[idx]
        if (!line.batch || cents === undefined) return
        const trip: Trip = {
          id: newId(),
          row: line.stock,
          batch: line.batch,
          do: 'cost',
          n: 0,
          on: today,
          at: now,
          by: who,
          cents,
          why: `${shipment.number}: ${cost?.words ?? 'late cost'}`,
        }
        changes.push({ id: newId(), of: 'trip', item: trip.id, was: null, now: trip, by: who, at: now })
      })
    }

    const nextShipment: Shipment = {
      ...shipment,
      adjustments: shipment.adjustments.map((a) =>
        a.id === adj.id
          ? { ...a, state: approve ? 'approved' : 'rejected', decidedBy: who, decidedAt: now, ...(why ? { why } : {}) }
          : a,
      ),
    }
    changes.unshift({ id: newId(), of: 'shipment', item: shipment.id, was: shipment, now: nextShipment, by: who, at: now })
    await commit(changes)
    return reply({ shipment: nextShipment })
  }

  return reply({ error: 'unknown_action' }, 400)
}
