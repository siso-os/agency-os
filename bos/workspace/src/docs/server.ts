// origin: siso build. Server-only sight, write and erase rules for Docs. Never imported by pages.
import { pennedBy } from '../base/seen.ts'
import type { ForgetFor, SeesFor, TurnsSightFor, WritesFor } from '../base/server-kind.ts'
import { soundCourse } from '../ways/course.ts'
import type { Doc, docs } from './kinds.ts'

const READERS = ['seen', 'opened', 'star']

export const sees: SeesFor<typeof docs> = {
  doc: (me, one, { here, seenBy }) => seenBy(here, me.id, 'doc', one),
  past: (me, one, { here, inside, seenBy }) => inside(me) && seenBy(here, me.id, 'past', one),
}

export const writes: WritesFor<typeof docs> = {
  doc: (asked) => {
    const { me, was, now, here, same, only, ownKey, touched, saysMore } = asked
    const at = <K extends import('../base/model.ts').Kind>(of: K, id: string | null | undefined) => here.one(of, id)
    const may = (one: Doc | undefined) => !one || pennedBy(at, me, one)
    if (now?.course && !same(was?.course, now.course) && !soundCourse(now.course)) return 'fixed'
    if (now && (!ownKey(me, was?.seen, now.seen) || !ownKey(me, was?.opened, now.opened))) return 'name'
    // Whoever may read it may say that they have, and give it a star.
    if (was && now && only(was, now, READERS)) return touched(asked)
    if ((was && !may(was)) || (now && now.parent !== was?.parent && !may(here.one('doc', now.parent)))) return 'pen'
    if (was?.locked && (!now || !only(was, now, ['locked', 'by', 'at']))) return 'fixed'
    if (now?.parent && now.parent !== was?.parent) {
      for (let up: Doc | undefined = here.one('doc', now.parent), n = 0; up && n < 1_000; up = here.one('doc', up.parent), n += 1) {
        if (up.id === now.id) return 'circle'
      }
    }
    // Who reads it is for people to say: an agent neither opens a page nor shuts one.
    if (me.agent && (['only', 'pen', 'with', 'less', 'web'] as const).some((key) => !same(was?.[key], now?.[key]) && !((key === 'only' || key === 'with') && !was))) return 'pen'
    // Its address shows all of it to whoever has it, so nobody opens more than they see themselves or publishes a restricted page.
    if (now?.web && !same(was?.web, now.web)) {
      let restricted = Boolean(now.only)
      for (let up = now.parent ? here.one('doc', now.parent) : undefined, n = 0; up && n < 1_000; up = up.parent ? here.one('doc', up.parent) : undefined, n += 1) {
        if (up.only) { restricted = true; break }
      }
      if (restricted) return 'gone'
    }
    if (was && now?.web && !same(was.web, now.web) && (saysMore(was) || saysMore(now))) return 'gone'
    if (now?.web && !same(was?.web, now.web) && !(now.web.by === me.id && /^[\w-]{22,64}$/.test(now.web.key))) return 'fixed'
    return touched(asked)
  },
  past: () => 'server',
}

export const turnsSight: TurnsSightFor<typeof docs> = {
  doc: ({ here, who, was, now, seenBy }) =>
    !!was && !!now && seenBy(here, who, 'doc', was as never) !== seenBy(here, who, 'doc', now as never),
}

export const forget: ForgetFor<typeof docs> = {
  doc: 'open',
  past: 'open',
}
