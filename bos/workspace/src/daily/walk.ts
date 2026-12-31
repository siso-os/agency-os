// origin: siso build. Walk-test fixture for Day report (`daily`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { daily } from './kinds.ts'

export const walk: WalkFor<typeof daily> = {
  daily: ({ ann, mark }) => [{ id: 'ann.2026-01-05', who: ann, day: '2026-01-05', saw: [], good: mark('daily'), at: 1 }],
}
