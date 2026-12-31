// origin: siso build. Server-only sight, write and erase rules for Marketing. Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { validNames } from './adverts/names.ts'
import { mayImport, mayReview } from './adverts/access.ts'
import type { marketing } from './kinds.ts'

export const sees: SeesFor<typeof marketing> = {
  adNames: (me, _, { here }) => mayReview(here, me),
  adBatch: (me, _, { here }) => mayImport(here, me),
  stint: (me, _one, { inside }) => inside(me),
}

export { requests, otherSees } from './requests.ts'

export const writes: WritesFor<typeof marketing> = {
  adNames: ({ me, here, now }) => !mayImport(here, me) ? 'role' : !now || (now.id === 'adverts' && now.by === me.id && validNames(now)) || 'unfit',
  adBatch: () => 'server',
  stint: ({ me, was, now, isOwner }) =>
    (was ? (!now && (was.by === me.id || isOwner(me))) || 'theirs' : now!.by === me.id || 'name'),
}

export const forget: ForgetFor<typeof marketing> = {
  adNames: 'open',
  adBatch: 'open',
  stint: 'open',
}
