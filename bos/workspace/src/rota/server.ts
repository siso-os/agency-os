// origin: siso build. Server-only rules for Rota (`post`, `duty`): who sees, who writes, draft hiding, sight turns and customer erasure. Never imported by the browser.
import type { ForgetFor, PlainlyFor, SeesFor, ServerHere, TurnsSightFor, WritesFor } from '../base/server-kind.ts'
import type { Duty, Give, rota } from './kinds.ts'
import { asTold, mayGive, mayPlan, seesDraft } from './who.ts'
import { plans, waitsGive } from './word.ts'

/** A shift as it was told. Why somebody cannot come is for them and whoever plans. */
function dutyFor(here: ServerHere, who: string, item: Duty, some: Partial<Duty>, whole: boolean): Partial<Duty> {
  const near = !item.give || item.told?.who === who || waitsGive(here, item).includes(who)
  const { why: _why, wrong: _wrong, ...give } = some.give ?? ({} as Partial<Give>)
  return { ...(whole ? asTold(item) : { ...some.told, ...(some.told ? { told: some.told } : {}) }), give: some.give && !near ? give : some.give } as Partial<Duty>
}

export const sees: SeesFor<typeof rota> = {
  post: (me, _one, { inside }) => inside(me),
  duty: (me, one, { inside, here }) => inside(me) && (!!one.told || seesDraft(here, me.id, one)),
}

export const plainly: PlainlyFor<typeof rota> = {
  duty: (item, some, { here, who, me }) => (me && seesDraft(here, who, item) ? some : dutyFor(here, who, item, some as Partial<Duty>, some === (item as unknown)) as typeof some),
}

export const turnsSight: TurnsSightFor<typeof rota> = {
  duty: ({ here, who, item, was, now }) => {
    if (!was || !now) return false
    const one = here.one('duty', item)
    return !!one && seesDraft(here, who, { ...one, ...(was as Partial<Duty>), told: one.told }) !== seesDraft(here, who, one)
  },
}

export const writes: WritesFor<typeof rota> = {
  post: ({ me, was, now, here }) => (!plans(here, me.id) ? 'above' : !now || now.by === me.id || now.by === was?.by || 'name'),
  duty: ({ me, was, now, here, only, same }) => {
    const may = (who: string | undefined) => mayPlan(here, me.id, who)
    if (me.agent && !same(was?.told, now?.told)) return 'tell'
    if (!now) return (may(was!.who) && (!was!.told || may(was!.told.who))) || 'above'
    if (now.by !== me.id && now.by !== was?.by) return 'name'
    if (!was) return (may(now.who) && (!now.told || may(now.told.who))) || 'above'
    // Their own shift is theirs to give away, and one that is given theirs to take. The rest is for whoever plans.
    if (only(was, now, ['give']) && mayGive(me.id, was, now.give)) return true
    const taker = was.give?.taker, yes = !!taker && now.told?.who === taker && only(was, now, ['who', 'told', 'for', 'give']) && only(was.told ?? {}, now.told ?? {}, ['who', 'at'])
    if (yes && taker !== me.id && waitsGive(here, was).includes(me.id)) return true
    return seesDraft(here, me.id, was) ? ((may(was.who) || (!!was.told && may(was.told.who))) && [now.who, now.told?.who].every((who) => who === was.who || who === was.told?.who || who === taker || may(who))) || 'above' : 'above'
  },
}

export const forget: ForgetFor<typeof rota> = {
  post: 'open',
  duty: 'open',
}
