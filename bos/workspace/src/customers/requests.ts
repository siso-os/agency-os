import type { ModuleRequest } from '../base/server-kind.ts'
import {
  planDecideTriOffset,
  planProposeTriOffset,
  planUndoTriOffset,
  triParties,
  type TriOffsetStop,
} from './tri-offset.ts'

const STATUS: Record<TriOffsetStop, number> = {
  same_party: 422,
  customer: 404,
  supplier: 404,
  gone: 404,
  amount: 400,
  reason: 400,
  exceeds: 422,
  moved: 409,
  state: 409,
  owner: 403,
  alone: 409,
  self: 403,
}

const fail = (stop: TriOffsetStop) =>
  new Response(JSON.stringify({ ok: false, why: stop }), {
    status: STATUS[stop],
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })

// Only a person who sees the entire page may grant access to it. The server binds the operation to the checked row.
export const requests: ModuleRequest[] = [
  { method: 'POST', path: '/trade/link', who: 'person', customerPage: 'link' },
  { method: 'POST', path: '/trade/in', who: 'person', customerPage: 'in' },
  { method: 'POST', path: '/trade/shut', who: 'person', customerPage: 'shut' },
  {
    method: 'GET',
    path: '/modules/customers/tri-offset',
    who: 'person',
    run({ here, query }) {
      // Everything here is what the caller may see, so nobody reads a debt off this list that is hidden from them elsewhere.
      const currency = query.get('currency')?.trim() || here.one('house', 'house')?.currency || ''
      return { value: { items: here.all('triOffset'), currency, ...triParties(here, currency) } }
    },
  },
  {
    method: 'POST',
    path: '/modules/customers/tri-offset',
    who: 'person',
    run({ here, who, body }) {
      const me = here.one('person', who)
      if (!me) return { response: fail('gone') }
      const action = typeof body.action === 'string' ? body.action : ''
      if (action === 'propose') {
        const res = planProposeTriOffset(here, me, {
          id: typeof body.id === 'string' ? body.id : undefined,
          customerRow: typeof body.customerRow === 'string' ? body.customerRow : '',
          customerName: typeof body.customerName === 'string' ? body.customerName : undefined,
          supplierRow: typeof body.supplierRow === 'string' ? body.supplierRow : '',
          supplierName: typeof body.supplierName === 'string' ? body.supplierName : undefined,
          bridge: typeof body.bridge === 'string' ? body.bridge : undefined,
          cents: typeof body.cents === 'number' ? body.cents : Number.NaN,
          currency: typeof body.currency === 'string' ? body.currency : undefined,
          why: typeof body.why === 'string' ? body.why : '',
        })
        return !res.ok ? { response: fail(res.stop) } : res.change ? { changes: [res.change] } : { value: { ok: true, twice: true } }
      }
      if (action === 'decide') {
        if (typeof body.approved !== 'boolean') return { response: fail('reason') }
        const res = planDecideTriOffset(here, me, {
          id: typeof body.id === 'string' ? body.id : '',
          approved: body.approved,
          why: typeof body.why === 'string' ? body.why : undefined,
        })
        return res.ok ? { changes: res.changes } : { response: fail(res.stop) }
      }
      if (action === 'undo') {
        const res = planUndoTriOffset(here, me, {
          id: typeof body.id === 'string' ? body.id : '',
          why: typeof body.why === 'string' ? body.why : '',
        })
        return res.ok ? { changes: res.changes } : { response: fail(res.stop) }
      }
      return { response: fail('reason') }
    },
  },
]
