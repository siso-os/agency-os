// origin: siso build. Server-only rules for Deliveries (`parcel`, `report`): who sees, who writes, carrier quotes and customer erasure. Never imported by the browser.
import type { ForgetFor, ModuleRequest, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { Why } from '../base/kind.ts'
import type { CodDiscrepancyState, CodPayoutInputRow, ReturnCondition, deliver } from './kinds.ts'
import { siteCheckBlocks } from '../after/site-check.ts'
import { tillOf } from '../order-rules/pay.ts'
import { CARRIER_ALLOWED_HOSTS, assertCarrierBaseUrl } from './carriers/adapter.ts'
import {
  ALL_COD_STATES,
  canViewCodReconcile,
  planCodBatchImport,
  planConfirmReturnReceipt,
  planRecordCodDispute,
  reconcileCodAndReturns,
  wrongCodBatch,
  wrongCodDispute,
  type CodStop,
} from './cod-reconcile.ts'
import { collection, wrongFreeShip } from './collection.ts'
import { compareCarriers, parseQuoteAsk } from './quote.ts'
import { wrongFleetCost, wrongFleetTrip, wrongVehicle, type FleetNo, type FleetWhy } from './fleet.ts'
import { roleOf } from './review.ts'
import { carriersOf, wrongParcel } from './parcel.ts'
import { wrongReport } from './report.ts'

const COD_STATUS: Record<CodStop, number> = {
  forbidden: 403,
  not_found: 404,
  invalid_input: 400,
  reason_required: 400,
  invalid_state: 409,
  already_confirmed: 409,
  no_discrepancy: 409,
}

const codFail = (stop: CodStop, extra?: Record<string, unknown>) =>
  Response.json({ ok: false, why: stop, ...extra }, { status: COD_STATUS[stop], headers: { 'cache-control': 'no-store' } })

/** The few words every module shares, for what the fleet's rules said more finely. `fleet-no.ts` says the finer one to whoever pressed. */
const SHARED: Partial<Record<FleetWhy, Why>> = {
  name: 'name', agent: 'agent', twin: 'alike', owner: 'owner', own: 'own', road: 'busy', busy: 'busy', driving: 'busy', elsewhere: 'busy',
  resting: 'unready', papers: 'unready', warn: 'unready', site: 'unready', parcel: 'unready',
  plate: 'unfilled', clock: 'unfilled', until: 'unfilled', issued: 'unfilled', holder: 'unfilled', who: 'unfilled', place: 'unfilled', start: 'unfilled', end: 'unfilled', called: 'unfilled', day: 'unfilled', sum: 'unfilled', litres: 'unfilled', meter: 'unfilled', why: 'unfilled',
}
const fleetWhy = (stop: FleetNo | undefined): true | Why => (stop ? (SHARED[stop.is] ?? 'fixed') : true)

const ALL_CARRIER_HOSTS = Object.values(CARRIER_ALLOWED_HOSTS).flat()
const isCarrierTestEnv = (env?: (name: string) => string | undefined): boolean => {
  if (!env) return false
  if (env('LIVE') === '1' || env('NODE_ENV') === 'production') return false
  return env('VITEST') === 'true' || env('NODE_ENV') === 'test'
}

export const sees: SeesFor<typeof deliver> = {
  parcel: (me, one, { tills, here, sees: seesThing }) => {
    if (!tills(me)) return false
    const order = here.one('order', one.order)
    return !order || seesThing(here, me.id, 'order', order)
  },
  report: (me, one, { books, here }) => one.of === 'carrier' ? !!roleOf(here, me) : books(here, me),
  codBatch: (me, _one, { here }) => canViewCodReconcile(here, me),
  codDispute: (me, _one, { here }) => canViewCodReconcile(here, me),
  vehicle: (me, _one, { tills }) => tills(me),
  fleetTrip: (me, _one, { tills }) => tills(me),
  fleetCost: (me, one, { books, here, isOwner }) => isOwner(me) || books(here, me) || one.by === me.id,
}

export const writes: WritesFor<typeof deliver> = {
  parcel: ({ me, was, now, here }) => {
    const stop = wrongParcel(was, now, me.id)
    if (stop || !now) return stop ?? 'fixed'
    if (!was || (was.state === 'made' && now.state !== 'made' && now.state !== 'off')) {
      const order = here.one('order', now.order)
      if (!order || order.currency !== now.currency) return 'fixed'
      if (siteCheckBlocks(here, order.id)) return 'unready'
      const due = collection(order, tillOf(here).order(order).owes, now.cod)
      if (due.stop || now.cod !== due.cod || (now.buyerFee ?? 0) !== due.buyerFee) return 'fixed'
      if (!was) {
        const badFree = wrongFreeShip(here, order, now.freeShip, me.id)
        if (badFree) return badFree
      }
    }
    return true
  },
  report: ({ me, was, now, here }) => {
    if (!was && now?.of === 'carrier' && here.all('report').some(one => one.mark === now.mark)) return 'fixed'
    return wrongReport(was, now, me, roleOf(here, me)) ?? true
  },
  codBatch: ({ me, was, now, here }) => wrongCodBatch(here, me, was, now),
  codDispute: ({ me, was, now, here }) => wrongCodDispute(here, me, was, now),
  vehicle: ({ me, was, now, here }) => fleetWhy(wrongVehicle(here, was, now, me.id)),
  fleetTrip: ({ me, was, now, here }) => fleetWhy(wrongFleetTrip(here, was, now, me.id)),
  fleetCost: ({ me, was, now, here, isOwner }) => {
    if (me.agent && now?.state && now.state !== 'waiting') return 'agent'
    return fleetWhy(wrongFleetCost(here, was, now, me.id, isOwner(me)))
  },
}

export const requests: ModuleRequest[] = [
  {
    method: 'POST',
    path: '/modules/deliver/carrier-creds',
    who: 'owner',
    secrets: 'deliver/',
    async run({ here, body, secrets, carrierEnv }) {
      if (!secrets?.ready) return { response: new Response(JSON.stringify({ error: 'secrets unavailable' }), { status: 503, headers: { 'content-type': 'application/json' } }) }
      const carrier = typeof body.carrier === 'string' && /^[\w-]{1,40}$/.test(body.carrier) ? body.carrier : ''
      if (!carrier) return { response: new Response(JSON.stringify({ error: 'missing carrier' }), { status: 400, headers: { 'content-type': 'application/json' } }) }
      if (typeof body.base === 'string' && body.base.trim()) {
        const matched = carriersOf(here.one('house', 'house')).find((one) => one.id === carrier)
        const by = matched?.by
        const allowedHosts =
          by === 'ghn' || by === 'easypost' || by === 'ghtk' || by === 'vtp'
            ? CARRIER_ALLOWED_HOSTS[by]
            : carrier === 'ghn' || carrier === 'easypost' || carrier === 'ghtk' || carrier === 'vtp'
              ? CARRIER_ALLOWED_HOSTS[carrier]
              : ALL_CARRIER_HOSTS
        try {
          assertCarrierBaseUrl(body.base.trim(), { allowedHosts, allowLoopback: isCarrierTestEnv(carrierEnv) })
        } catch (error) {
          return {
            response: new Response(
              JSON.stringify({ error: error instanceof Error ? error.message : 'invalid carrier base URL' }),
              { status: 400, headers: { 'content-type': 'application/json' } },
            ),
          }
        }
      }
      for (const field of ['token', 'shop', 'key', 'client_source', 'base'] as const) {
        if (typeof body[field] === 'string' && body[field].trim()) await secrets.put(`carrier_${carrier}_${field}`, body[field].trim())
      }
      return { value: { ok: true, carrier } }
    },
  },
  {
    method: 'POST',
    path: '/modules/deliver/quotes',
    who: 'person',
    secrets: 'deliver/',
    async run({ here, body, secrets, carrierFactories, carrierPost, carrierEnv }) {
      const ask = parseQuoteAsk(body)
      if (!ask) return { response: new Response(JSON.stringify({ error: 'missing order' }), { status: 400, headers: { 'content-type': 'application/json' } }) }
      const result = await compareCarriers(here, ask.order, {
        ...(ask.grams !== undefined ? { grams: ask.grams } : {}),
        ...(ask.cod !== undefined ? { cod: ask.cod } : {}),
        ...(ask.to ? { to: ask.to } : {}),
        ...(ask.from ? { from: ask.from } : {}),
        ...(secrets ? { secrets } : {}),
        ...(carrierFactories ? { carrierFactories } : {}),
        ...(carrierPost ? { post: carrierPost } : {}),
        ...(carrierEnv ? { env: carrierEnv } : {}),
        ...(isCarrierTestEnv(carrierEnv) ? { allowLoopback: true } : {}),
      })
      if (!result) return { response: new Response(JSON.stringify({ error: 'not found' }), { status: 404, headers: { 'content-type': 'application/json' } }) }
      return { value: result }
    },
  },
  {
    method: 'GET',
    path: '/modules/deliver/cod-reconcile',
    who: 'person',
    run({ here, who, query }) {
      const me = here.one('person', who)
      if (!canViewCodReconcile(here, me)) return { response: codFail('forbidden') }
      const rawState = query.get('state')?.trim() || undefined
      const state = rawState === 'all' || rawState === 'actionable' || (rawState && (ALL_COD_STATES as readonly string[]).includes(rawState))
        ? (rawState as CodDiscrepancyState | 'actionable' | 'all')
        : undefined
      const rawOverdue = query.get('overdueDays')?.trim()
      const overdueDays = rawOverdue && /^\d+$/.test(rawOverdue) ? Number(rawOverdue) : undefined
      const carrier = query.get('carrier')?.trim() || undefined
      const today = query.get('today')?.trim() || undefined
      return {
        value: reconcileCodAndReturns(here, {
          ...(carrier ? { carrier } : {}),
          ...(state ? { state } : {}),
          ...(overdueDays !== undefined ? { overdueDays } : {}),
          ...(today ? { today } : {}),
        }),
      }
    },
  },
  {
    method: 'POST',
    path: '/modules/deliver/cod-reconcile/import',
    who: 'person',
    write: 'direct',
    async run({ here, who, body, commit }) {
      const me = here.one('person', who)
      const plan = planCodBatchImport(here, me, {
        ...(Array.isArray(body.rows) ? { rows: body.rows as CodPayoutInputRow[] } : {}),
        ...(typeof body.csv === 'string' ? { csv: body.csv } : {}),
        ...(typeof body.carrier === 'string' ? { carrier: body.carrier } : {}),
        ...(typeof body.batchRef === 'string' ? { batchRef: body.batchRef } : {}),
        ...(typeof body.settledAt === 'string' ? { settledAt: body.settledAt } : {}),
        ...(typeof body.file === 'string' ? { file: body.file } : {}),
        ...(typeof body.preview === 'boolean' ? { preview: body.preview } : {}),
        ...(typeof body.overdueDays === 'number' ? { overdueDays: body.overdueDays } : {}),
      })
      if (!plan.ok) return { response: codFail(plan.stop, { ...(plan.error ? { error: plan.error } : {}), ...(plan.row ? { row: plan.row } : {}) }) }
      if (!plan.preview && plan.changes.length && commit) {
        await commit(plan.changes)
      }
      return {
        value: {
          ok: true,
          preview: plan.preview,
          idempotent: plan.idempotent,
          duplicate: plan.duplicate,
          duplicateCount: plan.duplicateCount,
          counts: plan.counts,
          batch: plan.batch,
        },
      }
    },
  },
  {
    method: 'POST',
    path: '/modules/deliver/cod-reconcile/return',
    who: 'person',
    write: 'direct',
    async run({ here, who, body, commit }) {
      const me = here.one('person', who)
      const plan = planConfirmReturnReceipt(here, me, {
        ...(typeof body.parcelId === 'string' ? { parcelId: body.parcelId } : {}),
        ...(typeof body.trackingCode === 'string' ? { trackingCode: body.trackingCode } : {}),
        condition: body.condition as ReturnCondition,
        ...(typeof body.note === 'string' ? { note: body.note } : {}),
        ...(body.action === 'shelf' || body.action === 'again' ? { action: body.action } : {}),
      })
      if (!plan.ok) return { response: codFail(plan.stop) }
      if (commit && plan.changes.length) {
        await commit(plan.changes)
      }
      return {
        value: {
          ok: true,
          parcelId: plan.parcelId,
          trackingCode: plan.trackingCode,
          state: plan.state,
          returnConfirmedAt: plan.returnConfirmedAt,
          returnConfirmedBy: plan.returnConfirmedBy,
          condition: plan.condition,
          ...(plan.note ? { note: plan.note } : {}),
        },
      }
    },
  },
  {
    method: 'POST',
    path: '/modules/deliver/cod-reconcile/dispute',
    who: 'person',
    write: 'direct',
    async run({ here, who, body, commit }) {
      const me = here.one('person', who)
      const plan = planRecordCodDispute(here, me, {
        ...(typeof body.key === 'string' ? { key: body.key } : {}),
        ...(typeof body.parcelId === 'string' ? { parcelId: body.parcelId } : {}),
        ...(typeof body.trackingCode === 'string' ? { trackingCode: body.trackingCode } : {}),
        ...(typeof body.carrier === 'string' ? { carrier: body.carrier } : {}),
        ...(typeof body.batchRef === 'string' ? { batchRef: body.batchRef } : {}),
        status: body.status as 'disputed' | 'resolved',
        reason: typeof body.reason === 'string' ? body.reason : '',
      })
      if (!plan.ok) return { response: codFail(plan.stop) }
      if (commit && plan.changes.length) {
        await commit(plan.changes)
      }
      return { value: { ok: true, dispute: plan.dispute } }
    },
  },
]

export const forget: ForgetFor<typeof deliver> = {
  parcel: { via: ['order'], fields: ['to.name', 'to.phone', 'to.place', 'note', 'steps.why', 'got.why', 'freeShip.override.why'] },
  report: { via: ['lines.order'], fields: ['lines.name', 'lines.why', 'lines.reviews.why', 'lines.closed.why'] },
  codBatch: { via: ['lines.orderId'], fields: ['lines.why'] },
  codDispute: { via: ['orderId'], fields: ['reason', 'history.reason'] },
  vehicle: 'open',
  fleetTrip: { via: ['stops.order'], fields: ['stops.name', 'stops.place', 'stops.note'] },
  fleetCost: 'open',
}
