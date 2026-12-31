// origin: siso build. Server-only rules for Shows: who sees a show, who may write it, and forget rules. Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { shows } from './kinds.ts'
import { wrongShow } from './shows.ts'

export const sees: SeesFor<typeof shows> = {
  show: (me, one, { here, inside, isOwner, isAbove }) => inside(me) && (isOwner(me) || one.by === me.id || one.on.includes(me.id) || one.crew.some((c) => c.person === me.id || c.cover === me.id) || one.on.some((id) => isAbove(here, me.id, id))),
}

export const writes: WritesFor<typeof shows> = {
  show: ({ me, was, now }) => (!now ? wrongShow(was, null) : !was ? (now.by === me.id || 'name') : wrongShow(was, now)),
}

export const forget: ForgetFor<typeof shows> = {
  show: 'open',
}
