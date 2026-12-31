// origin: siso build. Walk-test fixture for Safety: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { care } from './kinds.ts'

export const walk: WalkFor<typeof care> = {
  guard: ({ base, mark }) => [{ ...base, id: 'bo', things: [{ id: 'g', sort: 'street', text: mark('guard'), by: 'bo', at: 1 }] }],
  incident: ({ base, mark }) => [{ ...base, id: 'in', how: 'person', who: 'bo', called: [], steps: [{ id: 's', at: 1, by: 'bo', did: 'wrote', words: mark('incident') }] }],
}
