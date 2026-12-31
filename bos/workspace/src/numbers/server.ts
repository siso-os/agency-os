// origin: siso build. Server-only sight, write and erase rules for Numbers. Never imported by pages.
import type { ForgetFor, SeesFor, TurnsSightFor, WritesFor } from '../base/server-kind.ts'
import type { Alarm, Card, numbers } from './kinds.ts'

export const sees: SeesFor<typeof numbers> = {
  // A board's name is for everybody who works here; what a card, goal, digest or alarm says, only for those who see what it is made of.
  panel: (me, _one, { inside }) => inside(me),
  card: (me, one, { here, seenBy }) => seenBy(here, me.id, 'card', one),
  goal: (me, one, { here, seenBy }) => seenBy(here, me.id, 'goal', one),
  digest: (me, one, { here, seenBy }) => seenBy(here, me.id, 'digest', one),
  alarm: (me, one, { here, seenBy }) => seenBy(here, me.id, 'alarm', one),
}

export const writes: WritesFor<typeof numbers> = {
  panel: (asked) => asked.touched(asked),
  // Whoever made a card sees it because of that, so its maker stays its maker.
  card: ({ me, was, now }) => !now || (was ? was.by === now.by || 'fixed' : now.by === me.id || 'name'),
  goal: ({ me, was, now, isOwner, only }) => {
    if (was && now && was.by !== now.by) return 'fixed'
    if (!was) return now!.by !== me.id ? 'name' : !now!.won || 'fixed'
    // Kept by one person: they, whoever set it and an owner change it. That it was reached anybody's page may write down, once.
    return was.who === me.id || was.by === me.id || isOwner(me) || (!!now && !was.won && only(was, now, ['won'])) || 'theirs'
  },
  digest: ({ me, was, now, isOwner }) => {
    if (was && now && was.by !== now.by) return 'fixed'
    if (!was) return now!.by === me.id || 'name'
    return was.by === me.id || isOwner(me) || 'theirs'
  },
  alarm: ({ me, was, now, isOwner }) => {
    if (was && now && was.by !== now.by) return 'fixed'
    if (!was) return now!.by === me.id || 'name'
    return was.by === me.id || isOwner(me) || 'theirs'
  },
}

const turnsCardOrGoal = (of: 'card' | 'goal' | 'alarm'): TurnsSightFor<typeof numbers>['card'] =>
  ({ here, who, item, was, now, seenBy }) => {
    if (!was || !now) return false
    const one = here.one(of, item), part = was as Partial<Card | Alarm>
    return !!one
      && ('ask' in part || 'goal' in part || 'ask' in (now as Partial<Card | Alarm>) || 'goal' in (now as Partial<Card>))
      && seenBy(here, who, of, one as never) !== seenBy(here, who, of, { ...one, ...part, ask: { ...one.ask, ...part.ask } } as never)
  }

export const turnsSight: TurnsSightFor<typeof numbers> = {
  card: turnsCardOrGoal('card'),
  goal: turnsCardOrGoal('goal'),
  alarm: turnsCardOrGoal('alarm'),
}

export const forget: ForgetFor<typeof numbers> = {
  panel: 'open',
  card: 'open',
  goal: 'open',
  digest: 'open',
  alarm: 'open',
}
