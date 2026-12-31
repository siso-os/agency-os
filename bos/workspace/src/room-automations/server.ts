// origin: siso build. Server-only rules for Room automations: a room has one client, a rule speaks only in its own client's room and only of that client's news, and nobody who
// does not see the client and stand in the room sees any of it. Never imported by pages.
import type { ForgetFor, SeesCtx, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { Person } from '../base/model.ts'
import { heldRoom, heldRule, ranBy, WHY } from './kept.ts'
import type { roomAutomations } from './kinds.ts'
import { RoomAutomationError } from './model.ts'

/** How far the clock of whoever writes may be from the server's: the count by the hour cannot be got round by turning one back. */
const OFF = 5 * 60_000
const asked = (run: () => boolean) => { try { return run() || 'fixed' } catch (error) { if (error instanceof RoomAutomationError) return WHY[error.code]; throw error } }
const standsIn = (me: Person, client: string, room: string, { here, customers, ofRow, inRoom }: SeesCtx) => customers(me) && ofRow(here, me, client) && inRoom(me, here.one('room', room))

export const sees: SeesFor<typeof roomAutomations> = {
  clientroom: (me, one, ctx) => standsIn(me, one.client, one.id, ctx),
  roomrule: (me, one, ctx) => standsIn(me, one.client, one.room, ctx),
  roomrun: (me, one, ctx) => standsIn(me, one.client, one.room, ctx),
}

export const writes: WritesFor<typeof roomAutomations> = {
  clientroom: ({ me, was, now, here, inRoom, same }) => {
    if (me.agent) return 'agent'
    if (!now) return 'fixed'
    if (!was && now.by !== me.id) return 'name'
    if (!here.one('row', now.client) || !inRoom(me, here.one('room', now.id))) return 'gone'
    if (was && was.client !== now.client) return 'gone'
    return asked(() => same(heldRoom(here.all('clientroom'), was, now, me.id), now))
  },
  roomrule: ({ me, was, now, here, isOwner, inRoom, only, same }) => {
    if (me.agent) return 'agent'
    if (was && was.by !== me.id && !isOwner(me)) return 'theirs'
    if (!now) return true
    if (!was && now.by !== me.id) return 'name'
    if (was && !only(was, now, ['name', 'words', 'on', 'most', 'changed'])) return was.client !== now.client || was.room !== now.room ? 'gone' : 'fixed'
    if (!inRoom(me, here.one('room', now.room))) return 'gone'
    // One in a room that was shut can still be turned off.
    if (was && !now.on && only(was, now, ['on', 'changed'])) return true
    return asked(() => same(heldRule(here.all('clientroom'), now), now))
  },
  roomrun: ({ me, was, now, here, inRoom, same }) => {
    if (me.agent) return 'agent'
    if (was || !now) return 'fixed'
    if (now.by !== me.id) return 'name'
    if (Math.abs(now.at - Date.now()) > OFF) return 'recount'
    if (!inRoom(me, here.one('room', now.room))) return 'gone'
    const said = asked(() => same(ranBy(here, now), now)); if (said !== true) return said
    // The message itself stands in that same room, word for word.
    const message = here.one('message', now.message)
    return message?.room !== now.room ? 'gone' : (message.by === me.id && message.words === now.words) || 'fixed'
  },
}

export const forget: ForgetFor<typeof roomAutomations> = {
  clientroom: { via: ['row:client'], fields: ['name'] },
  roomrule: { via: ['row:client'], fields: ['name', 'words'] },
  roomrun: { via: ['row:client'], fields: ['words'] },
}
