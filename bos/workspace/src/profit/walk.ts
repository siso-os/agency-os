// origin: siso build. Walk-test fixture data for Profit. Never imported by the browser or shipped server.
import type { WalkFor } from '../base/server-kind.ts'
import type { profit } from './kinds.ts'

export const walk: WalkFor<typeof profit> = {
  cost: ({ base, mark }) => [{ ...base, id: 'co', name: mark('cost'), steps: [{ from: '2026-01-01', under: 'place' }] }],
  budget: ({ base, COST, mark }) => [{ ...base, id: '2026-01 rent', month: '2026-01', cost: 'rent', cents: COST, steps: [{ cents: COST, by: 'ann', at: 1, no: { by: 'ann', at: 1, why: mark('budget') } }] }],
  journal: ({ base, COST, mark }) => [{ ...base, id: '1', upto: '2026-01-03', entries: [{ paper: 'bill/x', day: '2026-01-02', lines: [['bank', -COST], [mark('journal'), COST]] }] }],
  asset: ({ base, COST, mark }) => [{ ...base, id: 'as', name: mark('asset'), day: '2026-01-02', cents: COST, months: 12 }],
  handed: ({ base, mark }) => [{ ...base, id: 'hd', as: 'csv', name: mark('handed'), from: '2026-01-01', until: '2026-01-31', many: 1, size: 1, print: 'x', sum: 'x', packed: '' }],
  plan: ({ base, COST, mark }) => [{ ...base, id: '2026-01 ', month: '2026-01', cents: COST, why: mark('plan') }],
  closing: ({ base, COST, mark }) => [{ ...base, id: '2026-01', state: 'open', print: 'x', sums: { profit: COST }, steps: [{ to: 'open', by: 'ann', at: 1, why: mark('closing'), print: 'x' }] }],
  transfer: ({ base, COST, mark }) => [{ ...base, id: 'mo', day: '2026-01-02', from: 'cash', to: 'acc', cents: COST, currency: 'GBP', why: mark('transfer') }],
  saleCheck: ({ base, mark }) => [{ ...base, id: 'order/o1', of: 'order', sale: 'o1', events: [{ id: 'e1', step: 'accountant', action: 'tick', fingerprint: '0'.repeat(64), reason: mark('saleCheck'), by: 'ann', at: 1 }] }],
  prepaid: ({ base, COST, mark }) => [{ ...base, id: 'pp', name: mark('prepaid'), day: '2026-01-01', cents: COST, months: 12, cost: 'insurance' }],
}
