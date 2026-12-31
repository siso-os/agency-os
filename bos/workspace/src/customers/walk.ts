// origin: siso build. Walk-test fixture data for Customers. Never imported by the browser or shipped server.
import type { WalkFor } from '../base/server-kind.ts'
import type { customers } from './kinds.ts'

export const walk: WalkFor<typeof customers> = {
  buyer: ({ base, mark }) => [{ ...base, id: 'hid', code: 'ZQZQ', places: [{ id: 'pl', kind: 'shop', name: mark('buyer.name'), place: mark('buyer.place') }] }],
  accord: ({ base, COST, mark }) => [{ ...base, id: 'ac', number: 'A0001', row: 'hid', who: mark('accord.who'), currency: 'GBP', limit: COST, from: '2026-01-01', until: '2026-12-31', note: mark('accord.note'), state: 'draft' }],
  offset: ({ base, ann, COST, mark }) => [{ ...base, id: 'of', number: 'S0001', row: 'hid', seller: 'hid', who: mark('offset.who'), cents: COST, currency: 'GBP', was: { theirs: COST, ours: COST }, why: mark('offset.why'), state: 'asks', steps: [{ to: 'asks', by: ann, at: 1, why: mark('offset.why') }] }],
  triOffset: ({ base, ann, COST, mark }) => [{ ...base, id: 't3', number: 'T3-00001', customerRow: 'hid', customerName: mark('triOffset.customer'), supplierRow: 'hid', supplierName: mark('triOffset.supplier'), cents: COST, currency: 'GBP', was: { customerOwes: COST, supplierOwed: COST }, why: mark('triOffset.why'), state: 'asks', steps: [{ to: 'asks', by: ann, at: 1, why: mark('triOffset.why') }] }],
  tierPlan: ({ base }) => [{ ...base, id: 'tiers', currency: 'GBP', months: 12, reviewMonth: 1, days: 7, policy: 'annual', levels: [{ id: 'base', name: 'Member', min: 0 }, { id: 'top', name: 'Top', min: 10000 }] }],
  memberTier: ({ iso, COST }) => [{ id: 'hid', level: 'top', spend: COST, since: iso, checked: iso, history: [] }],
  contactKey: ({ base }) => [{ ...base, id: 'channel', row: 'hid', kind: 'fb_psid', value: '123:456', source: 'manual' }],
  call: ({ base, mark }) => [{ ...base, id: 'ca', to: 'hid', name: mark('call.name'), why: 'late', how: 'spoke', words: mark('call.words') }],
  coupon: ({ base, mark }) => [{ ...base, id: 'cp', code: 'CP-000001', row: 'hid', name: mark('coupon.name'), off: { cents: 500 }, points: 10, state: 'new' }],
}
