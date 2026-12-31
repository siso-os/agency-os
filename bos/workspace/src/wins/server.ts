// origin: siso build. Server-only rules for Wins (`thanks`): who sees, who writes and customer erasure. Never imported by the browser.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { wins } from './kinds.ts'

export const sees: SeesFor<typeof wins> = {
  thanks: (me, _one, { inside }) => inside(me),
}

export const writes: WritesFor<typeof wins> = {
  // Thanks are said in one's own name and never to oneself. Anybody may be glad with them; the words stay whoever's they are.
  thanks: ({ me, was, now, isOwner, only, ownKey }) => {
    if (!now) return was!.by === me.id || isOwner(me) || 'theirs'
    if (now.by !== (was ? was.by : me.id) || now.to.includes(now.by) || !ownKey(me, was?.glad, now.glad)) return 'name'
    return !was || only(was, now, ['glad']) || (was.by === me.id ? only(was, now, ['words', 'mark', 'ink', 'glad']) || 'fixed' : 'theirs')
  },
}

export const forget: ForgetFor<typeof wins> = {
  thanks: 'open',
}
