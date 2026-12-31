// origin: siso build. Server-only rules for Partners: who sees registrations/kit/queries, who may write them, and what is forgotten with a customer. Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { partners } from './kinds.ts'

// A partner registration names a lead and partner row; kit material is open to staff; share questions are for whoever sees orders and that partner.
export const sees: SeesFor<typeof partners> = {
  known: (me, one, { here, tills, customers, ofRow }) => (tills(me) || customers(me)) && ofRow(here, me, one.partner),
  kit: (me, _one, { inside }) => inside(me),
  query: (me, one, { here, tills, ofRow }) => tills(me) && ofRow(here, me, one.partner),
}

export const writes: WritesFor<typeof partners> = {
  known: ({ me, was, now }) => (!now ? 'fixed' : was ? (was.partner === now.partner && was.lead === now.lead && was.at === now.at && was.by === now.by ? true : 'fixed') : now.by === me.id || 'name'),
  kit: ({ me, was, now, isOwner }) => (!now ? isOwner(me) || 'owner' : was ? (was.by === now.by || isOwner(me) || 'name') : now.by === me.id || 'name'),
  query: ({ me, was, now }) => (!now ? 'fixed' : was ? (was.partner === now.partner && was.order === now.order && was.at === now.at && was.by === now.by ? (me.agent && now.state !== was.state ? 'agent' : true) : 'fixed') : now.by === me.id || 'name'),
}

export const forget: ForgetFor<typeof partners> = {
  known: { via: ['row:lead'], fields: ['name', 'contact', 'need', 'steps.note'] },
  kit: 'open',
  query: { via: ['row:partner'], fields: ['why', 'answer.words'] },
}
