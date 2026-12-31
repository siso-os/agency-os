// origin: siso build. Walk-test fixtures for Who owes (`transit`, `odd`, `opening`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { debts } from './kinds.ts'

export const walk: WalkFor<typeof debts> = {
  transit: ({ base, COST, mark }) => [{ ...base, id: 'tr', how: 'carrier', cents: COST, currency: 'GBP', order: 'o', holder: mark('transit'), on: '2026-01-01' }],
  odd: ({ base, COST, mark }) => [{ ...base, id: 'od', on: { of: 'order', id: 'o' }, why: mark('odd'), cents: COST, currency: 'GBP', day: '2026-01-01' }],
  openingDebt: ({ base, COST, mark }) => [{ ...base, id: 'ob', number: 'OB-0001', who: mark('openingDebt'), cents: COST, currency: 'GBP', on: '2026-01-01', due: '2026-01-15', words: mark('openingDebt') }],
}
