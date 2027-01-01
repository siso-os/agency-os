// origin: siso build. Module-declared HTTP requests for Orders (price-tier exceptions, and later order reissue).
import { isOwner } from '../base/line.ts'
import type { ModuleRequest } from '../base/server-kind.ts'
import { limitsOf, raises } from '../roles/api.ts'
import {
  planBuyForSale,
  planDecideProductProposal,
  visibleSupplierOffers,
  type BuyForSaleStop,
} from './buy-for-sale.ts'
import { planBuyerDetailsFix, type BuyerFixStop } from './buyer-details.ts'
import { salesReportOf } from './channel-report.ts'
import { planChatCustomerCreate, planChatCustomerRename, type ChatCustomerStop } from './chat-customer.ts'
import { planSubmitEodReport, readEodReports, type EodStop } from './eod-report.ts'
import {
  planConsumePriceException,
  planDecidePriceException,
  planPriceException,
  priceExceptionEnabled,
  type ExceptionStop,
} from './price-exception.ts'
import { planReissueOrder, type ReissueStop } from './reissue.ts'

const STATUS: Record<ExceptionStop, number> = {
  disabled: 404,
  tier: 400,
  items: 400,
  reason: 400,
  owner: 403,
  self: 403,
  seller: 403,
  gone: 404,
  order: 404,
  customer: 422,
  uncovered: 422,
  state: 409,
  cancelled: 409,
  asked: 409,
  moved: 409,
  fixed: 422,
}

const fail = (stop: ExceptionStop) =>
  new Response(JSON.stringify({ ok: false, why: stop }), {
    status: STATUS[stop],
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })

const REISSUE_STATUS: Record<ReissueStop, number> = {
  gone: 404,
  not_cancelled: 409,
  already_reissued: 409,
  pay_mode: 400,
  reason: 400,
  lines: 400,
  customer: 422,
  binned: 422,
}

const failReissue = (stop: ReissueStop) =>
  new Response(JSON.stringify({ ok: false, why: stop }), {
    status: REISSUE_STATUS[stop],
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })

const BFS_STATUS: Record<BuyForSaleStop, number> = {
  customer: 400,
  lines: 400,
  supplier: 400,
  product: 400,
  price: 400,
  count: 400,
  table: 400,
  cost_owner: 403,
  owner: 403,
  denied: 403,
  order: 404,
  gone: 404,
  cancelled: 409,
  already_ordered: 409,
  state: 409,
  duplicate: 409,
  binned: 422,
  loss: 422,
  amount: 400,
  pay_way: 400,
}

const failBfs = (stop: BuyForSaleStop) =>
  new Response(JSON.stringify({ ok: false, why: stop }), {
    status: BFS_STATUS[stop],
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })

const BUYER_FIX_STATUS: Record<BuyerFixStop, number> = {
  gone: 404,
  state: 409,
  cancelled: 409,
  closed: 409,
  reason: 400,
  who: 400,
  unchanged: 400,
}

const failBuyerFix = (stop: BuyerFixStop) =>
  new Response(JSON.stringify({ ok: false, why: stop }), {
    status: BUYER_FIX_STATUS[stop],
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })

const CHAT_CUST_STATUS: Record<ChatCustomerStop, number> = {
  action: 400,
  name: 400,
  table: 400,
  gone: 404,
  duplicate: 409,
  order_locked: 409,
}

const failChatCust = (stop: ChatCustomerStop, existingRow?: string) =>
  new Response(JSON.stringify({ ok: false, why: stop, ...(existingRow ? { existingRow } : {}) }), {
    status: CHAT_CUST_STATUS[stop],
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })

const EOD_STATUS: Record<EodStop, number> = {
  day: 400,
  owner: 403,
  gone: 404,
}

const failEod = (stop: EodStop) =>
  new Response(JSON.stringify({ ok: false, why: stop }), {
    status: EOD_STATUS[stop],
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })

