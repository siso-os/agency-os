// origin: siso build. Server-only rules. No session, secret or code in the history of the workspace.
import type { ForgetFor, PlainlyFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { mayUse } from '../logins/logins.ts'
import { seesCosts } from '../profit/earned.ts'
import type { accounts, AccountsRecord } from './kinds.ts'
import { rightPrice } from './price.ts'

export const sees: SeesFor<typeof accounts> = {
  accounts: (me, row, { here, sees }) => {
    const login = here.one('login', row.id)
    return !!login && mayUse(here, login, me) && sees(here, me.id, 'login', login)
  },
}
export const writes: WritesFor<typeof accounts> = {
  accounts: ({ me, here, now, was, isOwner, same }) => {
    if (!isOwner(me) || me.agent || me.left) return 'owner'
    if (!now) return was?.recent || was?.request || was?.seat ? 'server' : true
    if (!here.one('login', now.id)) return 'gone'
    if (!same(was?.recent, now.recent) || !same(was?.request, now.request) || was?.last !== now.last) return 'server'
    if (was ? was.by !== now.by || was.at !== now.at : now.by !== me.id) return 'name'
    if (Object.keys(now).some(key => !['id','client','by','at','request','last','recent','commitment','seat','price'].includes(key))) return 'fixed'
    if (typeof now.client !== 'string' || now.client.length > 150 || !Number.isSafeInteger(now.at)) return 'unfilled'
    if (now.commitment !== undefined && (typeof now.commitment !== 'string' || !/^[\w.:-]{1,140}$/.test(now.commitment))) return 'fixed'
    if (now.commitment && here.all('accounts').some(row => row.id !== now.id && row.commitment === now.commitment)) return 'fixed'
    if (now.price !== undefined && !rightPrice(now.price)) return 'unfilled'
    const seat = now.seat
    if (was?.seat && was.seat.employee !== seat?.employee) return 'fixed'
    if (seat && (here.one('login', now.id)?.who.length || here.one('login', now.id)?.allowReveal || seat.employee !== here.one('login', now.id)?.by || !['money', 'messages'].includes(seat.unit)
      || !Number.isSafeInteger(seat.used) || seat.used < 0 || !Number.isSafeInteger(seat.limit) || seat.limit <= 0
      || !/^\d{4}-(0[1-9]|1[012])$/.test(seat.month))) return 'fixed'
    return true
  },
}
/** Whoever may use an account finds it here. What we pay for it is for whoever may see what things cost. */
export const plainly: PlainlyFor<typeof accounts> = {
  accounts: (_item, some, { here, who }) => {
    if (seesCosts(here, who)) return some
    const { price: _price, ...rest } = some as Partial<AccountsRecord>
    return rest as typeof some
  },
}

export const forget: ForgetFor<typeof accounts> = {
  accounts: 'open',
}
