// origin: siso build. Server-only rules for Revenue share: who sees the ledger, and that an invoice is what the rules make of it at this moment. One on a rate older than a
// day, or with a figure of its own, stops here whatever the page said. Never imported by pages.
import type { ForgetFor, SeesFor, SeesCtx, WritesFor } from '../base/server-kind.ts'
import type { Person } from '../base/model.ts'
import { agreedClaims } from '../claims/index.ts'
import { ratesOf } from '../pay/index.ts'
import { billedOn, billId, checkRate, checkSale, made, overlaps, standing, WHY, ratesFor } from './kept.ts'
import type { revshare } from './kinds.ts'
import { RevshareError } from './model.ts'

const invoicesIn = (here: SeesCtx['here']) => here.all('shareinvoice').map((one) => standing(one, here.one('bill', billId(one))))
/** How far the clock of whoever writes may be from the server's: a rate cannot be made fresh by turning a clock back. */
const OFF = 5 * 60_000
const keeps = (me: Person, { here, tills, paysFor }: Pick<SeesCtx, 'here' | 'tills' | 'paysFor'>) => !me.agent && tills(me) && paysFor(here, me)
const asked = (run: () => true | (typeof WHY)[keyof typeof WHY]) => { try { return run() } catch (error) { if (error instanceof RevshareError) return WHY[error.code]; throw error } }

export const sees: SeesFor<typeof revshare> = {
  sharesale: (me, one, ctx) => keeps(me, ctx) && ctx.ofRow(ctx.here, me, one.client),
  fxrate: (me, _one, ctx) => keeps(me, ctx),
  shareinvoice: (me, one, ctx) => keeps(me, ctx) && ctx.ofRow(ctx.here, me, one.client),
}

export const writes: WritesFor<typeof revshare> = {
  sharesale: ({ me, was, now, here, paysFor, only }) => {
    if (me.agent) return 'agent'
    if (!paysFor(here, me)) return 'role'
    if (billedOn(invoicesIn(here), (now ?? was)!.id)) return 'agreed'
    if (!now) return true
    if (was ? !only(was, now, ['on', 'currency', 'net', 'words', 'state']) : now.by !== me.id) return was ? 'fixed' : 'name'
    if (!here.one('row', now.client)) return 'gone'
    if (!was && now.claim) {
      const claim = agreedClaims(here.all('saleclaim')).find((one) => one.id === now.claim)
      if (!claim || claim.amount !== now.net || claim.currency !== now.currency) return 'unfilled'
      if (here.all('sharesale').some((one) => one.claim === now.claim)) return 'said'
    }
    return asked(() => { checkSale(now); return true })
  },
  fxrate: ({ me, was, now, here, paysFor }) => {
    if (me.agent) return 'agent'
    if (!paysFor(here, me)) return 'role'
    if (was || !now) return 'fixed'
    if (now.by !== me.id) return 'name'
    if (now.asOf > Date.now() + OFF || now.asOf > now.at) return 'early'
    return asked(() => { checkRate(now); return true })
  },
  shareinvoice: ({ me, was, now, here, paysFor, only, same }) => {
    if (me.agent) return 'agent'
    if (!paysFor(here, me)) return 'role'
    if (!now) return 'fixed'
    const bill = here.one('bill', billId(now))
    // Closed here, its bill says the same: the two are written together.
    if (was) return !only(was, now, ['state', 'closed']) || was.state !== 'issued' || now.state === 'issued' || !now.closed || (bill && bill.state !== now.state) ? 'fixed' : now.closed.by !== me.id ? 'name' : now.state === 'void' && !now.closed.why?.trim() ? 'unpicked' : true
    if (now.by !== me.id) return 'name'
    if (!here.one('row', now.client)) return 'gone'
    if (Math.abs(now.at - Date.now()) > OFF) return 'recount'
    if (overlaps(invoicesIn(here), now)) return 'agreed'
    if (!bill || bill.way !== 'in' || bill.state !== 'sent' || bill.currency !== now.currency || bill.row !== now.client || bill.lines.length !== 1 || bill.lines[0]!.count !== 1 || bill.lines[0]!.price !== now.share) return 'recount'
    return asked(() => (same(made(here.all('sharesale'), ratesFor(here.all('fxrate'), ratesOf(here), here.one('house', 'house')!.currency, now.currency, now.at), now), now) ? true : 'recount'))
  },
}

export const forget: ForgetFor<typeof revshare> = {
  sharesale: { via: ['row:client'], fields: ['words'] },
  fxrate: 'open',
  shareinvoice: { via: ['row:client'], fields: ['lines.words', 'closed.why'] },
}
