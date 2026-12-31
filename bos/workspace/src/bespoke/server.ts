// origin: siso build. Server-only rules for Made to order: who sees commissions, who may write them, and what is forgotten with a customer. Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { bespoke } from './kinds.ts'
import { wrongCommission } from './piece.ts'


// Something made to order is for whoever sees orders, and for whoever makes it.
export const sees: SeesFor<typeof bespoke> = {
  commission: (me, _one, { tills }) => tills(me),
}

// Every step of something made to order stands in the name of whoever took it, and none goes past the money but for whoever leads.
export const writes: WritesFor<typeof bespoke> = {
  commission: ({ me, was, now, here }) => {
    const wrong = wrongCommission(here, was, now, me)
    return wrong === 'step' ? 'stepped' : wrong ?? true
  },
}

export const forget: ForgetFor<typeof bespoke> = {
  commission: { via: ['row', 'order', 'thread'], fields: ['who', 'title', 'words', 'phone', 'email', 'exact', 'avoid', 'pics', 'marks.words', 'tries.file', 'tries.words', 'tries.said.why', 'steps.why'] },
}
