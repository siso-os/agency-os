// origin: siso build. Server-only sight, write and erase rules for Docs. Never imported by pages.
import { noAiInChain, pennedBy } from '../base/seen.ts'
import type { ForgetFor, SeesFor, TurnsSightFor, WritesFor } from '../base/server-kind.ts'
import { soundCourse } from '../ways/course.ts'
import type { Doc, docs } from './kinds.ts'
import { canHideSellingNote, canUnhideSellingNote, looksLikeCustomerPii } from './selling.ts'
import { textOf } from './write.ts'

const READERS = ['seen', 'opened', 'star']

function onlyOwnVote(meId: string, was: Doc, now: Doc): boolean {
  if (!was.selling || !now.selling || was.by === meId) return false
  if (was.selling.row !== now.selling.row || was.selling.kind !== now.selling.kind) return false
  if (was.selling.hiddenBy !== now.selling.hiddenBy || was.selling.hiddenAt !== now.selling.hiddenAt) return false
  const keys = new Set([...Object.keys(was.selling.votes), ...Object.keys(now.selling.votes)])
  for (const key of keys) {
    if (key !== meId && was.selling.votes[key] !== now.selling.votes[key]) return false
  }
  return true
}

export const sees: SeesFor<typeof docs> = {
  doc: (me, one, { here, seenBy }) =>
    !(me.agent && noAiInChain((of, id) => here.one(of, id), one)) &&
    (!one.selling?.hiddenBy || canHideSellingNote(here, me, one)) &&
    seenBy(here, me.id, 'doc', one),
  past: (me, one, { here, inside, seenBy }) => {
    const doc = here.one('doc', one.doc)
    return inside(me) &&
      !!doc &&
      !(me.agent && noAiInChain((of, id) => here.one(of, id), doc)) &&
      (!doc.selling?.hiddenBy || canHideSellingNote(here, me, doc)) &&
      seenBy(here, me.id, 'past', one)
  },
}

export const writes: WritesFor<typeof docs> = {
  doc: (asked) => {
    const { me, was, now, here, same, only, ownKey, touched, saysMore } = asked
    const at = <K extends import('../base/model.ts').Kind>(of: K, id: string | null | undefined) => here.one(of, id)
    const may = (one: Doc | undefined) => !one || pennedBy(at, me, one)
    if (now?.course && !same(was?.course, now.course) && !soundCourse(now.course)) return 'fixed'
    if (now && (!ownKey(me, was?.seen, now.seen) || !ownKey(me, was?.opened, now.opened))) return 'name'
    if (!was && now?.selling && Object.keys(now.selling.votes).length > 0) return 'name'
    if (!was && now?.selling && (now.selling.hiddenBy || now.selling.hiddenAt)) return 'pen'
    if (was?.selling && now && !now.selling) return 'fixed'
    if (now?.selling && (!was?.selling || !same(was.title, now.title) || !same(was.body, now.body))) {
      if (looksLikeCustomerPii(`${now.title}\n${textOf(now.body)}`)) return 'pii'
    }
    // Whoever may read it may say that they have, and give it a star.
    if (was && now && only(was, now, READERS)) return touched(asked)
    // Whoever may read a selling note (never its writer) may toggle their own "useful" vote.
    if (was?.selling && now?.selling && only(was, now, ['selling']) && onlyOwnVote(me.id, was, now)) return touched(asked)
    // Hide/unhide a selling note without deleting it; author may undo only their own hiding.
    if (was?.selling && now?.selling && only(was, now, ['selling', 'shelf']) && !me.agent && me.access !== 'guest' &&
      was.selling.row === now.selling.row && was.selling.kind === now.selling.kind && same(was.selling.votes, now.selling.votes)) {
      const hiddenChanged = was.selling.hiddenBy !== now.selling.hiddenBy || was.selling.hiddenAt !== now.selling.hiddenAt
      if (hiddenChanged) {
        if (now.selling.hiddenBy) {
          if (!canHideSellingNote(here, me, was) || now.selling.hiddenBy !== me.id) return 'pen'
        } else if (!canUnhideSellingNote(here, me, was)) {
          return 'pen'
        }
        return touched(asked)
      }
    }
    // Outside the paths above, nobody may change selling hidden flags, votes, or target product/kind.
    if (was?.selling && now?.selling && (was.selling.hiddenBy !== now.selling.hiddenBy || was.selling.hiddenAt !== now.selling.hiddenAt)) return 'pen'
    if (was?.selling && now?.selling && !same(was.selling.votes, now.selling.votes)) return 'pen'
    if (was?.selling && now?.selling && (was.selling.row !== now.selling.row || was.selling.kind !== now.selling.kind)) return 'fixed'
    if ((was && !may(was)) || (now && now.parent !== was?.parent && !may(here.one('doc', now.parent)))) return 'pen'
    if (was?.locked && (!now || !only(was, now, ['locked', 'by', 'at']))) return 'fixed'
    if (now?.parent && now.parent !== was?.parent) {
      for (let up: Doc | undefined = here.one('doc', now.parent), n = 0; up && n < 1_000; up = here.one('doc', up.parent), n += 1) {
        if (up.id === now.id) return 'circle'
      }
    }
    // Who reads it (and whether AI may read it) is for people to say: an agent neither opens a page nor shuts one.
    if (me.agent && (['only', 'pen', 'with', 'less', 'web', 'noAi'] as const).some((key) => !same(was?.[key], now?.[key]) && !((key === 'only' || key === 'with' || key === 'noAi') && !was))) return 'pen'
    // Its address shows all of it to whoever has it, so nobody opens more than they see themselves or publishes a restricted or noAi page.
    if (now?.web && !same(was?.web, now.web)) {
      let restricted = Boolean(now.only || noAiInChain(at, now))
      if (!restricted) {
        const seen = new Set<string>([now.id])
        for (let up = now.parent ? here.one('doc', now.parent) : undefined; up && !seen.has(up.id); up = up.parent ? here.one('doc', up.parent) : undefined) {
          if (up.only) { restricted = true; break }
          seen.add(up.id)
        }
      }
      if (restricted) return 'gone'
    }
    if (was && now?.web && !same(was.web, now.web) && (saysMore(was) || saysMore(now))) return 'gone'
    if (now?.web && !same(was?.web, now?.web) && !(now.web.by === me.id && /^[\w-]{22,64}$/.test(now.web.key))) return 'fixed'
    return touched(asked)
  },
  past: () => 'server',
}

export const turnsSight: TurnsSightFor<typeof docs> = {
  doc: ({ here, who, was, now, seenBy }) =>
    !!was && !!now && (
      seenBy(here, who, 'doc', was as never) !== seenBy(here, who, 'doc', now as never) ||
      Boolean((was as Doc).noAi) !== Boolean((now as Doc).noAi)
    ),
}

export const forget: ForgetFor<typeof docs> = {
  doc: 'open',
  past: 'open',
}
