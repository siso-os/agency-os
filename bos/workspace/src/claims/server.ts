// origin: siso build. Server-only rules for Sale claims: who sees a claim and which step the rules allow. A payout without a yes, or by whoever claimed, stops here
// whatever the page said. Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { actorOf, moved, WHY } from './kept.ts'
import type { claims } from './kinds.ts'
import { claimStanding } from './paid.ts'
import { ClaimError } from './model.ts'

/** A phone's clock may run ahead a little. */
const AHEAD = 5 * 60_000

export const sees: SeesFor<typeof claims> = {
  saleclaim: (me, one, { here, tills, over, paysFor }) => tills(me) && (over(here, me, one.by) || paysFor(here, me)),
}

export const writes: WritesFor<typeof claims> = {
  saleclaim: ({ me, was, now, here, paysFor, same }) => {
    if (me.agent) return 'agent'
    if (!now) return 'fixed'
    if (!was && now.by !== me.id) return 'name'
    if (now.changed > Date.now() + AHEAD || (was && now.changed < was.changed)) return 'fixed'
    // The proof is a picture that was really sent, by whoever claims.
    if (now.proofs.some((each) => !was?.proofs.some((had) => same(had, each)) && (() => { const file = here.one('file', each.file); return !file || file.by !== now.by || file.size !== each.size || file.type !== each.type })())) return 'unfilled'
    // What went onto an agreed pay is paid there, never a second time from here.
    if (was && now.state === 'paid' && claimStanding(was, here.all('payrun')).inPay) return 'said'
    try { return same(moved(here.all('saleclaim'), was, now, actorOf(here, me, now.by, paysFor(here, me))), now) || (was || now.state === 'submitted' ? 'fixed' : 'step') }
    catch (error) { if (error instanceof ClaimError) return WHY[error.code]; throw error }
  },
}

export const forget: ForgetFor<typeof claims> = { saleclaim: 'open' }
