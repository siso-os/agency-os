// origin: siso build. Walk-test fixture for agreed work by the month: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { retainer } from './kinds.ts'

export const walk: WalkFor<typeof retainer> = {
  deal: ({ base, ann, COST, KEY, mark }) => [{
    ...base, id: 'dl', who: mark('deal.who'), whose: ann,
    terms: [{ id: 't', from: '2026-01-01', unit: 'hours', many: 600, word: mark('deal.word'), cents: Number(COST), rest: 'gone', notice: 30, by: ann, at: 1 }],
    aside: [{ id: 'x', item: 'shift/s', why: mark('deal.aside'), by: ann, at: 1 }],
    months: [],
    asks: [{ id: 'k', words: mark('deal.ask'), many: 60, by: '', at: 1 }],
    ends: { day: '2027-01-01', why: mark('deal.ends'), by: ann, at: 1 },
    key: KEY.replace(/^../, 'dl'),
  }],
}
