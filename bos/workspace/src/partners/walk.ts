// origin: siso build. Walk-test fixture for Partners: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { partners } from './kinds.ts'

export const walk: WalkFor<typeof partners> = {
  known: ({ base, ann, mark }) => [{ ...base, id: 'kn', partner: 'hid', lead: 'hid', name: mark('known.name'), contact: mark('known.contact'), knows: true, step: 'received', until: 9999999999999, steps: [{ to: 'received', by: ann, at: 1 }] }],
  kit: ({ base, mark }) => [{ ...base, id: 'kt', title: mark('kit.title'), moment: 'before', kind: 'text', body: mark('kit.body') }],
  query: ({ base, mark }) => [{ ...base, id: 'qr', partner: 'hid', order: 'o', why: mark('query.why'), state: 'open', due: '2026-01-06' }],
}
