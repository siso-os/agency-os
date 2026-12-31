// origin: siso build. Walk-test fixture for Sale claims: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { claims } from './kinds.ts'

export const walk: WalkFor<typeof claims> = {
  saleclaim: ({ base, mark }) => [{ ...base, id: 'sc', channel: mark('saleclaim.channel'), ref: mark('saleclaim.ref'), soldAt: 1, amount: 100, currency: 'GBP', words: mark('saleclaim.words'), proofs: [], state: 'submitted', changed: 1 }],
}
