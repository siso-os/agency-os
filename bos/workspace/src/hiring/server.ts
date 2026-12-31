// origin: siso build. Server-only sight, write and erase rules for hiring. Whoever looks after a job and the owners read of the people who applied, never an agent.
import type { ForgetFor, PlainlyFor, SeesFor, TurnsSightFor, WritesFor } from '../base/server-kind.ts'
import { looksAfter, mayHire, seesOpening, wrongOpening } from './jobs.ts'
import type { Hopeful, hiring, Opening } from './kinds.ts'

export const sees: SeesFor<typeof hiring> = {
  opening: (me, one, { here }) => seesOpening(here as never, me, one),
  hopeful: (me, one, { here }) => looksAfter(me, here.one('opening', one.opening)),
}

/** What a job pays, where the house keeps that to itself, is known to whoever chooses for it. */
export const plainly: PlainlyFor<typeof hiring> = {
  opening: (item, some, { here, me }) => (item.pay?.hidden && !looksAfter(me, item) && !mayHire(here as never, me) && 'pay' in (some as object) ? { ...some, pay: undefined } : some),
}
/** A job goes on the web, or somebody is put on it or taken off: they see other people from then on. */
export const turnsSight: TurnsSightFor<typeof hiring> = {
  opening: ({ here, who, item, was, now }) => { const one = here.one('opening', item), me = here.one('person', who); if (!was || !now || !one) return false; const had: Opening = { ...one, ...(was as Partial<Opening>) }; return seesOpening(here as never, me, had) !== seesOpening(here as never, me, one) || looksAfter(me, had) !== looksAfter(me, one) },
}

/** What they told us themselves is never changed here, and neither is what the server wrote down. */
const THEIRS = ['words', 'answers', 'files', 'came', 'keep', 'at', 'by', 'opening'] as const satisfies (keyof Hopeful)[]
export const writes: WritesFor<typeof hiring> = {
  opening: ({ me, was, now, here, same, isOwner }) => {
    const ours = looksAfter(me, was ?? now ?? undefined) || mayHire(here as never, me)
    // An agent may write one; that it stands on the web, who reads the letters and what it pays is said by a person.
    if (me.agent) { if (!now || now.on || (was && (was.lead !== now.lead || !same(was.team, now.team) || !same(was.pay, now.pay) || was.shut !== now.shut))) return now?.on ? 'open' : 'theirs'; if (!was && now.team?.length) return 'theirs' }
    else if (!ours) return 'theirs'
    if (!now) return here.all('hopeful').some((one) => one.opening === was!.id) ? 'held' : isOwner(me) || was!.by === me.id || was!.lead === me.id || 'theirs'
    if (was ? was.by !== now.by : now.by !== me.id) return was ? 'fixed' : 'name'
    // Somebody who is put on it reads what people wrote about themselves: whoever leads it or an owner says who.
    if (was && !isOwner(me) && was.lead !== me.id && was.by !== me.id && (was.lead !== now.lead || !same(was.team, now.team))) return 'theirs'
    if ([now.lead, ...(now.team ?? [])].some((id) => { const one = here.one('person', id); return !one || !!one.agent || one.access === 'guest' })) return 'fixed'
    const bad = wrongOpening(here as never, now)
    return bad && !(was?.on && now.on && same(was.docs, now.docs) && was.slug === now.slug && (bad === 'words' || bad === 'gap' || (bad === 'lead' && was.lead === now.lead))) ? 'fixed' : true
  },
  hopeful: ({ me, was, now, here, same, only }) => {
    const opening = here.one('opening', (now ?? was)!.opening); if (!looksAfter(me, opening)) return 'theirs'
    if (!now) return true
    if (!now.name.trim() || !opening!.steps.some((step) => step.id === now.step)) return 'fixed'
    if (!was) return now.by !== me.id ? 'name' : now.letters?.length || now.end || now.person || now.files?.length || now.answers ? 'fixed' : true
    if (THEIRS.some((key) => !same(was[key], now[key]))) return 'fixed'
    // A mark is one's own; a letter is written once, in one's own name, and only the server says that it went.
    const marks = new Set([...Object.keys(was.marks ?? {}), ...Object.keys(now.marks ?? {})]); if ([...marks].some((who) => who !== me.id && !same(was.marks?.[who], now.marks?.[who]))) return 'name'
    const had = was.letters ?? [], has = now.letters ?? []; if (had.some((one, n) => !same(one, has[n])) || has.slice(had.length).some((one) => one.by !== me.id || !!one.went || !one.words)) return 'fixed'
    if (now.end && !same(was.end, now.end) && now.end.by !== me.id) return 'name'
    return !!only(was, now, ['name', 'email', 'phone', 'step', 'end', 'past', 'marks', 'letters', 'day', 'person']) || 'fixed'
  },
}

export const forget: ForgetFor<typeof hiring> = { opening: 'open', hopeful: 'open' }
