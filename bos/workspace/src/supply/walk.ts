// origin: siso build. Walk-test fixtures for Supplier stock (`supply`, `pair`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { supply } from './kinds.ts'

export const walk: WalkFor<typeof supply> = {
  supply: ({ base, COST }) => [{ ...base, id: 'su', name: 'Mill list', seller: 'tea', way: 'link', url: 'https://mill.example/list.csv', currency: 'GBP', lines: [{ code: 'M1', name: 'Tea', left: 4, price: COST, sell: COST }], reads: [], changes: [{ id: 'c', at: 1, code: 'M1', name: 'Tea', what: 'price', was: COST, now: COST }] }],
  pair: ({ base, ann }) => [{ ...base, id: 'pa', seller: 'tea', code: 'M1', steps: [{ id: 's', to: 'held', row: 'tea', by: ann, at: 1 }] }],
  sellAsk: ({ base, ann }) => [{ ...base, id: 'xin:tea/M2', seller: 'tea', code: 'M2', name: 'Tea bag', state: 'open', by: ann, at: 1 }],
  night: ({ base }) => [{ ...base, id: 'night tea', seller: 'tea', by: 'server', items: [{ code: 'M2', what: 'new', at: 1 }] }],
}
