// origin: siso build. Server-only rules for Safety: who sees sealed lists and cases, who may write them, and what is forgotten when a customer talk goes. Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { care } from './kinds.ts'
import { wrongGuard, wrongIncident } from './may.ts'
import { readsGuard, seesIncident } from './who.ts'


// What is private about somebody is theirs and one keeper's: an owner has no key to it. A case is for the few who look after it.
export const sees: SeesFor<typeof care> = {
  guard: (me, one, { here }) => readsGuard(here, me, one),
  incident: (me, one, { here }) => seesIncident(here, me, one),
}

export const writes: WritesFor<typeof care> = {
  guard: ({ me, was, now, here }) => wrongGuard(here, me, was, now) ?? true,
  incident: ({ me, was, now, here }) => wrongIncident(here, me, was, now) ?? true,
}

export const forget: ForgetFor<typeof care> = {
  guard: 'open',
  incident: { via: ['thread'], fields: ['proof.from', 'proof.words', 'steps.words'] },
}
