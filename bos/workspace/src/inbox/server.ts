// origin: siso build. Server-only sight, write and erase rules for Inbox. Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { breaksIn } from '../cover/never.ts'
import { opensUp } from '../hands/may.ts'
import { KEY } from '../doors/keys.ts'
import { isStoppedTurn } from '../reach/check.ts'
import type { inbox } from './kinds.ts'


export const sees: SeesFor<typeof inbox> = {
  // Customers are for everybody who works here, and for an agent that may at least ask to write to them.
  thread: (me, one, { customers, tills }) => customers(me) && (!one.giftQuote || (!me.agent && tills(me))),
  turn: (me, one, { customers, here, tills }) => customers(me) && (!here.one('thread', one.thread)?.giftQuote || (!me.agent && tills(me))),
  saying: (me, one, { inside }) => inside(me) && (one.scope !== 'mine' || one.by === me.id),
}

export const writes: WritesFor<typeof inbox> = {
  // Who they are and when they wrote is what came over the wire, and only the server hears that. On the drawn phone anybody is the customer.
  thread: ({ me, was, now, isOwner, same, only, ownKey }) => {
    if (!now) return isOwner(me) || 'owner'
    if (!same(was?.giftQuote, now.giftQuote) || (was?.giftQuote && now.page?.on)) return 'server'
    if (!ownKey(me, was?.read, now.read) || !ownKey(me, was?.typing, now.typing)) return 'name'
    if (now.putAsideBy && now.putAsideBy !== was?.putAsideBy && (now.putAsideBy !== me.id || now.state !== 'later')) return 'name'
    if (me.agent && !same(was?.unwanted, now.unwanted)) return 'open'
    if (now.unwanted && !same(was?.unwanted, now.unwanted) && (now.unwanted.by !== me.id || now.state !== 'done' || now.row)) return 'name'
    if (!was) return now.wire === 'pretend' || (now.wire === 'whatsapp' && !!now.who.phone && !now.heard && !now.since && !now.stop && !now.came && !now.line) || 'server'
    if (was.wire !== now.wire || was.made !== now.made || was.line !== now.line) return 'fixed'
    if (was.wire !== 'pretend' && !same(was.came, now.came)) return 'server'
    // What a customer agreed to before papers were letters stays as it was, and no more of them are made. Opening their page to them is a person's yes.
    if (Object.entries(was.papers ?? {}).some(([id, one]) => one.yes && !same(now.papers?.[id], one)) || Object.entries(now.papers ?? {}).some(([id, one]) => one.yes && !was.papers?.[id]?.yes)) return 'server'
    if (Object.keys(now.papers ?? {}).some((id) => !was.papers?.[id])) return 'fixed'
    if (now.page?.on && !same(was.page, now.page) && (now.page.by !== me.id || !KEY.test(now.page.key))) return me.agent ? 'open' : 'fixed'
    if (me.agent && opensUp({ of: 'thread', was, now })) return 'open'
    if (!same(was.asked, now.asked)) {
      if (me.agent) return 'open'
      if (!now.asked) return 'fixed'
      if (!was.asked) {
        if (now.asked.by !== me.id) return 'name'
        if (!KEY.test(now.asked.key) || now.asked.got !== undefined || now.asked.score !== undefined || now.asked.words || now.asked.wrote || now.stop) return 'fixed'
      } else {
        if (was.asked.got) return 'fixed'
        if (now.asked.wrote !== me.id) return 'name'
        if (was.asked.key !== now.asked.key || was.asked.at !== now.asked.at || was.asked.by !== now.asked.by || !now.asked.got || !Number.isInteger(now.asked.score) || now.asked.score! < 1 || now.asked.score! > 5 || now.whose === me.id) return 'fixed'
      }
    }
    if (now.knock !== was.knock) return 'server'
    return was.wire === 'pretend' || (was.heard === now.heard && (!was.stop || was.stop === now.stop) && (!now.since || now.since === was.since) && only(was.who, now.who, ['name', 'photo'])) || 'server'
  },
  turn: ({ me, was, now, here, isOwner, only }) => {
    const play = here.one('thread', (now ?? was)!.thread)?.wire === 'pretend'
    if (!now) return isOwner(me) || (was!.way === 'note' && was!.by === me.id) || 'theirs'
    // An account has words it never says, whoever answers for it.
    if (!was && now.way === 'out' && breaksIn(here, here.one('thread', now.thread)?.desk, now.words)) return 'never'
    if (!was && now.way === 'out' && isStoppedTurn(here, now)) return 'stopped'
    if (!was && now.leftBy !== undefined) return 'server'
    if (!was) return now.way === 'in' ? (play && !now.by) || 'server' : now.by !== me.id ? 'name' : now.via || now.from || now.error || now.tries || (now.way === 'note' ? now.state : now.state !== 'sending') ? 'server' : true
    if (was.thread !== now.thread || was.way !== now.way || was.by !== now.by) return 'fixed'
    if (was.way === 'note') return was.by !== me.id ? 'theirs' : only(was, now, ['words']) || 'fixed'
    if (now.leftBy !== was.leftBy) {
      const thread = here.one('thread', was.thread)
      return (was.way === 'out' && was.state === 'failed' && !was.leftBy && now.leftBy === me.id &&
        (was.by === me.id || thread?.whose === me.id || isOwner(me)) && only(was, now, ['leftBy'])) || 'server'
    }
    // Retrying keeps the exact content of the failed attempt.
    return (play && only(was, now, ['state', 'error', 'tries', 'mark', 'at', 'from'])) || (!was.leftBy && was.state === 'failed' && now.state === 'sending' && !now.error && now.tries === (was.tries ?? 0) + 1 && only(was, now, ['state', 'error', 'tries', 'at'])) || 'server'
  },
  // Whether WhatsApp takes a ready message, WhatsApp says.
  saying: ({ me, was, now, here, same }) =>
    ((was?.scope === 'mine' && was.by !== me.id) || (now?.scope === 'mine' && now.by !== me.id)
      ? 'theirs'
      : now && breaksIn(here, now.desk, now.words)
        ? 'never'
        : !same(was?.ready, now ? now.ready : was?.ready)
          ? 'server'
          : !!was || now!.by === me.id || 'name'),
}

export const forget: ForgetFor<typeof inbox> = {
  thread: { via: ['row'], fields: '*' },
  turn: { via: ['thread'], fields: '*' },
  saying: 'open',
}
