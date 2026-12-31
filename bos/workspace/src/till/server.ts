// origin: siso build. Server-only rules for Till (`drawer`, `tradeIn`): who sees, who writes, expected cash count, trade-in endpoints and customer erasure. Never imported by the browser.
import type { ForgetFor, SeesFor, SignedFor, WritesFor } from '../base/server-kind.ts'
import { counted } from './drawer.ts'
import type { till } from './kinds.ts'
import { wrongTradeIn } from './trade-in.ts'
export { requests } from './requests.ts'

export const sees: SeesFor<typeof till> = {
  drawer: (me, one, { tills, isOwner }) => tills(me) && (!one.closed || one.by === me.id || isOwner(me)),
  tradeIn: (me, one, { here, tills, ofRow }) => tills(me) && (!one.row || ofRow(here, me, one.row)),
}

export const writes: WritesFor<typeof till> = {
  drawer: ({ me, was, now, isOwner }) => {
    if (!now) return 'fixed'
    if (was ? was.by !== now.by : now.by !== me.id) return was ? 'fixed' : 'name'
    if (was && was.by !== me.id && !isOwner(me)) return 'name'
    return (now.moves.every((one) => one.by === me.id || was?.moves.some((each) => each.id === one.id)) && (!now.closed || !!was?.closed || now.closed.by === me.id)) || 'name'
  },
  tradeIn: ({ here, me, was, now }) => wrongTradeIn(here, me, was, now) ?? true,
}

export const signed: SignedFor<typeof till> = {
  drawer: (_who, was, now, here) => (now && here ? counted(here, was, now) : now),
}

export const forget: ForgetFor<typeof till> = {
  drawer: 'open',
  tradeIn: { via: ['row', 'order'], fields: ['who', 'pickupAddress', 'description', 'undone.why'] },
}
