// origin: siso build. Walk-test fixtures for Repeating bills (`repeat`).
import type { WalkFor } from '../base/server-kind.ts'
import type { repeats } from './kinds.ts'

export const walk: WalkFor<typeof repeats> = {
  repeat: ({ base, ann }) => [
    { ...base, id: 'rp', who: 'Marigold', lines: [{ id: 'l1', words: 'Care plan', count: 1, price: 45_000 }], tax: '0', currency: 'USD', every: 'month', from: '2026-01-01', next: '2027-01-01', due: 14, send: true, state: 'on', steps: [{ to: 'on', by: ann, at: 1, month: 45_000 }] },
  ],
}
