// origin: siso build. Walk-test fixtures for Revenue share: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { revshare } from './kinds.ts'

export const walk: WalkFor<typeof revshare> = {
  sharesale: ({ base, mark }) => [{ ...base, id: 'ss', client: 'hid', on: 1, currency: 'GBP', net: 100, words: mark('sharesale.words'), state: 'settled' }],
  fxrate: ({ base, mark }) => [{ ...base, id: 'fx', from: 'USD', into: 'GBP', rate: '0.79', asOf: 1, source: mark('fxrate.source') }],
  shareinvoice: ({ base, mark }) => [{ ...base, id: 'si', client: 'hid', from: 1, until: 2, currency: 'GBP', bps: 1000, gross: 100, share: 10, lines: [{ sale: 'ss', on: 1, currency: 'GBP', net: 100, converted: 100, share: 10, words: mark('shareinvoice.lines.words') }], rates: [], state: 'issued' }],
}
