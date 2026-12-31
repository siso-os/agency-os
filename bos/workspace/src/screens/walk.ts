// origin: siso build. Walk-test fixtures for Screens (`screen`, `part`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { screens } from './kinds.ts'

export const walk: WalkFor<typeof screens> = {
  screen: ({ base }) => [{ ...base, id: 's', name: 'Desk', icon: 'Boxes', order: 1 }],
  part: ({ base, mark }) => [{ ...base, id: 'part', screen: 's', order: 1, wide: 12, what: { is: 'rows', table: 'goods', as: 'grid', tests: [{ field: 'memo', is: 'is', value: mark('part') }] } }],
}
