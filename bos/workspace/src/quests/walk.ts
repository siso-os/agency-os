// origin: siso build. Walk-test fixture for Quests: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { quests } from './kinds.ts'

export const walk: WalkFor<typeof quests> = {
  quest: ({ base, ann, mark }) => [{ ...base, id: 'qu', name: mark('quest'), for: { who: [ann] }, per: 'day', need: 1, counts: { by: 'eye' }, minutes: 15, from: '2026-01-01' }],
  questdone: ({ ann, mark }) => [{ id: 'qd', quest: 'qu', name: mark('quest.done'), who: ann, round: '2026-01-05', on: '2026-01-05', at: 1, points: 5, parts: [], state: 'shown', proof: [{ id: 'p', words: mark('quest.proof') }] }],
  questswap: ({ ann, mark }) => [{ id: `2026-01-05 ${ann}`, who: ann, day: '2026-01-05', out: mark('quest.swap'), in: 'qu', at: 1 }],
  treat: ({ ann, mark }) => [{ id: 'tr', who: ann, of: 'x', name: mark('treat'), points: 5, at: 1 }],
}
