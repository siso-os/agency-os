// origin: siso build. Server-only rules for Targets: whoever may see the client sees its targets and posts, both only on an account of that same client, and nobody
// says of their own post that it is really out. Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { heldTarget, TargetError, WHY, wrongPost } from './kept.ts'
import type { targets } from './kinds.ts'

const AHEAD = 5 * 60_000
export const sees: SeesFor<typeof targets> = {
  posttarget: (me, one, { here, customers, ofRow }) => customers(me) && ofRow(here, me, one.client),
  clientpost: (me, one, { here, customers, ofRow }) => customers(me) && ofRow(here, me, one.client),
}

export const writes: WritesFor<typeof targets> = {
  posttarget: ({ me, was, now, here, isOwner, same }) => {
    if (me.agent) return 'agent'
    if (was && was.by !== me.id && !isOwner(me)) return 'theirs'
    if (!now) return true
    if (!was && now.by !== me.id) return 'name'
    if (now.changed > Date.now() + AHEAD) return 'early'
    if (here.one('viewaccount', now.account)?.client !== now.client) return 'gone'
    try { return same(heldTarget(here.all('posttarget'), was, now, me.id), now) || 'fixed' } catch (error) { if (error instanceof TargetError) return WHY[error.code]; throw error }
  },
  clientpost: ({ me, was, now, here, isOwner, only, same }) => {
    if (!now) return was!.by === me.id || isOwner(me) || 'theirs'
    if (!was && now.by !== me.id) return 'name'
    if (was && !only(was, now, ['form', 'words', 'state', 'post', 'link', 'on', 'checked'])) return 'fixed'
    const account = here.one('viewaccount', now.account)
    if (!account || account.client !== now.client) return 'gone'
    if (!now.words.trim()) return 'unfilled'
    if (now.checked && !same(was?.checked, now.checked)) {
      if (me.agent) return 'agent'
      if (now.checked.by !== me.id) return 'name'
      if (now.by === me.id) return 'own'
    }
    if (now.checked && now.state !== 'published' && now.state !== 'retracted') return 'unfilled'
    // What somebody looked at stays as it was when they did, until they look again.
    if (was?.checked && same(was.checked, now.checked) && !only(was, now, ['words', 'state'])) return 'fixed'
    const wrong = wrongPost(now, account, Date.now() + AHEAD)
    if (wrong) return wrong === 'FUTURE_PUBLISHED_AT' ? 'early' : 'unfilled'
    // The same post twice would count twice.
    return !now.post || now.state === 'retracted' || !here.all('clientpost').some((one) => one.id !== now.id && one.account === now.account && one.post === now.post && one.state !== 'retracted') || 'said'
  },
}

export const forget: ForgetFor<typeof targets> = {
  posttarget: { via: ['row:client'], fields: ['words'] },
  clientpost: { via: ['row:client'], fields: ['words', 'link', 'post'] },
}
