// origin: siso build. Server-only sight, write and erasure rules for Outside. Never imported by the browser.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { stockReviewed } from '../shop/goods.ts'
import { isOwner } from '../base/line.ts'
import { opensUp } from '../hands/may.ts'
import { KEY } from '../doors/keys.ts'
import type { outside } from './kinds.ts'


export const sees: SeesFor<typeof outside> = {
  site: (me, _one, { inside }) => inside(me),
  offer: (me, _one, { inside }) => inside(me),
  visit: (me, _one, { customers }) => customers(me),
}

export const writes: WritesFor<typeof outside> = {
  // What is open to the world was opened by a person. The rest of it an agent may write, as far as it may set things up.
  site: ({ me, was, now, same, here }) =>
    !same(was?.shop?.availability, now?.shop?.availability) && !isOwner(me) ? 'owner' :
    now?.shop?.availability && !same(was?.shop?.availability, now.shop.availability) &&
      !stockReviewed(here, now.shop.availability, now.shop.only, me.id, was?.shop?.availability) ? 'fixed' :
    !same(was?.shop?.redirects, now?.shop?.redirects) && !isOwner(me) ? 'owner' :
    was?.shop?.giftQuotes !== now?.shop?.giftQuotes && !isOwner(me) ? 'owner' :
    !same(was?.shop?.searchWords, now?.shop?.searchWords) && !isOwner(me) ? 'owner' :
    (!same(was?.manage, now?.manage) || !same(was?.returnDays, now?.returnDays)) && !isOwner(me) ? 'owner' :
    now?.returnDays !== undefined && (!Number.isInteger(now.returnDays) || now.returnDays < 0 || now.returnDays > 365) ? 'unfilled' :
    (now && !KEY.test(now.key) ? 'fixed' : !same(was?.came, now ? now.came : was?.came) ? 'server' : me.agent && opensUp({ of: 'site', was, now }) ? 'open' : !now || now.by === me.id || now.by === was?.by || 'name'),
  offer: ({ me, was, now }) =>
    (me.agent && opensUp({ of: 'offer', was, now }) ? 'open' : !now || now.by === me.id || now.by === was?.by || 'name'),
  visit: ({ was, now, only }) =>
    (!was || !now ? 'server' : only(was, now, ['state', 'gone', 'who', 'note', 'late', 'told']) || 'fixed'),
}

export const forget: ForgetFor<typeof outside> = {
  site: 'open',
  offer: 'open',
  visit: { via: ['thread'], fields: '*' },
}
