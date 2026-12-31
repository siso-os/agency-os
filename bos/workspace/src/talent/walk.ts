// origin: siso build. Walk-test fixture for Talent: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { talent } from './kinds.ts'

export const walk: WalkFor<typeof talent> = {
  talent: ({ base, ann, mark }) => [{ ...base, id: 'tal', stage: 'Stage', real: mark('talent.real'), craft: ['Actor'], languages: ['English'], skills: [], zone: 'UTC', papers: [], splits: [{ id: 'sp1', from: '2026-01-01', bps: 7000, by: ann, at: 1 }], state: 'working', notes: [{ id: 'n1', words: mark('talent.note'), by: ann, at: 1 }] }],
  booking: ({ base, COST, mark }) => [{ ...base, id: 'bk', talent: 'tal', client: 'Brand', title: 'Shoot', from: '2026-02-01', until: '2026-02-02', state: 'sure', fee: COST, costs: 0, currency: 'GBP', bps: 7000, note: mark('booking.note') }],
  shortlist: ({ base, KEY, mark }) => [{ ...base, id: 'sl1', title: mark('shortlist.title'), client: 'Brand', talents: ['tal'], until: '2026-12-31', key: KEY }],
  tstatement: ({ base, ann, COST }) => [{ ...base, id: 'tal.2026-02.GBP', talent: 'tal', month: '2026-02', currency: 'GBP', lines: [{ id: 'bk', booking: 'bk', day: '2026-02-01', words: 'Shoot', fee: COST, costs: 0, bps: 7000, owed: Math.round(COST * 0.7), paid: 0 }], steps: [{ to: 'sent', by: ann, at: 2 }] }],
}
