// origin: siso build. Walk test fixtures for Orders. Test-only: never ships with the server.
import type { WalkFor } from '../base/server-kind.ts'
import type { orders } from './kinds.ts'

export const walk: WalkFor<typeof orders> = {
  order: ({ base, mark }) => [{ ...base, id: 'o', number: mark('order'), who: 'Quay', lines: [], currency: 'GBP', state: 'draft', steps: [] }],
  evening: ({ base, COST, mark }) => [{ ...base, id: 'ev', name: mark('evening'), state: 'on', shows: [{ id: 'x', code: 'A1', good: 'tea', price: COST }], said: [{ id: 'c', who: 'Kim', words: mark('evening.said'), at: 1, is: 'other' }], minutes: 15, most: 10 }],
  priceException: ({ base, ann, mark }) => [{ ...base, id: 'pe', seller: ann, row: 'hid', who: mark('priceException.who'), tier: 'wholesale', items: ['tea'], reason: mark('priceException.reason'), state: 'pending' }],
  productProposal: ({ base, COST, mark }) => [{ ...base, id: 'pp', name: mark('productProposal.name'), supplierRow: 'hid', supplierName: mark('productProposal.supplier'), sellPrice: COST, currency: 'GBP', state: 'pending' }],
  eodReport: ({ base, ann, COST, mark }) => [{ ...base, id: `2026-12-10:${ann}`, day: '2026-12-10', seller: ann, currency: 'GBP', orders: 1, gross: COST, returns: 0, net: COST, byChannel: { chat: COST }, bySubSource: {}, chatsHandled: 1, unansweredChats: 0, medianReplyMin: 3, maxReplyMin: 3, note: mark('eodReport.note') }],
}
