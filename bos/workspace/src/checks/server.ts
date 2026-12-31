// origin: siso build. Server-only rules for Checklists (`list`, `round`): who sees, who writes, sight turns, undo signing and customer erasure. Never imported by the browser.
import type { ForgetFor, SeesFor, SignedFor, TurnsSightFor, WritesFor } from '../base/server-kind.ts'
import type { Checklist, checks } from './kinds.ts'

export const sees: SeesFor<typeof checks> = {
  list: (me, one, { inside, seenBy, here }) => inside(me) && seenBy(here, me.id, 'list', one),
  round: (me, one, { inside, seenBy, here }) => inside(me) && seenBy(here, me.id, 'round', one),
}

export const turnsSight: TurnsSightFor<typeof checks> = {
  list: ({ here, who, was, now, seenBy }) => !!was && !!now && seenBy(here, who, 'list', was as Checklist) !== seenBy(here, who, 'list', now as Checklist),
}

export const writes: WritesFor<typeof checks> = {
  list: (asked) => asked.touched(asked),
  round: ({ me, was, now, isOwner, moved }) => (now?.who !== undefined && now.who !== me.id && !isOwner(me) ? 'theirs' : !now || (moved(was?.answers ?? {}, now.answers).every((step) => !now.answers[step] || now.answers[step].by === me.id) && (now.by === was?.by || !now.by || now.by === me.id)) || 'name'),
}

export const signed: SignedFor<typeof checks> = {
  list: (who, was, now) => (was && now && now.by !== who && now.by !== was.by ? { ...now, by: who } : now),
}

export const forget: ForgetFor<typeof checks> = {
  list: 'open',
  round: { via: ['on'], fields: '*' },
}
