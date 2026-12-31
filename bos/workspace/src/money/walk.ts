// origin: siso build. Walk test fixtures for Money. Test-only: never ships with the server.
import type { WalkFor } from '../base/server-kind.ts'
import type { money } from './kinds.ts'

export const walk: WalkFor<typeof money> = {
  bill: ({ base, COST, mark }) => [{ ...base, id: 'b', way: 'out', number: mark('bill'), who: 'Mill', lines: [{ id: 'l', words: 'x', count: 1, price: COST }], tax: '0', currency: 'GBP', sent: '2026-01-01', due: '2026-01-02', state: 'sent' }],
  payment: ({ base, COST, mark }) => [{ ...base, id: 'pay', dir: 'in', way: 'cash', for: 'part', amount: COST, currency: 'GBP', order: 'o', why: mark('payment') }],
  payee: ({ base, ann, mark }) => [{ ...base, id: 'tea', of: 'row', accounts: [{ id: 'pt', holder: mark('payee'), number: 'GB00TEST0001', by: ann, at: 1 }] }],
}
