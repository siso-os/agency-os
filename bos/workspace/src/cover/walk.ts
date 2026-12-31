// origin: siso build. Walk-test fixture for Shift desk: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { cover } from './kinds.ts'

export const walk: WalkFor<typeof cover> = {
  desk: ({ base, ann }) => [{ ...base, id: 'dk', name: 'Quay', channels: ['web'], voice: 'Short.', never: [], lead: ann, hours: { days: [1], from: '09:00', until: '18:00', soon: 5 }, knows: [] }],
  cover: ({ base, ann, iso }) => [{ ...base, id: `${iso}.day.dk`, day: iso, shift: 'day', desk: 'dk', who: ann }],
  handover: ({ base, ann, iso, mark }) => [{ ...base, id: 'ho', day: iso, shift: 'day', from: ann, to: [], accounts: ['dk'], open: [{ id: 't', thread: 't', said: mark('handover.draft') }], note: mark('handover.draft') }],
}
