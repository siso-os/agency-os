// origin: siso build. Server-only rules for Who owes (`transit`, `odd`, `opening`): who sees, who writes, statement export and customer erasure. Never imported by the browser.
import type { ForgetFor, ModuleRequest, SeesFor, WritesFor } from '../base/server-kind.ts'
import { isDay } from '../fields/comes.ts'
import { limitsOf, raises } from '../roles/api.ts'
import type { debts, OpeningPay } from './kinds.ts'
import { statementPdf, statementSheet } from './statement.ts'
import { unevenDebts, unevenOpening } from './uneven.ts'
import { standingOpeningPays } from './way.ts'

const isObj = (one: unknown): one is Record<string, unknown> => !!one && typeof one === 'object' && !Array.isArray(one)
const PAY_WAYS = new Set(['cash', 'card', 'transfer', 'other'])

export const sees: SeesFor<typeof debts> = {
  transit: (me, one, { tills, here, sees: seesThing }) => {
    if (!tills(me)) return false
    if (one.opening) {
      const opening = here.one('openingDebt', one.opening)
      return !opening || seesThing(here, me.id, 'openingDebt', opening)
    }
    // Whoever a role shows every bill also keeps the bank, and needs those of orders they do not open.
    if (raises(limitsOf(here, me), me, 'bill')) return true
    const order = one.order ? here.one('order', one.order) : undefined, bill = one.order ? undefined : here.one('bill', one.bill)
    return (!order || seesThing(here, me.id, 'order', order)) && (!bill || seesThing(here, me.id, 'bill', bill))
  },
  odd: (me, _one, { books, here }) => books(here, me),
  openingDebt: (me, one, { tills, here, ofRow }) => tills(me) && (!one.row || ofRow(here, me, one.row)),
}

export const writes: WritesFor<typeof debts> = {
  transit: ({ me, was, now, only, same }) => {
    if (!now) return 'fixed'
    if (!was) {
      if (now.by !== me.id) return 'name'
      if (now.expected !== undefined && (now.how !== 'transfer' || typeof now.expected !== 'string' || !isDay(now.expected) || now.expected < now.on)) return 'unfit'
      return true
    }
    if (was.off || !only(was, now, ['chased', 'off', 'expected'])) return 'fixed'
    if ((was.chased ?? []).some((one, n) => !same(one, now.chased?.[n]))) return 'fixed'
    if (now.expected !== was.expected) {
      if (was.how !== 'transfer') return 'fixed'
      if (now.expected !== undefined && (typeof now.expected !== 'string' || !isDay(now.expected) || now.expected < was.on)) return 'unfit'
    }
    return ((now.chased ?? []).slice(was.chased?.length ?? 0).every((one) => one.by === me.id) && (!now.off || now.off.by === me.id)) || 'name'
  },
  odd: ({ me, was, now, isOwner, here, only, same }) => {
    if (!now) return 'fixed'
    if (me.agent) return 'agent'
    const owner = isOwner(me)
    if (now.on.of !== 'entry' && !owner && here.one('house', 'house')?.exceptionKeeper !== me.id) return 'owner'
    if (!was) return typeof now.why !== 'string' || now.why.trim().length < 5 ? 'unpicked' : (now.by === me.id && !now.seen && !now.off) || 'name'
    return !only(was, now, ['seen', 'off']) || (was.seen && !same(was.seen, now.seen)) || (was.off && !same(was.off, now.off)) ? 'fixed' : now.seen && !was.seen && !owner ? 'owner' : ((!now.seen || !!was.seen || now.seen.by === me.id) && (!now.off || !!was.off || now.off.by === me.id)) || 'name'
  },
  openingDebt: ({ me, was, now, here, sees: seesThing, only, same }) => {
    if (!now) return 'fixed'
    if (me.agent) return 'agent'
    if (!was) {
      if (now.by !== me.id) return 'name'
      if (!Number.isSafeInteger(now.cents) || now.cents <= 0) return 'unfit'
      if (typeof now.on !== 'string' || !isDay(now.on) || typeof now.due !== 'string' || !isDay(now.due) || now.due < now.on) return 'unfit'
      if (!now.who?.trim() || !now.words?.trim() || !now.currency) return 'unfilled'
      if (now.paid?.length || now.off) return 'fixed'
      if (now.row) {
        const row = here.one('row', now.row)
        if (!row || !seesThing(here, me.id, 'row', row)) return 'gone'
      }
      return true
    }
    // Customer merge may move `row` onto the surviving customer page.
    if (only(was, now, ['row'])) {
      if (!now.row) return 'fixed'
      const row = here.one('row', now.row)
      return row && seesThing(here, me.id, 'row', row) ? true : 'gone'
    }
    if (was.off) return 'fixed'
    if (only(was, now, ['off'])) {
      if (!now.off || typeof now.off !== 'object') return 'fixed'
      if (now.off.by !== me.id) return 'name'
      if (typeof now.off.why !== 'string' || !now.off.why.trim()) return 'unfilled'
      if (standingOpeningPays(was.paid).length > 0) return 'fixed'
      return true
    }
    if (!only(was, now, ['paid'])) return 'fixed'
    const prev = was.paid ?? [], next = now.paid ?? []
    if (next.length < prev.length || prev.some((one, n) => !same(one, next[n]))) return 'fixed'
    const added = next.slice(prev.length)
    for (const entry of added) {
      if (!isObj(entry)) return 'unfit'
      const pay = entry as unknown as OpeningPay
      if (pay.by !== me.id) return 'name'
      if (!Number.isSafeInteger(pay.amount) || pay.amount <= 0 || !PAY_WAYS.has(pay.way)) return 'unfit'
      if (pay.turns) {
        const orig = prev.find((one) => one.id === pay.turns)
        if (!orig || orig.turns || orig.amount !== pay.amount || orig.way !== pay.way || prev.some((one) => one.turns === orig.id)) return 'fixed'
        if (typeof pay.why !== 'string' || !pay.why.trim()) return 'unfilled'
      }
    }
    const standing = standingOpeningPays(next).reduce((n, pay) => n + pay.amount, 0)
    if (standing > was.cents) return 'unfit'
    // Nor is anything put on one that does not add up, or would not with this on it.
    if (unevenOpening(now)) return 'fixed'
    return true
  },
}

