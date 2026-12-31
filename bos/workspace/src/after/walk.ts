// origin: siso build. Walk-test fixtures for After the sale (`claim`, `care`, `errand`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { after } from './kinds.ts'

export const walk: WalkFor<typeof after> = {
  claim: ({ base, ann, COST, KEY, mark }) => [{ ...base, id: 'cl', number: mark('claim'), who: mark('claim.who'), phone: mark('claim.phone'), what: mark('claim.what'), words: mark('claim.words'), good: 'hid', order: 'o', state: 'in', steps: [{ id: 's', to: 'in', by: ann, at: 1, why: mark('claim.step') }], cover: { on: '2026-01-01' }, fault: { why: mark('claim.fault'), by: ann, at: 1 }, quote: { lines: [{ id: 'q', words: mark('claim.quote'), count: 1, price: COST }], currency: 'GBP', by: ann, at: 1 }, key: KEY.replace(/^../, 'cl') }],
  care: ({ base, ann, mark }) => [{ ...base, id: 'o.l.r.1', order: 'o', line: 'l', rule: 'r', round: 1, did: [{ id: 'd', is: 'no', by: ann, at: 1, words: mark('care.words') }] }],
  errand: ({ base, ann, KEY, mark }) => [{ ...base, id: 'er', number: mark('errand'), what: 'fit', about: mark('errand.about'), who: mark('errand.who'), place: mark('errand.place'), day: 'd', order: 'o', steps: [], answers: {}, state: 'open', trail: [{ id: 's', to: 'open', by: ann, at: 1 }], sign: { name: mark('errand.sign'), ink: 'M0,0', by: ann, at: 1 }, key: KEY.replace(/^../, 'er') }],
  siteCheck: ({ base, mark }) => [{ ...base, id: 'sc', order: 'o', items: [{ id: 'i1', label: mark('site.item'), slots: [{ id: 's1', label: mark('site.slot') }] }], gen: 1, linkUntil: 9_999_999_999_999 }],
  returnRequest: ({ base, ann, COST, mark }) => [{ ...base, id: 'rr', number: mark('ret'), order: 'o', row: 'r', who: mark('ret.who'), kind: 'return', lines: [{ line: 'l1', count: 1, words: mark('ret.item'), price: COST }], reason: 'defect', words: mark('ret.words'), shippingPayer: 'shop', shippingFee: 0, state: 'asked', steps: [{ id: 's1', to: 'asked', by: ann, at: 1 }] }],
}
