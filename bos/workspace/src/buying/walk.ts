// origin: siso build. Walk-test fixtures for Buying (`buy`, `invoice`, `rate`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { buying } from './kinds.ts'

export const walk: WalkFor<typeof buying> = {
  supplierBank: ({ base }) => [{ ...base, id: 'tea', revision: 'v1', days: 30, accounts: [] }],
  supplierCredit: ({ base, COST, mark }) => [{ ...base, id: 'sc', number: 'CN000001', kind: 'rebate', who: 'Mill', currency: 'GBP', day: '2026-01-05', cents: COST, note: mark('supplierCredit.note'), settlements: [] }],
  shipment: ({ base, ann }) => [{ ...base, id: 'sh', number: 'SH000001', name: 'Container 1', state: 'open', day: '2026-01-05', currency: 'GBP', buys: [], costs: [], adjustments: [], steps: [{ to: 'open', by: ann, at: 1 }] }],
  buy: ({ base, ann, COST }) => [{ ...base, id: 'bu', number: 'P000001', who: 'Mill', state: 'in', day: '2026-01-01', currency: 'GBP', lines: [{ id: 'l', stock: 'tea', words: 'Tea', count: 1, price: COST, off: COST }], extra: COST, paid: { cents: COST, way: 'cash' }, steps: [{ to: 'in', by: ann, at: 1 }], fixes: [{ by: ann, at: 2, why: 'typed wrong', was: { day: '2026-01-01', extra: COST, prices: { l: COST } } }] }],
  invoice: ({ base, COST }) => [{ ...base, id: 'iv', name: 'mill.xml', from: 'tea', total: COST, read: { kind: 'bill', who: 'Mill', number: 'M7', day: '2026-12-24', currency: 'GBP', lines: [{ id: '1', name: 'Tea', count: 4, sum: COST }], off: COST, extra: COST, vat: COST, all: COST, priced: true } }],
  rate: ({ ann }) => [{ id: 'ra', currency: 'USD', rate: '1.25', per: 'ours', from: '2026-01-01', by: ann, at: 1 }],
}
