// origin: siso build. Server-only rules for Coach: who sees scores/focus/practice, who may write them, what is hidden before done,
// when sight turns, and what is forgotten when a customer talk goes. Never imported by pages.
import type { ForgetFor, PlainlyFor, SeesFor, TurnsSightFor, WritesFor } from '../base/server-kind.ts'
import type { coach, Score } from './kinds.ts'
import { seesFocus, seesPractice, seesScore, wrongFocus, wrongPractice, wrongRubric, wrongScore } from './may.ts'


// What good looks like is for everybody. How somebody did is for them and those above them, never for a colleague (`coach/may.ts`).
export const sees: SeesFor<typeof coach> = {
  rubric: (me, _one, { inside }) => inside(me),
  score: (me, one, { here, inside }) => inside(me) && seesScore(here, me, one),
  focus: (me, one, { here, inside }) => inside(me) && seesFocus(here, me, one),
  practice: (me, one, { here, inside }) => inside(me) && seesPractice(here, me, one),
}

export const writes: WritesFor<typeof coach> = {
  rubric: ({ me, was, now, here }) => wrongRubric(here, me, was, now) ?? true,
  score: ({ me, was, now, here }) => wrongScore(here, me, was, now) ?? true,
  focus: ({ me, was, now, here }) => wrongFocus(here, me, was, now) ?? true,
  practice: ({ me, was, now, here }) => wrongPractice(here, me, was, now) ?? true,
}

// Whoever asked somebody to look as well learns nothing before that look is finished.
export const plainly: PlainlyFor<typeof coach> = {
  score: (item, some, { who }) => (!item.done && item.judge !== who && 'lines' in (some as object) ? { ...some, lines: {} } : some),
}

// Whoever is asked to look as well stops seeing what others found, and sees it once their own look is done.
export const turnsSight: TurnsSightFor<typeof coach> = {
  score: ({ here, who, item, was, now }) => {
    const one = (here.one('score', item) ?? was ?? now) as Score
    return !!one.how && one.judge === who && (!was || !now || 'done' in (now as object))
  },
}

export const forget: ForgetFor<typeof coach> = {
  rubric: 'open',
  focus: 'open',
  practice: 'open',
  score: { via: ['on'], fields: ['on.name', 'lines.*.why', 'better', 'said.words', 'asks.why'] },
}
