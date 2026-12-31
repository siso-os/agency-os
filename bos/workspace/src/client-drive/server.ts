// origin: siso build. Server-only rules for Client drive: a file is there only for whoever may see its client, and only when the kept file itself hangs on that same client.
// Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { ClientDriveError, markId, moved, movedMark, WHY } from './kept.ts'
import type { clientDrive } from './kinds.ts'

const AHEAD = 5 * 60_000
const asked = (run: () => boolean) => { try { return run() || 'fixed' } catch (error) { if (error instanceof ClientDriveError) return WHY[error.code]; throw error } }

export const sees: SeesFor<typeof clientDrive> = {
  driveitem: (me, one, { here, customers, ofRow }) => customers(me) && ofRow(here, me, one.client),
  drivemark: (me, one) => one.who === me.id,
}

export const writes: WritesFor<typeof clientDrive> = {
  driveitem: ({ me, was, now, here, isOwner, same }) => {
    if (!now) return isOwner(me) || 'owner'
    if (now.changed > Date.now() + AHEAD) return 'early'
    if (!was) {
      if (now.by !== me.id) return 'name'
      if (!here.one('row', now.client)) return 'gone'
      const file = here.one('file', now.id)
      if (!file || file.by !== me.id || file.of !== `row/${now.client}`) return 'gone'
      if (file.size !== now.size || file.type !== now.type) return 'unfilled'
    } else if (was.client !== now.client) return 'gone'
    // An agent sorts nothing away and looks at nothing for a person.
    else if (me.agent) return 'agent'
    return asked(() => same(moved(here.all('driveitem').filter((one) => one.client === now.client || one.id === now.id), was, now, me.id), now))
  },
  drivemark: ({ me, now, here, same }) => {
    if (me.agent) return 'agent'
    if (!now) return 'fixed'
    if (now.who !== me.id || now.id !== markId(now.client, me.id)) return 'name'
    if (now.upTo > Date.now() + AHEAD) return 'early'
    return asked(() => same(movedMark(here.all('drivemark'), now, me.id), now))
  },
}

export const forget: ForgetFor<typeof clientDrive> = {
  // `sha` is the fingerprint of the file itself: with a copy in hand it would still prove whose the erased file was.
  driveitem: { via: ['row:client'], fields: ['path', 'sha', 'seen.note', 'away.why'] },
  drivemark: 'open',
}
