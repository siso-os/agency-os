// origin: siso build. Server-only rules for Shift desk: who sees desks/cover/handovers, who may write them, and what is forgotten when a talk goes. Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { cover } from './kinds.ts'
import { wrongCover, wrongDesk, wrongHandover } from './may.ts'

// Who answers for whom is for everybody who works here. What one shift leaves for the next speaks of customers, and until it is sent it is only its writer's.
export const sees: SeesFor<typeof cover> = {
  desk: (me, _one, { inside }) => inside(me),
  cover: (me, _one, { inside }) => inside(me),
  handover: (me, one, { customers }) => customers(me) && (!!one.sent || one.from === me.id),
}

export const writes: WritesFor<typeof cover> = {
  desk: ({ me, was, now, here }) => wrongDesk(here, me, was, now) ?? true,
  cover: ({ me, was, now, here }) => wrongCover(here, me, was, now) ?? true,
  handover: ({ me, was, now, here }) => wrongHandover(here, me, was, now) ?? true,
}

export const forget: ForgetFor<typeof cover> = {
  desk: 'open',
  cover: 'open',
  handover: { via: ['open.thread'], fields: ['open.promised', 'open.said'] },
}
