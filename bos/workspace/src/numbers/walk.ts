// origin: siso build. Walk test fixtures for Numbers. Test-only: never ships with the server.
import type { WalkFor } from '../base/server-kind.ts'
import type { numbers } from './kinds.ts'

export const walk: WalkFor<typeof numbers> = {
  panel: ({ base }) => [{ ...base, id: 'p', name: 'Numbers', order: 1 }],
  card: ({ base, mark }) => [
    { ...base, id: 'c', panel: 'p', order: 1, name: mark('card'), ask: { of: 'table', table: 'goods', figure: 'cost' }, wide: 4 },
    { ...base, id: 'c2', panel: 'p', order: 2, name: mark('card.roll'), ask: { of: 'table', table: 'todo', figure: 'back' }, wide: 4 },
  ],
  goal: ({ base, ann, COST, mark }) => [{ ...base, id: 'g', name: mark('goal'), ask: { of: 'table', table: 'goods', figure: 'twice' }, from: '2026-01-01', until: '2027-01-01', start: COST, to: 1, who: ann }],
  digest: ({ base, ann, mark }) => [{ ...base, id: 'dg', name: mark('digest'), card: 'c', every: 'week', to: [ann], file: 'csv', on: false }],
  alarm: ({ base, ann, COST, mark }) => [{ ...base, id: 'al', name: mark('alarm'), ask: { of: 'table', table: 'goods', figure: 'cost' }, way: 'over', bound: COST, to: [ann], on: false }],
}
