// origin: siso build. Walk-test fixture data for Time. Never imported by the browser or shipped server.
import type { WalkFor } from '../base/server-kind.ts'
import type { time } from './kinds.ts'

export const walk: WalkFor<typeof time> = {
  shift: ({ mark }) => [{ id: 's1', who: 'bob', start: 1, end: 2, note: mark('shift.note') }],
  leave: ({ iso, mark }) => [{ id: 'l1', who: 'bob', from: iso, until: iso, kind: 'sick', note: mark('leave.note'), state: 'yes', at: 1 }],
  week: ({ ann, mark }) => [{ id: 'ann 2026-01-05', who: ann, monday: '2026-01-05', state: 'back', minutes: 1, at: 1, why: mark('week.why') }],
}
