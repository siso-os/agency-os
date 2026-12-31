// origin: siso build. Walk-test fixtures for Checklists (`list`, `round`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { checks } from './kinds.ts'

export const walk: WalkFor<typeof checks> = {
  list: ({ base, ann, mark }) => [{ ...base, id: 'li', name: mark('list.only'), icon: 'List', order: 1, steps: [], repeat: { every: 'day' } as never, start: '2026-01-01', who: [], only: [ann] }],
  round: ({ ann, mark }) => [{ id: 'li.2026-01-01', list: 'li', day: '2026-01-01', steps: [], answers: { a: { value: mark('round.only'), by: ann, at: 1 } }, at: 1 }],
}