export const requests: ModuleRequest[] = [
  {
    method: 'GET',
    path: '/modules/debts/statement',
    who: 'person',
    async run({ here, query }) {
      const id = query.get('id')?.trim() ?? ''
      const currency = query.get('currency')?.trim() || undefined
      const format = query.get('format')?.trim() || 'pdf'
      if (!id) return { response: new Response(JSON.stringify({ error: 'missing id' }), { status: 400, headers: { 'content-type': 'application/json' } }) }
      // No paper with a balance on it goes to a customer whose payments do not come to that.
      if (unevenDebts(here).some((one) => one.to === (id.includes('|') ? id.slice(0, id.lastIndexOf('|')) : id))) return { response: new Response(JSON.stringify({ error: 'uneven' }), { status: 409, headers: { 'content-type': 'application/json' } }) }
      if (format === 'json') {
        const sheet = statementSheet(here, id, { ...(currency ? { currency } : {}) })
        if (!sheet) return { response: new Response(JSON.stringify({ error: 'not found' }), { status: 404, headers: { 'content-type': 'application/json' } }) }
        return { value: sheet }
      }
      const made = await statementPdf(here, id, { ...(currency ? { currency } : {}) })
      if (!made) return { response: new Response(JSON.stringify({ error: 'not found' }), { status: 404, headers: { 'content-type': 'application/json' } }) }
      return {
        response: new Response(made.bytes, {
          status: 200,
          headers: {
            'content-type': 'application/pdf',
            'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(made.fileName)}`,
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
          },
        }),
      }
    },
  },
]

export const forget: ForgetFor<typeof debts> = {
  transit: { via: ['bill', 'order', 'openingDebt:opening'], fields: ['chased.words', 'off.why'] },
  odd: { via: ['on'], fields: ['why', 'seen.words'] },
  openingDebt: { via: ['row'], fields: ['who', 'words', 'paid.why', 'off.why'] },
}
