// origin: siso build. Server-only sight, write, redaction and erasure rules for Pay. Never imported by the browser.
import type { ForgetFor, PlainlyFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { seesCosts } from '../profit/earned.ts'
import { privateParts, validRule } from './commission.ts'
import type { pay, PayRun, Share, Terms } from './kinds.ts'
import { openFrom, ownLine, wrongRun } from './run.ts'

const between = (n: number, low: number, high: number) => Number.isInteger(n) && n >= low && n <= high
/** Terms that can be counted: whole cents, a week of hours, a share of the rate that is a rate, a break shorter than the shift it is taken from. */
const soundTerms = ({ cents, over: past, pause, in: money }: Terms) =>
  between(cents, 0, Number.MAX_SAFE_INTEGER)
  && (!past || (between(past.after * 60, 0, 168 * 60) && between(past.bps, 10_000, 50_000)))
  && (!pause || (between(pause.over, 0, 1440) && between(pause.takes, 1, 600) && pause.takes <= pause.over))
  && (money === undefined || /^[A-Z]{3}$/.test(money))

export const sees: SeesFor<typeof pay> = {
  // What somebody costs: whoever is above them, and no agent.
  wage: (me, one, { here, isOwner, isAbove }) => isOwner(me) || (!me.agent && one.id !== me.id && isAbove(here, me.id, one.id)),
  // What somebody is paid: themselves, those above them, and whoever pays. A month's pay is for whoever pays; agreed, everybody finds their own line in it (`plainly`).
  terms: (me, one, { here, over }) => !me.agent && over(here, me, one.who),
  share: (me, one, { here, inside, over }) => inside(me) && !me.agent && (!one.who || over(here, me, one.who)),
  payrun: (me, one, { isOwner }) => isOwner(me) || (!me.agent && !!ownLine(one, me.id)),
}

export const writes: WritesFor<typeof pay> = {
  wage: ({ me, was, now, isOwner }) => ((now ?? was)!.id === 'week' && !isOwner(me) ? 'owner' : me.agent ? 'agent' : !now || now.by === me.id || 'name'),
  terms: ({ me, was, now, here, isOwner, paysFor }) =>
    (me.agent ? 'agent' : !paysFor(here, me) ? 'role' : (now ?? was)!.who === me.id && !isOwner(me) ? 'own' : !now ? was!.from >= openFrom(here) || 'agreed' : was ? 'fixed' : now.by !== me.id ? 'name' : soundTerms(now) || 'fixed'),
  share: ({ me, was, now, here, isOwner, paysFor }) => {
    if (me.agent) return 'agent'
    if (!paysFor(here,me)) return 'role'
    const rule = (now ?? was)!
    if (rule.who === me.id && !isOwner(me)) return 'own'
    if (rule.from < openFrom(here)) return 'agreed'
    if (!isOwner(me) && (rule.owners || rule.invoice || rule.trial || rule.earned)) return 'owner'
    if (!now) return true
    if (was || !validRule(here,now)) return 'fixed'
    return now.by === me.id || 'name'
  },
  payrun: ({ me, was, now, here, paysFor }) => {
    if (me.agent) return 'agent'
    if (!paysFor(here, me)) return 'role'
    const wrong = wrongRun(here, was, now, me.id)
    return !wrong || ({ fixed: 'fixed', name: 'name', own: 'own', owner: 'owner', moved: 'recount', same: 'fixed', early: 'fixed', nobody: 'unfilled', why: 'unfilled', state: 'fixed', over: 'fixed', amount: 'fixed', under: 'fixed', role: 'role', raced: 'seen' } as const)[wrong]
  },
}

export const plainly: PlainlyFor<typeof pay> = {
  share: (item, some, { here, who, me, paysFor }) => {
    if (paysFor(here,me) && seesCosts(here,who)) return some
    const { owners: _owners, recipient: _recipient, ...rest } = some as Partial<Share>
    if (!item.earned && !item.owners && (!item.recipient || item.recipient === who)) return rest as typeof some
    const { bps: _rate, steps: _steps, ...safe } = rest
    return safe as typeof some
  },
  payrun: (_item, some, { here, who, me, paysFor }) => {
    const payroll = paysFor(here, me)
    if (payroll && seesCosts(here,who)) return some
    const { lines, once, payments, ...left } = some as Partial<PayRun>
    const own = <X extends { who: string }>(all: X[]) => payroll ? all : all.filter((one) => one.who === who)
    return { ...left, ...(lines ? { lines: own(lines).map(line => ({ ...line,parts:privateParts(here,line.parts) })) } : {}), ...(once ? { once: own(once) } : {}), ...(payments ? { payments: own(payments) } : {}) } as typeof some
  },
}

export const forget: ForgetFor<typeof pay> = { wage: 'open', terms: 'open', share: 'open', payrun: 'open' }
