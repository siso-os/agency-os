// origin: siso build. Server-only sight, write and erase rules for the help centre. Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { help } from './kinds.ts'
import { wrongPage } from './pages.ts'

export const sees: SeesFor<typeof help> = { helpshelf: (me, _one, { inside }) => inside(me), helppage: (me, _one, { inside }) => inside(me), helpmiss: (me, _one, { inside }) => inside(me) }

export const writes: WritesFor<typeof help> = {
  helpshelf: ({ me, was, now }) => !now || ((was ? was.by !== now.by : now.by !== me.id) ? (was ? 'fixed' : 'name') : !now.name.trim() || now.name.length > 60 || !Number.isFinite(now.order) ? 'fixed' : true),
  // What is open speaks for the house to everybody: a person opens it, and how often it helped is counted here alone.
  helppage: ({ me, was, now, here, same, sees: seesThing }) => {
    if (!now) return true
    if (was ? was.by !== now.by : now.by !== me.id) return was ? 'fixed' : 'name'
    if (!same(was?.reads, now.reads) || !same(was?.yes, now.yes) || !same(was?.no, now.no)) return 'server'
    if (me.agent && now.on && (!was?.on || !same(was.docs, now.docs))) return 'open'
    if (!same(was?.docs, now.docs) && Object.values(now.docs).some((id) => { const doc = here.one('doc', id); return !doc || !seesThing(here, me.id, 'doc', doc) })) return 'fixed'
    // One that went out of order by itself may still be shut, moved and mended.
    return !!wrongPage(here, now) && !(was?.on && now.on && same(was.docs, now.docs) && was.slug === now.slug) ? 'fixed' : true
  },
  helpmiss: ({ was, now, only }) => (!was ? 'server' : !now || only(was, now, ['off']) || 'server'),
}

export const forget: ForgetFor<typeof help> = { helpshelf: 'open', helppage: 'open', helpmiss: 'open' }
