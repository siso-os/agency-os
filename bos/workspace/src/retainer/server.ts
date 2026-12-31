// origin: siso build. Server-only rules for agreed work by the month: who sees it (and the hours put on it), who may write it,
// when sight changes, and what is forgotten with a customer. Never imported by pages.
import type { ForgetFor, SeesFor, SeesOther, TurnsSightFor, WritesFor } from '../base/server-kind.ts'
import type { Person, Shift, Week } from '../base/model.ts'
import { dayIn, zoneOf } from '../base/clock.ts'
import { mondayOn } from '../rota/plan.ts'
import { leadsDeal, wrongDeal } from './acts.ts'
import type { Here } from './deal.ts'
import type { Monthly, retainer } from './kinds.ts'
import { rowsOf } from './work.ts'

const led = (here: Here, me: Person): Monthly[] => here.all('deal').filter((one) => !!one.row && leadsDeal(here, me, one))
const ledWork = (here: Here, me: Person, one: Pick<Shift, 'on'>): boolean =>
  !!one.on && led(here, me).some((deal) => rowsOf(here, deal).has(one.on!))
function ledWeek(here: Here, me: Person, one: Pick<Week, 'who' | 'monday'>): boolean {
  if (!led(here, me).length) return false
  const zone = zoneOf(here)
  return here.all('shift').some((each) => each.who === one.who && !!each.on && mondayOn(dayIn(each.start, zone)) === one.monday && ledWork(here, me, each))
}


// What a customer pays by the month is for whoever leads the work, and for those above them.
export const sees: SeesFor<typeof retainer> = {
  deal: (me, one, { here, tills }) => tills(me) && leadsDeal(here, me, one),
}

// Whoever leads work agreed by the month sees the hours that were put on it: they say to the customer what those were.
export const seesOther: SeesOther = {
  shift: ledWork,
  week: ledWeek,
}

export const writes: WritesFor<typeof retainer> = {
  deal: ({ me, was, now, here }) => {
    const wrong = wrongDeal(here, was, now, me)
    return wrong === 'lead' ? 'theirs' : wrong ?? true
  },
}

export const turnsSight: TurnsSightFor<typeof retainer> = {
  deal: ({ here, who, was, now, isGuest }) => {
    if (was && now && !('whose' in (was as object)) && !('whose' in (now as object))) return false
    const me = here.one('person', who)
    return !!me && !isGuest(me) && [was, now].some((one) => {
      const part = one as Partial<Monthly> | null
      return !!part?.whose && leadsDeal(here, me, { whose: part.whose })
    })
  },
}

export const forget: ForgetFor<typeof retainer> = {
  deal: { via: ['row'], fields: ['who', 'asks.words', 'asks.said.why', 'aside.why', 'months.note', 'months.did.words', 'ends.why'] },
}
