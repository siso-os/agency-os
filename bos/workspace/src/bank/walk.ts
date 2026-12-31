// origin: siso build. Walk-test fixture data for Bank. Never imported by the browser or shipped server.
import type { WalkFor } from '../base/server-kind.ts'
import type { bank } from './kind.ts'

export const walk: WalkFor<typeof bank> = {
  account: ({ base, mark }) => [{ ...base, id: 'acc', name: mark('account'), currency: 'GBP' }],
  statement: ({ base, mark }) => [{ ...base, id: 'st', account: 'acc', name: mark('statement'), format: 'csv', from: '2026-01-01', until: '2026-01-02', many: 1, twice: 0 }],
  entry: ({ base, COST, mark }) => [{ ...base, id: 'en', account: 'acc', statement: 'st', n: 0, on: '2026-01-02', cents: -COST, words: mark('entry') }],
  habit: ({ base, mark }) => [{ ...base, id: 'ha', words: mark('habit'), way: 'out', heap: 'Tea' }],
}
