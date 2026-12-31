// origin: siso build. Walk-test fixture for Outreach: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { reach } from './kinds.ts'

export const walk: WalkFor<typeof reach> = {
  chase: ({ base }) => [{ ...base, id: 'ch', name: 'Follow-up', channel: 'email', dailyCap: 10, steps: [{ id: 's1', waitDays: 0, channel: 'email', label: 'Hi', body: 'Hello there' }] }],
  reach: ({ base, ann, mark }) => [{ ...base, id: 'hid', state: 'open', source: mark('reach.source'), log: [{ id: 'l1', at: 1, by: ann, channel: 'email', opener: mark('reach.opener'), words: mark('reach.words'), status: 'sent' }] }],
  optout: ({ base, mark }) => [{ ...base, id: 'oo', keys: ['row:hid'], row: 'hid', name: mark('optout.name'), channel: 'any', reason: mark('optout.reason') }],
}
