// origin: siso build. Server-only rules for Outreach: who sees sequences/leads/opt-outs, who may write them, and forget rules. Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { wrongChase, wrongOptout, wrongReach } from './check.ts'
import type { reach } from './kinds.ts'

export const sees: SeesFor<typeof reach> = {
  chase: (me, _one, { customers }) => customers(me),
  reach: (me, one, { here, customers, ofRow }) => customers(me) && ofRow(here, me, one.id),
  optout: (me, one, { here, customers, ofRow }) => customers(me) && (!one.row || ofRow(here, me, one.row)),
}

export const writes: WritesFor<typeof reach> = {
  chase: ({ me, was, now }) => wrongChase(me, was, now) ?? true,
  reach: ({ me, was, now, here }) => wrongReach(here, me, was, now) ?? true,
  optout: ({ me, was, now }) => wrongOptout(me, was, now) ?? true,
}

export const forget: ForgetFor<typeof reach> = {
  chase: 'open',
  reach: { via: ['row:id'], fields: ['handed.note', 'callDone.note', 'log.opener', 'log.words', 'log.draft'] },
  optout: { via: ['row'], fields: ['name', 'reason'] },
}
