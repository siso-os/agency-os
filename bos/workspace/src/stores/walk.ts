// origin: own build. Walk-test fixtures for Stores (`stores`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { stores } from './kinds.ts'

export const walk: WalkFor<typeof stores> = {
  stores: ({ base, mark }) => [{ ...base, id: 'store-one', title: mark('stores.title'), address: 'oak.example', trade: 'shop', client: mark('stores.client'), colours: [], history: [] }],
  storeRun: ({ base, mark }) => [{ ...base, id: 'roll-one', title: mark('storeRun.title'), state: 'stopped', ring: 1, limit: 10, results: [] }],
}
