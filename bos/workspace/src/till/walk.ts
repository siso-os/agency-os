// origin: siso build. Walk-test fixture for Till (`drawer`, `tradeIn`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { till } from './kinds.ts'

export const walk: WalkFor<typeof till> = {
  drawer: ({ base, ann, COST, mark }) => [{ ...base, id: 'dr', till: mark('drawer'), currency: 'GBP', float: 1, moves: [{ id: 'mv', dir: 'out', amount: 1, why: mark('drawer.why'), by: ann, at: 1 }], closed: { by: ann, at: 2, count: COST, expected: 0 } }],
  tradeIn: ({ base, COST, mark }) => [{ ...base, id: 'ti', order: 'o', row: 'hid', who: mark('tradeIn.who'), kindName: 'Old unit', description: mark('tradeIn.desc'), cents: COST, currency: 'GBP', state: 'waiting' }],
}
