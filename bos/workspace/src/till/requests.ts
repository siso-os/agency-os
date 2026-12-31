// origin: siso build. Module-declared HTTP requests for Till trade-in catalog and trade-in lifecycle.
import type { ModuleRequest } from '../base/server-kind.ts'
import type { Change } from '../base/model.ts'
import {
  planCatalogKind,
  planReceiveTradeIn,
  planReturnTradeIn,
  planTradeIn,
  planUndoTradeIn,
  tradeInCatalogOf,
  type TradeInStop,
} from './trade-in.ts'

const STATUS: Record<TradeInStop, number> = {
  owner: 403,
  custom: 403,
  name: 400,
  amount: 400,
  customer: 400,
  kind: 400,
  order: 404,
  gone: 404,
  duplicate: 409,
  cancelled: 409,
  state: 409,
  not_cancelled: 409,
  exceeds: 422,
  fixed: 422,
  why: 400,
  late: 403,
  paid_out: 409,
}

const fail = (stop: TradeInStop) =>
  new Response(JSON.stringify({ ok: false, why: stop }), {
    status: STATUS[stop],
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })

/** The same one pressed twice has nothing left to write, and that is no failure. */
const laid = (changes: Change[]) => (changes.length ? { changes } : { value: { ok: true, twice: true } })

export const requests: ModuleRequest[] = [
  {
    method: 'GET',
    path: '/modules/till/trade-in',
    who: 'person',
    run({ here, query }) {
      const order = query.get('order')?.trim()
      const items = here.all('tradeIn').filter((one) => !order || one.order === order)
      return { value: { catalog: tradeInCatalogOf(here), items } }
    },
  },
  {
    method: 'POST',
    path: '/modules/till/trade-in',
    who: 'person',
    run({ here, who, body }) {
      const me = here.one('person', who)
      if (!me) return { response: fail('gone') }
      const action = typeof body.action === 'string' ? body.action : ''
      if (action === 'catalog') {
        const res = planCatalogKind(here, me, {
          id: typeof body.id === 'string' ? body.id : undefined,
          name: typeof body.name === 'string' ? body.name : '',
          cents: typeof body.cents === 'number' ? body.cents : Number.NaN,
          active: typeof body.active === 'boolean' ? body.active : undefined,
        })
        return res.ok ? { changes: [res.change] } : { response: fail(res.stop) }
      }
      if (action === 'record') {
        const res = planTradeIn(here, me, {
          id: typeof body.id === 'string' ? body.id : undefined,
          order: typeof body.order === 'string' ? body.order : '',
          kindId: typeof body.kindId === 'string' ? body.kindId : undefined,
          cents: typeof body.cents === 'number' ? body.cents : undefined,
          description: typeof body.description === 'string' ? body.description : undefined,
          pickupAddress: typeof body.pickupAddress === 'string' ? body.pickupAddress : undefined,
          atCounter: Boolean(body.atCounter),
        })
        return res.ok ? laid(res.changes) : { response: fail(res.stop) }
      }
      if (action === 'receive') {
        const res = planReceiveTradeIn(here, me, typeof body.id === 'string' ? body.id : '')
        return res.ok ? laid(res.changes) : { response: fail(res.stop) }
      }
      if (action === 'return') {
        const res = planReturnTradeIn(here, me, typeof body.id === 'string' ? body.id : '')
        return res.ok ? laid(res.changes) : { response: fail(res.stop) }
      }
      if (action === 'undo') {
        const res = planUndoTradeIn(here, me, { id: typeof body.id === 'string' ? body.id : '', why: typeof body.why === 'string' ? body.why : '' })
        return res.ok ? laid(res.changes) : { response: fail(res.stop) }
      }
      return { response: fail('name') }
    },
  },
]
