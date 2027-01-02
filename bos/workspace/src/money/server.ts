// origin: siso build. Server-only sight, write and erase rules for Money. Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { editsSales, issued } from '../order-rules/sold.ts'
import { potFor } from '../order-rules/door.ts'
import { assigned, billCustomer, limitsOf, showsOwed, shutTo } from '../roles/api.ts'
import { leashOf } from '../hands/may.ts'
import { mayAnswerFor, payOf } from '../base/line.ts'
import { onlyPapers } from '../proof/papers.ts'
import type { money } from './kinds.ts'
import { isWageBill } from './wages.ts'

function assignedBill(here: import('../base/line.ts').World, who: string, bill: import('./kinds.ts').Bill) {
  const linked = billCustomer(here, bill)
  return !!linked && assigned(here, who, linked.row, linked.rule)
}

export const sees: SeesFor<typeof money> = {
  // An agent that may ask to do something with money has to read the bills first; one that may not does not see them.
  // Wage bills and their reversals stay visible only to the owner and whoever may view wages (`paysFor`).
  bill: (me, one, { here, inside, over, paysFor }) =>
    (!isWageBill(here, one) || paysFor(here, me))
    && (over(here, me, one.by)
      || (!me.agent && inside(me) && (!!one.order || assignedBill(here, me.id, one)))
      || (one.way === 'in' && one.seller === me.id && !me.agent && inside(me))
      || (one.way === 'out' && !me.agent && inside(me) && mayAnswerFor(here, me.id, one.by, payOf(one, here)))
      || (one.way === 'in' && !me.agent && inside(me) && showsOwed(limitsOf(here, me)))
      || (!!me.agent && leashOf(me, 'money') !== 'never')),
  payment: (me, one, { here, tills, sees: canSee }) => {
    if (!tills(me)) return false
    const bill = one.order ? undefined : here.one('bill', one.bill)
    return !bill || canSee(here, me.id, 'bill', bill)
  },
  payee: (me, one, { here, books }) => books(here, me) || one.id === me.id,
}

export const writes: WritesFor<typeof money> = {
  bill: ({ here, me, was, now, same, paysFor }) => {
    if ((was && isWageBill(here, was)) || (now && isWageBill(here, now))) {
      if (me.agent) return 'agent'
      if (!paysFor(here, me)) return 'role'
    }
    if (was?.order && was.way === 'in' && (here.one('order', was.order)?.einvoice ||
      (issued(was) && editsSales(here.one('house', 'house'))))) {
      if (!now || (was.state !== 'draft' && now.state === 'draft') || (['order', 'way', 'number', 'lines', 'off', 'tax', 'taxIn', 'currency', 'promo', 'row', 'sent'] as const)
        .some(key => !same(was[key], now[key]))) return 'fixed'
      const buyerChanged = (['who', 'address', 'email'] as const).some(key => !same(was[key], now[key]))
      if (buyerChanged && (now.buyerFixes?.length ?? 0) !== (was.buyerFixes?.length ?? 0) + 1) return 'fixed'
    }
    // A revenue share invoice stands as this bill (`revshare/kept.ts`): it may be paid or cancelled, never changed into another sum.
    if (was?.id.startsWith('rs-') && here.one('shareinvoice', was.id.slice(3)) && (!now || (['way', 'currency', 'lines', 'tax', 'taxIn', 'off', 'row'] as const).some(key => !same(was[key], now[key])))) return 'fixed'
    if (!now) return true
    if ('amountHidden' in now) return 'server'
    if (was?.unled !== now.unled) return 'fixed'
    if (was && was.by !== now.by) return 'fixed'
    // Whoever is shown no more than what customers owe says that an invoice is paid when the money for it is here, and not before.
    if (was?.state === 'sent' && now.state === 'paid' && showsOwed(limitsOf(here, me)) && shutTo(limitsOf(here, me), 'bill')) { const pot = potFor(here, { bill: now.id }); if (!pot?.paid || pot.owes) return 'fixed' }
    const beforeFixes = was?.buyerFixes ?? [], afterFixes = now.buyerFixes ?? []
    if (!same(beforeFixes, afterFixes)) {
      if (!was) return 'fixed'
      if (afterFixes.length < beforeFixes.length || !same(afterFixes.slice(0, beforeFixes.length), beforeFixes)) return 'fixed'
      for (const fix of afterFixes.slice(beforeFixes.length)) {
        if (fix.by !== me.id) return 'name'
        if (!fix.why?.trim() || typeof fix.at !== 'number') return 'fixed'
      }
    }
    // Whoever says it may be paid says so in their own name. Whether they may say it, `refused` knows (people/line.ts).
    return (!was && now.by !== me.id)
      || (!!now.yes && now.yes.by !== me.id && !same(was?.yes, now.yes))
      || (!!now.no && now.no.by !== me.id && !same(was?.no, now.no))
      ? 'name'
      : true
  },
  payment: ({ me, was, now }) => (!now || (was && !onlyPapers(was, now)) ? 'fixed' : !!was || now.by === me.id || 'name'),
  payee: ({ me, was, now, here, books }) =>
    (!now || (was && (was.by !== now.by || was.of !== now.of)) ? 'fixed' : me.agent ? 'agent' : !books(here, me) ? 'owner' : !!was || now.by === me.id || 'name'),
}

export const forget: ForgetFor<typeof money> = {
  bill: { via: ['row', 'order'], fields: ['who', 'email', 'phone', 'taxCode', 'company', 'address', 'note', 'papers', 'buyerFixes.was', 'buyerFixes.why', 'chase.sent.to', 'chase.sent.words', 'chase.disputed.why', 'no.why', 'undone.why'] },
  payment: { via: ['bill', 'order'], fields: ['note', 'why', 'papers'] },
  payee: { via: ['row:id'], fields: '*' },
}
