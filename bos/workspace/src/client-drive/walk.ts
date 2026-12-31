// origin: siso build. Walk-test fixtures for Client drive: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { clientDrive } from './kinds.ts'

export const walk: WalkFor<typeof clientDrive> = {
  driveitem: ({ base, mark }) => [{ ...base, id: 'di', client: 'hid', path: mark('driveitem.path'), type: 'image/png', size: 10, sha: 'a'.repeat(64), state: 'new', changed: 1, seen: [] }],
  drivemark: ({ ann }) => [{ id: `hid~${ann}`, client: 'hid', who: ann, upTo: 1, at: 1 }],
}
