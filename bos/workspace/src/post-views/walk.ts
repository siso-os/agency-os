// origin: siso build. Walk-test fixtures for Post views: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { postViews } from './kinds.ts'

export const walk: WalkFor<typeof postViews> = {
  viewaccount: ({ base, mark }) => [{ ...base, id: 'va', client: 'hid', platform: 'instagram', handle: mark('viewaccount.handle'), status: 'connected', since: 1, changed: 1 }],
  viewsnap: ({ base, mark }) => [{ ...base, id: 'vs', client: 'hid', account: 'va', post: mark('viewsnap.post'), link: mark('viewsnap.link'), taken: 1, views: 10, likes: 1, comments: 0, shares: 0 }],
}
