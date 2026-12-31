// origin: siso build. Walk-test fixtures for Rota (`post`, `duty`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { rota } from './kinds.ts'

export const walk: WalkFor<typeof rota> = {
  post: ({ base, ann }) => [{ ...base, id: 'bar', name: 'Bar', tone: 'info', order: 1, who: [ann], needs: [] }],
  duty: ({ base, day, mark }) => [{ ...base, id: 'du', who: 'bob', start: day, end: day + 1, note: mark('duty.draft') }],
}
