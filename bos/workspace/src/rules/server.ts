// origin: siso build. Server-only rules for Automations (`rule`, `ran`): who sees, who writes and customer erasure. Never imported by the browser.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { allActs, MAX_IF_DEPTH, maxIfDepth } from './flow.ts'
import type { rules } from './kinds.ts'

export const sees: SeesFor<typeof rules> = {
  rule: (me, _one, { inside }) => inside(me),
  ran: (me, _one, { isOwner }) => isOwner(me),
}

export const writes: WritesFor<typeof rules> = {
  rule: ({ me, was, now, here, isOwner, inRoom }) => {
    if (!isOwner(me)) return 'owner'
    if (now && now.by !== (was ? was.by : me.id)) return 'name'
    if (now && maxIfDepth(now.then) > MAX_IF_DEPTH) return 'unfit'
    return !now || allActs(now.then).every((act) => { const room = act.do === 'say' ? here.one('room', act.room) : undefined; return !room || inRoom(me, room) }) || 'gone'
  },
  ran: () => 'server',
}

export const forget: ForgetFor<typeof rules> = {
  rule: 'open',
  ran: 'open',
}
