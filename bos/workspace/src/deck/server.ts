// origin: own build. Server-only rules for Friday cards (`deck`): who sees, who writes and customer erasure. Never imported by the browser.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { deck } from './kinds.ts'

export const sees: SeesFor<typeof deck> = {
  deck: (me, _one, { inside }) => inside(me),
}

export const writes: WritesFor<typeof deck> = {
  deck: ({ me, was, now, isOwner }) => !isOwner(me) ? 'owner' : !now || now.by === (was?.by ?? me.id) || 'name',
}

export const forget: ForgetFor<typeof deck> = {
  deck: 'open',
}
