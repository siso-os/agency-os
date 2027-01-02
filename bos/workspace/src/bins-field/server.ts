// origin: siso build. Server-only sight, write, erasure rules and API routes for Warehouse bins (`/api/bins*`) and Pre-delivery site-readiness photo gate (`/api/site-ready*`). Never imported by the browser.
import type { ForgetFor, ModuleRequest, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { binsField } from './kinds.ts'
import {
  listBins,
  pickFromBin,
  planBindPlacement,
  planRegisterBin,
  putAwayToBin,
  suggestPickPlan,
  type BinFailure,
} from './bins.ts'
import {
  evaluateDispatchReadiness,
  listSiteReadiness,
  planOwnerOverride,
  planRecordSiteReadiness,
  type SiteReadyFailure,
} from './site-ready.ts'

const noStore = { 'cache-control': 'no-store' }
const jsonRes = (body: unknown, status = 200) => Response.json(body, { status, headers: noStore })
const failRes = (failure: BinFailure | SiteReadyFailure) =>
  jsonRes(
    {
      ok: false,
      error: failure.error,
      why: failure.why,
      ...('details' in failure && failure.details ? { details: failure.details } : {}),
    },
    failure.status,
  )

export const sees: SeesFor<typeof binsField> = {
  warehouseBin: (me, _one, { inside }) => inside(me),
  binPlacement: (me, _one, { inside }) => inside(me),
  siteReadiness: (me, one, { tills, here, sees: seesThing }) => {
    if (!tills(me)) return false
    const order = here.one('order', one.orderId)
    return !order || seesThing(here, me.id, 'order', order)
  },
}

// Mutations are strictly server-validated through `/api/bins*` and `/api/site-ready*`.
export const writes: WritesFor<typeof binsField> = {
  warehouseBin: () => 'server',
  binPlacement: () => 'server',
  siteReadiness: () => 'server',
}

export const forget: ForgetFor<typeof binsField> = {
  warehouseBin: 'open',
  binPlacement: 'open',
  siteReadiness: { via: ['order:orderId'], fields: '*' },
}

export const requests: ModuleRequest[] = [
  {
    method: 'GET',
    path: '/bins',
    who: 'person',
    run({ here, query }) {
      const warehouse = query.get('warehouse')?.trim() || undefined
      const zone = query.get('zone')?.trim() || undefined
      const sku = query.get('sku')?.trim() || undefined
      const activeParam = query.get('activeOnly')?.trim()
      const activeOnly = activeParam === '1' || activeParam === 'true'
      return {
        value: {
          ok: true,
          ...listBins(here, {
            ...(warehouse ? { warehouse } : {}),
            ...(zone ? { zone } : {}),
            ...(sku ? { sku } : {}),
            ...(activeOnly ? { activeOnly: true } : {}),
          }),
        },
      }
    },
  },
  {
    method: 'POST',
    path: '/bins',
    who: 'person',
    write: 'direct',
    async run({ here, who, body, commit }) {
      const plan = planRegisterBin(here, who, {
        ...(body.code !== undefined ? { code: body.code as string } : {}),
        ...(body.warehouse !== undefined ? { warehouse: body.warehouse as string } : {}),
        ...(body.zone !== undefined ? { zone: body.zone as string } : {}),
        ...(body.aisle !== undefined ? { aisle: body.aisle as string } : {}),
        ...(body.shelf !== undefined ? { shelf: body.shelf as string } : {}),
        ...(body.bin !== undefined ? { bin: body.bin as string } : {}),
        capacity: body.capacity as number,
        ...(body.active !== undefined ? { active: body.active as boolean } : {}),
        ...(body.createOnly === true ? { createOnly: true } : {}),
      })
      if (!plan.ok) return { response: failRes(plan) }
      if (commit && plan.changes.length) await commit(plan.changes)
      return { response: jsonRes({ ok: true, created: plan.created, bin: plan.bin }, plan.created ? 201 : 200) }
    },
  },
  {
    method: 'POST',
    path: '/bins/placements',
    who: 'person',
    write: 'direct',
    async run({ here, who, body, commit }) {
      const plan = planBindPlacement(here, who, {
        sku: body.sku as string,
        binCode: body.binCode as string,
        ...(body.warehouse !== undefined ? { warehouse: body.warehouse as string } : {}),
        qty: body.qty as number,
      })
      if (!plan.ok) return { response: failRes(plan) }
      if (commit && plan.changes.length) await commit(plan.changes)
      return { value: { ok: true, placement: plan.placement, bin: plan.bin } }
    },
  },
  {
    method: 'POST',
    path: '/bins/put-away',
    who: 'person',
    write: 'direct',
    async run({ here, who, body, commit }) {
      const plan = putAwayToBin(here, who, {
        sku: body.sku as string,
        binCode: body.binCode as string,
        ...(body.warehouse !== undefined ? { warehouse: body.warehouse as string } : {}),
        qty: body.qty as number,
      })
      if (!plan.ok) return { response: failRes(plan) }
      if (commit && plan.changes.length) await commit(plan.changes)
      return { value: { ok: true, placement: plan.placement, bin: plan.bin, movedQty: plan.movedQty } }
    },
  },
  {
    method: 'POST',
    path: '/bins/pick',
    who: 'person',
    write: 'direct',
    async run({ here, who, body, commit }) {
      const plan = pickFromBin(here, who, {
        sku: body.sku as string,
        binCode: body.binCode as string,
        ...(body.warehouse !== undefined ? { warehouse: body.warehouse as string } : {}),
        qty: body.qty as number,
      })
      if (!plan.ok) return { response: failRes(plan) }
      if (commit && plan.changes.length) await commit(plan.changes)
      return { value: { ok: true, placement: plan.placement, bin: plan.bin, pickedQty: plan.pickedQty } }
    },
  },
  {
    method: 'GET',
    path: '/bins/pick-plan',
    who: 'person',
    run({ here, query }) {
      const sku = query.get('sku') ?? ''
      const rawQty = query.get('qty') ?? ''
      const qty = /^\d+$/.test(rawQty) ? Number(rawQty) : Number.NaN
      const warehouse = query.get('warehouse')?.trim() || undefined
      const plan = suggestPickPlan(here, { sku, qty, ...(warehouse ? { warehouse } : {}) })
      if (!plan.ok) return { response: failRes(plan) }
      return { value: plan }
    },
  },
  {
    method: 'POST',
    path: '/bins/pick-plan',
    who: 'person',
    run({ here, body }) {
      const plan = suggestPickPlan(here, {
        sku: body.sku as string,
        qty: body.qty as number,
        ...(body.warehouse !== undefined ? { warehouse: body.warehouse as string } : {}),
      })
      if (!plan.ok) return { response: failRes(plan) }
      return { value: plan }
    },
  },
  {
    method: 'GET',
    path: '/site-ready',
    who: 'person',
    run({ here, query }) {
      const orderId = query.get('orderId')?.trim() || undefined
      const inspections = listSiteReadiness(here, orderId)
      return {
        value: {
          ok: true,
          inspections,
          ...(orderId ? { evaluation: evaluateDispatchReadiness(here, orderId) } : {}),
        },
      }
    },
  },
  {
    method: 'POST',
    path: '/site-ready',
    who: 'person',
    write: 'direct',
    async run({ here, who, body, commit }) {
      const plan = planRecordSiteReadiness(here, who, {
        orderId: body.orderId as string,
        inspector: body.inspector as string,
        siteAddress: body.siteAddress as string,
        dimensionsVerified: body.dimensionsVerified as boolean,
        accessClear: body.accessClear as boolean,
        utilitiesReady: body.utilitiesReady as boolean,
        customerConfirmed: body.customerConfirmed as boolean,
        photos: body.photos as unknown[],
        ...(body.ownerOverride !== undefined ? { ownerOverride: body.ownerOverride } : {}),
      })
      if (!plan.ok) return { response: failRes(plan) }
      if (commit && plan.changes.length) await commit(plan.changes)
      return {
        response: jsonRes(
          { ok: true, created: plan.created, inspection: plan.inspection, evaluation: plan.evaluation },
          plan.created ? 201 : 200,
        ),
      }
    },
  },
  {
    method: 'GET',
    path: '/site-ready/evaluate',
    who: 'person',
    run({ here, query }) {
      const orderId = query.get('orderId') ?? ''
      const evaluation = evaluateDispatchReadiness(here, orderId)
      return { value: { ok: true, ...evaluation } }
    },
  },
  {
    method: 'POST',
    path: '/site-ready/evaluate',
    who: 'person',
    run({ here, body }) {
      const orderId = typeof body.orderId === 'string' ? body.orderId : ''
      const evaluation = evaluateDispatchReadiness(here, orderId)
      return { value: { ok: true, ...evaluation } }
    },
  },
  {
    method: 'POST',
    path: '/site-ready/override',
    who: 'person',
    write: 'direct',
    async run({ here, who, body, commit }) {
      const actor = here.one('person', who)
      const plan = planOwnerOverride(here, actor, {
        orderId: body.orderId as string,
        overrideReason: body.overrideReason as string,
        ...(body.approvedBy !== undefined ? { approvedBy: body.approvedBy as string } : {}),
      })
      if (!plan.ok) return { response: failRes(plan) }
      if (commit && plan.changes.length) await commit(plan.changes)
      return { value: { ok: true, inspection: plan.inspection, evaluation: plan.evaluation } }
    },
  },
]
