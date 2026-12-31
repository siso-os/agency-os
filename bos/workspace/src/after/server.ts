// origin: siso build. Server-only rules for After the sale (`claim`, `care`, `errand`): who sees, who writes, warranty sealing and customer erasure. Never imported by the browser.
import type { ForgetFor, SeesFor, SignedFor, WritesFor } from '../base/server-kind.ts'
import { wrongCare } from './care.ts'
import { sealedClaim, wrongClaim } from './claim.ts'
import { wrongErrand } from './errand.ts'
import { wrongSiteCheck } from './site-check.ts'
import type { after } from './kinds.ts'


export const sees: SeesFor<typeof after> = {
  claim: (me, _one, { tills }) => tills(me),
  care: (me, _one, { tills }) => tills(me),
  errand: (me, _one, { tills }) => tills(me),
  siteCheck: (me, one, { tills, here, sees: seesThing }) => {
    if (!tills(me)) return false
    const order = here.one('order', one.order)
    return !order || seesThing(here, me.id, 'order', order)
  },
  returnRequest: (me, one, { tills, here, sees: seesThing }) => {
    if (!tills(me)) return false
    const order = here.one('order', one.order)
    return !order || seesThing(here, me.id, 'order', order)
  },
}

export const writes: WritesFor<typeof after> = {
  claim: ({ me, was, now, here }) => { if (me.agent && was?.requested && now?.state !== was.state) return 'agent'; const wrong = wrongClaim(here, was, now, me.id); return wrong === 'step' ? 'stepped' : wrong ?? true },
  care: ({ me, was, now }) => wrongCare(was, now, me.id) ?? true,
  errand: ({ me, was, now }) => { const wrong = wrongErrand(was, now, me.id); return wrong === 'step' ? 'stepped' : wrong ?? true },
  siteCheck: ({ me, was, now, here }) => { if (me.agent && now?.approved && !was?.approved) return 'agent'; return wrongSiteCheck(here, was, now, me.id) ?? true },
  // Server-controlled lifecycle (holds, idempotent stock/refund settlement run through /api/after/returns/*)
  returnRequest: () => 'server',
}

export const signed: SignedFor<typeof after> = {
  claim: (_who, was, now, here) => (now && here ? sealedClaim(here, was, now) : now),
}

export const forget: ForgetFor<typeof after> = {
  claim: { via: ['row', 'order', 'bill'], fields: ['who', 'phone', 'email', 'words', 'photos', 'fault.why', 'steps.why', 'quote.said.why', 'lies'] },
  care: { via: ['row', 'order'], fields: ['did.words'] },
  errand: { via: ['row', 'order', 'claim'], fields: ['who', 'place', 'phone', 'note', 'shots', 'sign', 'answers', 'trail.why', 'did', 'about'] },
  siteCheck: { via: ['order'], fields: ['items.slots.photo', 'approved.note', 'rejected.why'] },
  returnRequest: { via: ['row', 'order'], fields: ['who', 'words', 'photos', 'refuseWhy', 'steps.why', 'inspection.items.note'] },
}
