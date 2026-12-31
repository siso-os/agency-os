// origin: siso build. Walk test fixtures for Stock. Test-only: never ships with the server.
import type { WalkFor } from '../base/server-kind.ts'
import type { stock } from './kinds.ts'

export const walk: WalkFor<typeof stock> = {
  shelfBin: ({ base }) => [{ ...base, id: 'bin1', store: '', code: 'A-01-B1', zone: 'A', aisle: '01', slot: 'B1', name: 'Top shelf' }],
  batch: ({ base, COST }) => [{ ...base, id: 'lot', row: 'tea', code: 'K1', came: '2026-01-01', cents: COST }],
  piece: ({ base }) => [{ ...base, id: 'one', row: 'tea', batch: 'lot', code: 'S1' }],
  trip: ({ base, COST, mark }) => [
    { ...base, id: 'dearer', row: 'tea', batch: 'lot', do: 'cost', n: 0, cents: COST, on: '2026-01-02' },
    { ...base, id: 'went', row: 'tea', batch: 'lot', do: 'out', n: -1, on: '2026-01-02', order: 'o', who: mark('trip.who') },
  ],
  slip: ({ base, ann, mark }) => [{ ...base, id: 'sl', number: 'OUT000001', do: 'out', state: 'done', why: 'waste', store: '', note: mark('slip.hidden'), lines: [{ row: 'hid', words: 'Hidden', n: 1 }], steps: [{ to: 'done', by: ann, at: 1 }] }],
}
