// origin: siso build. Server-only sight, write and erasure rules for Profit. Never imported by the browser.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { profit } from './kinds.ts'

export const sees: SeesFor<typeof profit> = {
  // The books of the accountant: for whoever keeps the books, and what goods cost is in all of them (`sees`).
  journal: (me, _one, { here, books }) => books(here, me),
  asset: (me, _one, { here, books }) => books(here, me),
  handed: (me, _one, { here, books }) => books(here, me),
  plan: (me, _one, { here, books }) => books(here, me),
  cost: (me, _one, { here, books }) => books(here, me),
  budget: (me, _one, { here, books }) => books(here, me),
  closing: (me, _one, { here, books }) => books(here, me),
  transfer: (me, _one, { here, books }) => books(here, me),
  saleCheck: (me, _one, { here, books }) => books(here, me),
  prepaid: (me, _one, { here, books }) => books(here, me),
}

export const writes: WritesFor<typeof profit> = {
  // Who may say yes to what, and what a closed month refuses, is asked for every door at once (profit/gate.ts).
  // A page of the journal is written once, and reckoned again before it is taken (`books/journal.ts`); a file stays as it was sent.
  journal: ({ me, was, now }) => (!now || was ? 'fixed' : now.by === me.id || 'name'),
  handed: ({ me, was, now }) => (!now || was ? 'fixed' : now.by === me.id || 'name'),
  asset: ({ me, was, now, isOwner }) => (!now ? isOwner(me) || 'owner' : now.by === me.id || now.by === was?.by || 'name'),
  plan: ({ me, was, now, isOwner }) => (!now ? isOwner(me) || 'owner' : now.by === me.id || now.by === was?.by || 'name'),
  cost: ({ me, was, now }) => (!now ? 'fixed' : now.by === me.id || now.by === was?.by || 'name'),
  budget: ({ me, was, now }) => (!now ? 'fixed' : now.by === me.id || now.by === was?.by || 'name'),
  closing: ({ me, was, now }) => (!now ? 'fixed' : me.agent && now.state !== 'asked' ? 'agent' : now.by === me.id || now.by === was?.by || 'name'),
  transfer: ({ me, was, now }) => (!now || was ? 'fixed' : now.by === me.id || 'name'),
  saleCheck: ({ me, was, now }) => (!now ? 'fixed' : me.agent ? 'agent' : now.events.at(-1)?.by === me.id && (now.by === me.id || now.by === was?.by) ? true : 'name'),
  prepaid: ({ me, was, now, isOwner }) => (!now ? isOwner(me) || 'owner' : now.by === me.id || now.by === was?.by || 'name'),
}

export const forget: ForgetFor<typeof profit> = {
  cost: 'open', budget: 'open', closing: 'open', transfer: 'open',
  journal: 'open', asset: 'open', handed: 'open', plan: 'open', saleCheck: 'open', prepaid: 'open',
}
