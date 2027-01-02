// origin: siso build. Walk-test fixture data for Goods (Products). Never imported by the browser or shipped server.
import type { WalkFor } from '../base/server-kind.ts'
import type { goods } from './kind.ts'

export const walk: WalkFor<typeof goods> = {
  productRun: ({ base, mark }) => [{ ...base, id: 'bulk-edit', kind: 'fill',
    lines: [{ row: 'tea', version: 1, cells: [{ field: 'memo', was: mark('productRun'), now: 'New' }] }] }],
  priceRun: ({ base, mark }) => [{ ...base, id: 'prun', reason: mark('priceRun'), large: false, lines: [] }],
  factOffer: ({ base, mark }) => [
    { ...base, id: 'fact1', row: 'tea', field: 'memo', source: 'package', ref: mark('factOffer.cell'), value: 'Loose leaf' },
    { ...base, id: 'fact2', row: 'hid', field: 'name', source: 'package', ref: mark('factOffer.row'), value: 'Secret leaf' },
  ],
  factNight: ({ base, mark }) => [{ ...base, id: 'fnight', fills: [{ field: 'memo', value: mark('factNight'), from: 'supplier', ref: 'mill', rows: ['tea'] }] }],
  haul: ({ base, mark }) => [{ ...base, id: 'ha', file: mark('haul'), table: 'things', lines: [] }],
  scan: ({ base, ann }) => [{ ...base, id: 'slip.sl', of: 'slip', doc: 'sl', scans: [{ id: 's1', row: 'hid', n: 1, by: ann, at: 1 }] }],
  rival: ({ base, ann, mark }) => [{ ...base, id: 'rv', row: 'tea', shop: mark('rival'), seen: [{ cents: 1, currency: 'EUR', at: 1, by: ann }] }],
  tag: ({ ann }) => [{ id: 'tg', table: 'teas', price: 'price', lines: [{ row: 'tea', cents: 1, n: 1 }], by: ann, at: 1 }],
  stall: ({ base, KEY }) => [{ ...base, id: 'sta', name: 'Other shop', way: 'feed', key: KEY, on: true, keep: 2 }],
  wait: ({ base, mark }) => [{ ...base, id: 'wa', thing: 'hid', n: 1, who: { name: mark('wait') }, from: 'web', lang: 'en', yes: 1 }],
}