export const requests: ModuleRequest[] = [
  {
    method: 'GET',
    path: '/modules/orders/eod-report',
    who: 'person',
    run({ here, who, query }) {
      const me = here.one('person', who)
      if (!me) return { response: failEod('gone') }
      const res = readEodReports(here, me, {
        day: query.get('day')?.trim() || undefined,
        seller: query.get('seller')?.trim() || undefined,
        currency: query.get('currency')?.trim() || undefined,
      })
      return res.ok ? { value: res.value } : { response: failEod(res.stop) }
    },
  },
  {
    method: 'POST',
    path: '/modules/orders/eod-report',
    who: 'person',
    run({ here, who, body }) {
      const me = here.one('person', who)
      if (!me) return { response: failEod('gone') }
      const res = planSubmitEodReport(here, me, {
        day: typeof body.day === 'string' ? body.day : undefined,
        seller: typeof body.seller === 'string' ? body.seller : undefined,
        note: typeof body.note === 'string' ? body.note : undefined,
        currency: typeof body.currency === 'string' ? body.currency : undefined,
      })
      return res.ok ? { changes: res.changes } : { response: failEod(res.stop) }
    },
  },
  {
    method: 'POST',
    path: '/modules/orders/chat-customer',
    who: 'person',
    run({ here, who, body }) {
      const me = here.one('person', who)
      if (!me) return { response: failChatCust('gone') }
      const action = typeof body.action === 'string' ? body.action : ''
      if (action === 'create') {
        const res = planChatCustomerCreate(here, me, {
          id: typeof body.id === 'string' ? body.id : undefined,
          tableId: typeof body.tableId === 'string' ? body.tableId : undefined,
          name: typeof body.name === 'string' ? body.name : '',
          phone: typeof body.phone === 'string' ? body.phone : undefined,
          email: typeof body.email === 'string' ? body.email : undefined,
          place: typeof body.place === 'string' ? body.place : undefined,
          orderId: typeof body.orderId === 'string' ? body.orderId : undefined,
          threadId: typeof body.threadId === 'string' ? body.threadId : undefined,
        })
        return res.ok ? { changes: res.changes } : { response: failChatCust(res.stop, res.existingRow) }
      }
      if (action === 'rename') {
        const res = planChatCustomerRename(here, me, {
          rowId: typeof body.rowId === 'string' ? body.rowId : '',
          name: typeof body.name === 'string' ? body.name : '',
          orderId: typeof body.orderId === 'string' ? body.orderId : undefined,
          threadId: typeof body.threadId === 'string' ? body.threadId : undefined,
        })
        return res.ok ? { changes: res.changes } : { response: failChatCust(res.stop) }
      }
      return { response: failChatCust('action') }
    },
  },
  {
    method: 'POST',
    path: '/modules/orders/buyer-details',
    who: 'person',
    run({ here, who, body }) {
      const me = here.one('person', who)
      if (!me) return { response: failBuyerFix('gone') }
      const rawTo = body.to && typeof body.to === 'object' && !Array.isArray(body.to) ? (body.to as Record<string, unknown>) : undefined
      const res = planBuyerDetailsFix(here, me, {
        orderId: typeof body.orderId === 'string' ? body.orderId : undefined,
        billId: typeof body.billId === 'string' ? body.billId : undefined,
        why: typeof body.why === 'string' ? body.why : '',
        who: typeof body.who === 'string' ? body.who : undefined,
        place: typeof body.place === 'string' ? body.place : undefined,
        to: rawTo
          ? {
              name: typeof rawTo.name === 'string' ? rawTo.name : undefined,
              phone: typeof rawTo.phone === 'string' ? rawTo.phone : undefined,
            }
          : undefined,
        note: typeof body.note === 'string' ? body.note : undefined,
        email: typeof body.email === 'string' ? body.email : undefined,
      })
      return res.ok ? { changes: res.changes } : { response: failBuyerFix(res.stop) }
    },
  },
  {
    method: 'GET',
    path: '/modules/orders/sales-report',
    who: 'person',
    run({ here, who, query }) {
      // What the shop sold, and each seller: for its owners and for whoever a role shows every bill.
      const me = here.one('person', who)
      if (!me || !(isOwner(me) || raises(limitsOf(here, me), me, 'bill'))) return { response: Response.json({ why: 'closed' }, { status: 403 }) }
      const pick = (k: string) => query.get(k)?.trim() || undefined
      return {
        value: salesReportOf(here, {
          from: pick('from'),
          until: pick('until'),
          channel: pick('channel'),
          subSource: pick('subSource'),
          seller: pick('seller'),
          currency: pick('currency'),
        }),
      }
    },
  },
  {
    method: 'GET',
    path: '/modules/orders/buy-for-sale',
    who: 'person',
    run({ here, who, query }) {
      const me = here.one('person', who)
      if (!me) return { response: failBfs('gone') }
      const row = query.get('row')?.trim() || undefined
      return {
        value: {
          offers: visibleSupplierOffers(here, me, row),
          proposals: here.all('productProposal'),
        },
      }
    },
  },
  {
    method: 'POST',
    path: '/modules/orders/buy-for-sale',
    write: 'held',
    who: 'person',
    async run({ here, who, body, underCost, commit }) {
      const me = here.one('person', who)
      if (!me) return { response: failBfs('gone') }
      const action = typeof body.action === 'string' ? body.action : 'place'
      if (action === 'decide_product') {
        if (typeof body.approved !== 'boolean') return { response: failBfs('state') }
        const res = planDecideProductProposal(here, me, {
          id: typeof body.id === 'string' ? body.id : '',
          approved: body.approved,
          note: typeof body.note === 'string' ? body.note : undefined,
          table: typeof body.table === 'string' ? body.table : undefined,
        })
        return res.ok ? { changes: res.changes } : { response: failBfs(res.stop) }
      }
      if (action === 'place') {
        const res = planBuyForSale(here, me, {
          orderId: typeof body.orderId === 'string' ? body.orderId : undefined,
          newOrderId: typeof body.newOrderId === 'string' ? body.newOrderId : undefined,
          who: typeof body.who === 'string' ? body.who : undefined,
          row: typeof body.row === 'string' ? body.row : undefined,
          currency: typeof body.currency === 'string' ? body.currency : undefined,
          channel: typeof body.channel === 'string' ? body.channel : undefined,
          subSource: typeof body.subSource === 'string' ? body.subSource : undefined,
          seller: typeof body.seller === 'string' ? body.seller : undefined,
          note: typeof body.note === 'string' ? body.note : undefined,
          makeBill: body.makeBill === true,
          payments: Array.isArray(body.payments) ? (body.payments as never) : undefined,
          requestKey: typeof body.requestKey === 'string' ? body.requestKey : undefined,
          lines: Array.isArray(body.lines) ? (body.lines as never) : [],
        }, undefined, undefined, underCost)
        if (!res.ok) return { response: failBfs(res.stop) }
        if (res.duplicate) {
          return { value: { ok: true, duplicate: true, order: res.order.id, ...(res.bill ? { bill: res.bill.id } : {}), payments: res.payments.map((p) => p.id) } }
        }
        if (commit && (body.makeBill === true || Array.isArray(body.payments) || typeof body.requestKey === 'string')) {
          if (!(await commit(res.changes))) return { response: failBfs('state') }
          return { value: { ok: true, order: res.order.id, ...(res.bill ? { bill: res.bill.id } : {}), payments: res.payments.map((p) => p.id) } }
        }
        return { changes: res.changes }
      }
      return { response: failBfs('lines') }
    },
  },
  {
    method: 'POST',
    path: '/modules/orders/reissue',
    who: 'person',
    run({ here, who, body }) {
      const me = here.one('person', who)
      if (!me) return { response: failReissue('gone') }
      const res = planReissueOrder(here, me, {
        id: typeof body.id === 'string' ? body.id : undefined,
        source: typeof body.source === 'string' ? body.source : '',
        payMode: typeof body.payMode === 'string' ? body.payMode : '',
        reason: typeof body.reason === 'string' ? body.reason : '',
        row: typeof body.row === 'string' ? body.row : undefined,
        who: typeof body.who === 'string' ? body.who : undefined,
        lines: Array.isArray(body.lines) ? (body.lines as never) : undefined,
        channel: typeof body.channel === 'string' ? body.channel : undefined,
        subSource: typeof body.subSource === 'string' ? body.subSource : undefined,
        seller: typeof body.seller === 'string' ? body.seller : undefined,
        note: typeof body.note === 'string' ? body.note : undefined,
      })
      return res.ok ? { changes: res.changes } : { response: failReissue(res.stop) }
    },
  },
  {
    method: 'GET',
    path: '/modules/orders/price-exception',
    who: 'person',
    run({ here, query }) {
      if (!priceExceptionEnabled(here)) return { response: fail('disabled') }
      const state = query.get('state')?.trim()
      const row = query.get('row')?.trim()
      const items = here.all('priceException').filter((one) => (!state || one.state === state) && (!row || one.row === row))
      return { value: { items } }
    },
  },
  {
    method: 'POST',
    path: '/modules/orders/price-exception',
    who: 'person',
    run({ here, who, body }) {
      if (!priceExceptionEnabled(here)) return { response: fail('disabled') }
      const me = here.one('person', who)
      if (!me) return { response: fail('gone') }
      const action = typeof body.action === 'string' ? body.action : ''
      if (action === 'request') {
        const res = planPriceException(here, me, {
          id: typeof body.id === 'string' ? body.id : undefined,
          order: typeof body.order === 'string' ? body.order : undefined,
          row: typeof body.row === 'string' ? body.row : undefined,
          who: typeof body.who === 'string' ? body.who : undefined,
          tier: typeof body.tier === 'string' ? body.tier : '',
          items: Array.isArray(body.items) ? body.items.filter((x): x is string => typeof x === 'string') : [],
          reason: typeof body.reason === 'string' ? body.reason : '',
        })
        return !res.ok ? { response: fail(res.stop) } : res.change ? { changes: [res.change] } : { value: { ok: true, twice: true } }
      }
      if (action === 'decide') {
        if (typeof body.approved !== 'boolean') return { response: fail('reason') }
        const res = planDecidePriceException(here, me, {
          id: typeof body.id === 'string' ? body.id : '',
          approved: body.approved,
          note: typeof body.note === 'string' ? body.note : undefined,
        })
        return res.ok ? { changes: res.changes } : { response: fail(res.stop) }
      }
      if (action === 'consume') {
        const res = planConsumePriceException(here, me, {
          id: typeof body.id === 'string' ? body.id : '',
          order: typeof body.order === 'string' ? body.order : '',
        })
        return res.ok ? { changes: res.changes } : { response: fail(res.stop) }
      }
      return { response: fail('tier') }
    },
  },
]
