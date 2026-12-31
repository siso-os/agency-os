// origin: siso build. Server-only rules for Quests: who sees quests/done/swaps/treats, who may write them, what is blurred on the table, and forget rules. Never imported by pages.
import type { ForgetFor, PlainlyFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { quests } from './kinds.ts'
import { doneFor, looksAfter, seesQuest, wrongDone, wrongQuest, wrongSwap, wrongTreat } from './quests.ts'

// A quest for somebody by name is between them and whoever leads them. What was done stands on the table, but not of whoever wants out of it.
// What one quest was changed for is nobody else's to know, not an owner's either.
export const sees: SeesFor<typeof quests> = {
  quest: (me, one, { here, inside }) => inside(me) && seesQuest(here, me, one),
  questdone: (me, one, { here, inside }) => inside(me) && !me.agent && (one.who === me.id || looksAfter(here, me.id, one.who) || ((one.state === 'counted' || one.state === 'yes') && !here.one('person', one.who)?.plain)),
  questswap: (me, one) => one.who === me.id,
  treat: (me, one, { here }) => !me.agent && (one.who === me.id || looksAfter(here, me.id, one.who)),
}

export const writes: WritesFor<typeof quests> = {
  quest: ({ me, was, now, here }) => wrongQuest(here, me, was, now) ?? true,
  questdone: ({ me, was, now, here }) => wrongDone(here, me, was, now) ?? true,
  questswap: ({ me, was, now, here }) => wrongSwap(here, me, was, now) ?? true,
  treat: ({ me, was, now, here }) => wrongTreat(here, me, was, now) ?? true,
}

export const plainly: PlainlyFor<typeof quests> = {
  questdone: (item, some, { here, me }) => (me ? doneFor(here, me, item, some) : some),
}

export const forget: ForgetFor<typeof quests> = {
  quest: 'open',
  questdone: 'open',
  questswap: 'open',
  treat: 'open',
}
