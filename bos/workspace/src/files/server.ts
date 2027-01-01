// origin: siso build. Server-only sight, write and erase rules for Files (including restricted consent release files & C-need publish guard). Never imported by pages.
import type { ForgetFor, SeesFor, SignedFor, WritesFor } from '../base/server-kind.ts'
import { allowed as pinAllowed } from '../kitchen/api.ts'
import { isAbove, isOwner, mayAnswerFor } from '../base/line.ts'
import { pennedBy } from '../base/seen.ts'
import { heldFile } from '../hatch/hatch.ts'
import { looksAfter } from '../quests/quests.ts'
import { stays } from '../roles/hides.ts'
import { canPublishItem, mayManageConsent } from './consent.ts'
import { validateShelfPlacement } from './shelves.ts'
import type { files } from './kinds.ts'

// The parent determines who can read the file. Some parents are saved in the same batch, after their files.
const parents = ['bill', 'payment', 'buy', 'practice', 'questdone', 'leave', 'hopeful', 'thread', 'row', 'order', 'case', 'clip', 'saleclaim', 'fleetCost', 'doc'] as const
function parent(value: unknown) {
  if (typeof value !== 'string') return
  const [kind, id, extra] = value.split('/'), of = parents.find(one => one === kind)
  return of && id && extra === undefined ? { of, id } : undefined
}

export { requests } from '../buying-papers/door.ts'

export const sees: SeesFor<typeof files> = {
  kitchenpin: (me, _one, { inside }) => inside(me) && !me.agent,
  // A receipt is for whoever sees the money it belongs to, and is not in the files of the house.
  // C-file: restricted consent files (`of: 'consent/<id>'`) are visible ONLY to Owner/Marketing, never normal staff, guests or agents.
  file: (me, one, { here, inside, sees: canSee }) => {
    if (one.of?.startsWith('consent/')) return !me.agent && inside(me) && mayManageConsent(here, me)
    const link = parent(one.of)
    // Files attached to a knowledge page always follow the page's exact privacy, even for the uploader.
    if (link?.of === 'doc') {
      const on = here.one('doc', link.id)
      return !!on && canSee(here, me.id, 'doc', on)
    }
    if (one.by === me.id) return true
    if (one.of === undefined) {
      // A claim's photo kept before it named its claim is still that claim's, not the house's.
      const claim = here.all('saleclaim').find(each => each.proofs.some(proof => proof.file === one.id))
      return claim ? canSee(here, me.id, 'saleclaim', claim) : inside(me)
    }
    if (!link) return false
    const { of, id } = link
    if (of === 'leave') {
      const leave = here.one('leave', id)
      return !!leave && !me.agent && (leave.who === me.id || isOwner(me) || isAbove(here, me.id, leave.who) || mayAnswerFor(here, me.id, leave.who, 'off'))
    }
    if (of === 'questdone') {
      const done = here.one(of, id)
      return !!done && !me.agent && looksAfter(here, me.id, done.who)
    }
    const on = here.one(of, id)
    return !!on && canSee(here, me.id, of, on)
  },
  folder: (me, _one, { inside }) => inside(me),
  consent: (me, _one, { here, inside }) => !me.agent && inside(me) && mayManageConsent(here, me),
}

export const writes: WritesFor<typeof files> = {
  kitchenpin: ({me,was,now,only}) => {
    if (me.agent || me.access==='guest') return 'role'
    if (was && now && !only(was,now,['x','y','pushed'])) return 'fixed'
    return pinAllowed(was,now,me.id,isOwner(me),Date.now()) || 'theirs'
  },
  // What came in from outside is nobody's file before it is let in.
  // C-need: customer_feedback files cannot sit on final_posts without live consent; restricted consent files only by consent managers.
  file: ({ me, was, now, here }) => {
    // The receipt of a vehicle's cost stays as long as the cost does: an owner says yes to what it shows.
    if (!now) { const link = parent(was?.of); return link?.of !== 'fleetCost' || !here.one('fleetCost', link.id)?.papers?.some((one) => one.id === was?.id) || 'fixed' }
    if (now.of?.startsWith('consent/') && !mayManageConsent(here, me)) return 'role'
    if (validateShelfPlacement(now)) return 'fixed'
    if (now.scope === 'customer_feedback' && now.shelf === 'final_posts') {
      if (!canPublishItem(here, `file:${now.id}`, 'social').ok) return 'unready'
    }
    if (was) return (was.by === now.by && was.of === now.of) || 'fixed'
    if (now.of?.startsWith('doc/')) {
      const link = parent(now.of), on = link && here.one('doc', link.id)
      if (!link || (on && !pennedBy((of, id) => here.one(of, id), me, on))) return 'pen'
    }
    if (heldFile(here, now.id) || (now.of !== undefined && !now.of.startsWith('consent/') && !parent(now.of))) return 'fixed'
    return now.by === me.id || 'name'
  },
  folder: () => true,
  // Consent records are kept for audit (never deleted), managed only by Owner/Marketing (never agents), and withdrawals record the actor.
  consent: ({ me, was, now, here, same }) => {
    if (me.agent) return 'agent'
    if (!mayManageConsent(here, me)) return 'role'
    if (!now) return 'fixed'
    if (!was) return now.by === me.id || 'name'
    if (now.withdrawn && !same(was.withdrawn, now.withdrawn) && now.withdrawn.by !== me.id) return 'name'
    return true
  },
}

export const signed: SignedFor<typeof files> = {
  file: (_who, was, now) => (was && now ? stays(was, now, 'cell') : now),
}

export const forget: ForgetFor<typeof files> = {
  file: { via: ['of'], fields: '*' },
  kitchenpin: 'open',
  folder: 'open',
  consent: 'open',
}
