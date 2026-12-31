// origin: own build. Server-only rules for News: an owner picks, only the server brings stories, and what somebody has read is theirs. Never imported by the browser.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { briefingnews } from './kinds.ts'
import { wrongPick } from './list.ts'

// An agent gets none of it: words a stranger wrote could be read as something to do.
export const sees: SeesFor<typeof briefingnews> = {
  newspick: (me, _one, { inside }) => inside(me),
  newsstory: (me, _one, { inside }) => inside(me) && !me.agent,
  newsgot: (me, _one, { inside }) => inside(me) && !me.agent,
  newsread: (me, one, { inside }) => inside(me) && one.id === me.id,
}

export const writes: WritesFor<typeof briefingnews> = {
  newspick: ({ me, now, isOwner }) => (!isOwner(me) ? 'owner' : !now ? true : now.by !== me.id ? 'name' : now.sample ? 'server' : wrongPick(now) ?? true),
  newsstory: () => 'server',
  newsgot: () => 'server',
  newsread: ({ me, was, now }) => ((now ?? was)!.id !== me.id ? 'theirs' : !now || (Array.isArray(now.ids) && now.ids.length <= 1000 && now.ids.every((one) => typeof one === 'string' && one.length <= 120)) || 'unfit'),
}

export const forget: ForgetFor<typeof briefingnews> = { newspick: 'open', newsstory: 'open', newsgot: 'open', newsread: 'open' }
