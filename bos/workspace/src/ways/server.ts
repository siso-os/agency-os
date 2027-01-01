// origin: siso build. Server-only rules for How we do it (`amend`): who sees, sight turns, who writes and customer erasure. Never imported by the browser.
import { noAiInChain } from '../base/seen.ts'
import type { ForgetFor, SeesFor, TurnsSightFor, WritesFor } from '../base/server-kind.ts'
import { canHideSellingNote } from '../docs/door.ts'
import type { Amend, ways } from './kinds.ts'
import { wrongAmend } from './ways.ts'

export const sees: SeesFor<typeof ways> = {
  amend: (me, one, { inside, seenBy, here }) => {
    const doc = here.one('doc', one.doc)
    return inside(me) &&
      !(me.agent && doc && noAiInChain((of, id) => here.one(of, id), doc)) &&
      (!doc?.selling?.hiddenBy || canHideSellingNote(here, me, doc)) &&
      seenBy(here, me.id, 'amend', one)
  },
}

export const turnsSight: TurnsSightFor<typeof ways> = {
  // Sent, a change is there for everybody who reads the page; before that it was its writer's own.
  amend: ({ was, now }) => !!was && !!now && (was as Partial<Amend>).state === 'draft' && (now as Partial<Amend>).state !== 'draft',
}

export const writes: WritesFor<typeof ways> = {
  amend: ({ me, was, now, here }) => {
    const why = me.access === 'guest' ? 'theirs' : wrongAmend(here, me, was, now)
    return !why || (({ gone: 'gone', fixed: 'fixed', name: 'name', theirs: 'pen', waits: 'waits', same: 'alike', said: 'said', own: 'own', moved: 'moved', why: 'unfilled' } as const)[why])
  },
}

export const forget: ForgetFor<typeof ways> = {
  amend: 'open',
}
