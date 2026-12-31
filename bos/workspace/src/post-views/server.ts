// origin: siso build. Server-only rules for Post views: whoever may see the client sees its accounts and readings, and a reading goes only on an account of that same client.
// Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { heldAccount, takenIn, WHY } from './kept.ts'
import type { postViews } from './kinds.ts'
import { PostViewsError } from './model.ts'

const AHEAD = 5 * 60_000
const asked = (run: () => true | 'fixed') => { try { return run() } catch (error) { if (error instanceof PostViewsError) return WHY[error.code]; throw error } }

export const sees: SeesFor<typeof postViews> = {
  viewaccount: (me, one, { here, customers, ofRow }) => customers(me) && ofRow(here, me, one.client),
  viewsnap: (me, one, { here, customers, ofRow }) => customers(me) && ofRow(here, me, one.client),
}

export const writes: WritesFor<typeof postViews> = {
  viewaccount: ({ me, was, now, here, same }) => {
    if (me.agent) return 'agent'
    if (!now) return 'fixed'
    if (!was && now.by !== me.id) return 'name'
    if (!was && !here.one('row', now.client)) return 'gone'
    if (now.changed > Date.now() + AHEAD) return 'early'
    // The same account twice, for this client or another, would count its posts twice.
    if (!was && here.all('viewaccount').some((one) => one.platform === now.platform && one.handle.toLowerCase() === now.handle.toLowerCase() && one.status !== 'disconnected')) return 'said'
    return asked(() => same(heldAccount(here.all('viewaccount'), was, now), now) || 'fixed')
  },
  viewsnap: ({ me, was, now, here, isOwner, same }) => {
    if (!now) return isOwner(me) || 'owner'
    if (was) return 'fixed'
    if (now.by !== me.id) return 'name'
    if (now.fixes && !isOwner(me)) return 'owner'
    if (now.at > Date.now() + AHEAD) return 'early'
    return asked(() => same(takenIn(here.all('viewaccount'), here.all('viewsnap'), now), now) || 'fixed')
  },
}

export const forget: ForgetFor<typeof postViews> = {
  viewaccount: { via: ['row:client'], fields: ['handle'] },
  viewsnap: { via: ['row:client'], fields: ['link', 'post'] },
}
