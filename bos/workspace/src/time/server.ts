// origin: siso build. Server-only sight, write, signing, redaction and erasure rules for Time. Never imported by the browser.
import type { ForgetFor, PlainlyFor, SeesFor, ServerHere, SignedFor, TurnsSightFor, WritesFor } from '../base/server-kind.ts'
import type { Person } from '../base/model.ts'
import { holdsShift, kept as weekKept, visibleWeek, wrongWeek } from '../pay/week.ts'
import { isAbove, isOwner, mayAnswerFor } from '../base/line.ts'
import { tooMany } from './allow.ts'
import type { Leave, time, Week } from './kinds.ts'
import { wrongFix } from './right.ts'

const over = (here: ServerHere, me: Person, who: string) => who === me.id || isOwner(me) || isAbove(here, me.id, who)
const answersOff = (here: ServerHere, me: Person, one: Leave) => over(here, me, one.who) || mayAnswerFor(here, me.id, one.who, 'off')

export const sees: SeesFor<typeof time> = {
  // Whoever leads work agreed by the month sees the hours that were put on it: they say to the customer what those were.
  shift: (me, one, { here, seesOther }) => over(here, me, one.who) || seesOther().some((each) => each.shift?.(here, me, one)),
  // That somebody is away is for everybody who works here; why, and what was only asked, for them and whoever answers it (`asSeen`).
  leave: (me, one, { here, inside }) => answersOff(here, me, one) || (inside(me) && one.state === 'yes'),
  week: (me, one, { here, paysFor, seesOther }) => over(here, me, one.who) || mayAnswerFor(here, me.id, one.who, 'week') || paysFor(here, me) || seesOther().some((each) => each.week?.(here, me, one)),
}

export const writes: WritesFor<typeof time> = {
  // Hours of a week that is handed in stand; whoever is above them may put one right, with a reason and with what stood before beside it, and a clock that still runs may stop.
  shift: ({ me, was, now, here, only }) =>
    (was && now && was.who !== now.who ? 'fixed' : !over(here, me, (was ?? now)!.who) ? 'name' : (was ?? now)!.who === me.id && !isOwner(me) && !(was && was.end === undefined && now && only(was, now, ['end', 'on', 'note'])) && [was, now].some((one) => !!one && holdsShift(here, one)) ? 'handed' : ({ own: 'righted', why: 'unpicked', stands: 'fixes' } as const)[wrongFix(here, me, was, now)!] ?? true),
  // An owner has nobody to ask: their own days off and hours stand as soon as they say so.
  leave: ({ me, was, now, here, only, moved }) => {
    // More than is left has to be said when it is asked: then whoever answers sees it. An owner takes their own.
    if (now?.state === 'asked' && now.who === me.id && !isOwner(me) && !now.over && (!was || was.from !== now.from || was.until !== now.until || was.kind !== now.kind || was.half !== now.half) && tooMany(here, now) > 0) return 'rest'
    if (now?.answeredAt !== undefined && (!Number.isSafeInteger(now.answeredAt) || now.answeredAt <= 0 || !now.by || now.state === 'asked')) return 'fixed'
    if (now?.half && now.from !== now.until) return 'fixed'
    if (!was) return now!.who !== me.id ? 'name' : now!.state === 'asked' ? (!now!.by && !now!.why) || 'own' : (isOwner(me) && now!.state === 'yes' && now!.by === me.id) || 'own'
    if (!now) return over(here, me, was.who) || 'above'
    if (was.who !== now.who) return 'fixed'
    if (was.who === me.id && !isOwner(me)) return (was.state === 'asked' && !moved(was, now).some((key) => ['state', 'by', 'answeredAt', 'why'].includes(key))) || only(was, now, ['noteFile']) ? true : 'own'
    if (was.who === me.id) return now.by === me.id || (now.state === 'asked' && !now.by) || 'name'
    return !mayAnswerFor(here, me.id, was.who, 'off') ? 'above' : !only(was, now, ['state', 'by', 'answeredAt', 'why', 'at', 'cover']) ? 'theirs' : now.by === me.id || (now.state === 'asked' && !now.by) || 'name'
  },
  week: ({ me, was, now, here, same }) => {
    if (me.agent && (!same(was?.paid, now?.paid) || !same(was?.payments, now?.payments))) return 'agent'
    const wrong = wrongWeek(here, was, now, me)
    return !wrong || ({ name: 'name', own: 'own', fixed: 'fixed', above: 'above', role: 'role', theirs: 'theirs', why: 'unpicked', moved: 'seen', state: 'said', agreed: 'agreed', worth: 'unfilled', early: 'early', over: 'fixed', amount: 'fixed', under: 'fixed', raced: 'seen' } as const)[wrong]
  },
}

export const signed: SignedFor<typeof time> = {
  week: (who, was, now, here) => (now && here ? weekKept(here, was, now, who) : now),
}

export const plainly: PlainlyFor<typeof time> = {
  // What a week is worth is for whom it is, those above them and whoever pays; whoever only answers for the hours sees the hours.
  week: (item, some, { here, me }) => visibleWeek(here, me, item.who, some as Partial<Week>) as typeof some,
  leave: (item, some, { here, me }) => {
    if (!me || answersOff(here, me, item)) return some
    const { note: _note, why: _why, noteFile: _noteFile, ...rest } = some as Partial<Leave>
    return { ...rest, ...(rest.kind ? { kind: 'other' } : {}) } as typeof some
  },
}

export const turnsSight: TurnsSightFor<typeof time> = {
  leave: ({ was, now }) => !!was && !!now && (was as Leave).state !== (now as Leave).state && ((was as Leave).state === 'yes' || (now as Leave).state === 'yes'),
}

export const forget: ForgetFor<typeof time> = { shift: 'open', leave: 'open', week: 'open' }
