// origin: siso build. Walk-test fixtures for Making (`make`), with COST markers to verify cost hiding across roles.
import type { WalkFor } from '../base/server-kind.ts'
import type { making } from './kinds.ts'

export const walk: WalkFor<typeof making> = {
  make: ({ base, ann, COST }) => [
    {
      ...base,
      id: 'mk',
      number: 'M000001',
      row: 'tea',
      n: 5,
      done: 5,
      state: 'done',
      parts: [{ row: 'tea', n: 5, used: 5, cents: COST }],
      minutes: 30,
      labour: COST,
      cost: COST,
      steps: [{ to: 'done', by: ann, at: 1 }],
    },
  ],
}
