// origin: siso build. Walk-test fixture data for Pay. Never imported by the browser or shipped server.
import type { WalkFor } from '../base/server-kind.ts'
import type { pay } from './kinds.ts'

export const walk: WalkFor<typeof pay> = {
  wage: ({ base, COST }) => [{ ...base, id: 'bob', cents: COST }],
  terms: ({ base, ann, mark }) => [{ ...base, id: 'te', who: ann, from: '2026-01-01', is: 'month', cents: 100, always: [{ id: 'x', words: mark('terms'), cents: 5 }] }],
  share: ({ base, ann }) => [{ ...base, id: 'sh', from: '2026-01-01', bps: 100, who: ann }],
  payrun: ({ base, ann, mark }) => [{ ...base, id: '2026-01.1', month: '2026-01', n: 1, state: 'yes', once: [{ id: 'o', who: ann, words: mark('payrun'), cents: 5 }], lines: [] }],
}
