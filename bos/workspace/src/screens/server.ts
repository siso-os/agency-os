// origin: siso build. Server-only rules for Screens (`screen`, `part`): who sees, who writes, sight turns and customer erasure. Never imported by the browser.
import type { Person } from '../base/model.ts'
import type { ForgetFor, SeesFor, TurnsSightFor, WritesFor } from '../base/server-kind.ts'
import { leashOf } from '../hands/may.ts'
import { isOwner } from '../base/line.ts'
import type { Screen, screens } from './kinds.ts'
import { maySee } from './who.ts'

/** Whoever made a screen, whoever runs the place, and an agent that may write pages, change what stands on it. */
const laysOut = (me: Person, one: Screen) => one.by === me.id || isOwner(me) || (!!me.agent && maySee(one, me) && leashOf(me, 'pages') !== 'never')

export const sees: SeesFor<typeof screens> = {
  screen: (me, one, { inside }) => inside(me) && maySee(one, me),
  part: (me, one, { inside, here }) => { const on = here.one('screen', one.screen); return !!on && inside(me) && maySee(on, me) },
}

export const turnsSight: TurnsSightFor<typeof screens> = {
  screen: ({ here, who, item, was, now }) => {
    if (!was || !now) return false
    const me = here.one('person', who), one = here.one('screen', item)
    const forWhom = (['who', 'draft'] as const).filter((key) => key in (was as object) || key in (now as object))
    const as = (part: Partial<Screen>) => maySee({ ...one!, ...Object.fromEntries(forWhom.map((key) => [key, part[key]])) }, me!)
    return !!me && !!one && forWhom.length > 0 && as(was as Partial<Screen>) !== as(now as Partial<Screen>)
  },
}

export const writes: WritesFor<typeof screens> = {
  screen: ({ me, was, now }) => (!was ? now!.by === me.id || 'name' : now && was.by !== now.by ? 'fixed' : laysOut(me, was) || 'theirs'),
  part: ({ me, was, now, here }) => { if (was && now && was.screen !== now.screen) return 'fixed'; const on = here.one('screen', (now ?? was)!.screen); return (!on && !now) || (!!on && laysOut(me, on)) || 'theirs' },
}

export const forget: ForgetFor<typeof screens> = {
  screen: 'open',
  part: 'open',
}
