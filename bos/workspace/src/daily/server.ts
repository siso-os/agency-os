// origin: siso build. Server-only rules for Day report (`daily`): who sees, who writes, sealing and customer erasure. Never imported by the browser.
import type { ForgetFor, SeesFor, SignedFor, WritesFor } from '../base/server-kind.ts'
import { dailyId, maySend, sealed } from './day.ts'
import type { daily } from './kinds.ts'

export const sees: SeesFor<typeof daily> = {
  daily: (me, one, { over, here }) => !me.agent && over(here, me, one.who),
}

export const writes: WritesFor<typeof daily> = {
  daily: ({ me, was, now, here }) => {
    if (!now) return 'fixed'
    if (now.who !== me.id || (was && was.who !== now.who)) return 'name'
    if (now.id !== dailyId(now.who, now.day) || !/^\d{4}-\d{2}-\d{2}$/.test(now.day)) return 'fixed'
    const may = maySend(here, was ?? undefined, now.day, Date.now())
    return !('cannot' in may) || (may.cannot === 'shut' ? 'shut' : 'early')
  },
}

export const signed: SignedFor<typeof daily> = {
  daily: (_who, _was, now, here) => (now && here ? sealed(here, now) : now),
}

export const forget: ForgetFor<typeof daily> = {
  daily: 'open',
}
