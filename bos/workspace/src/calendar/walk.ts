// origin: siso build. Walk test fixtures for Calendar. Test-only: never ships with the server.
import type { WalkFor } from '../base/server-kind.ts'
import type { calendar } from './kinds.ts'

export const walk: WalkFor<typeof calendar> = {
  day: ({ base, ann, day, mark }) => [{ ...base, id: 'd', title: mark('day.private'), start: day, end: day + 3_600_000, people: [ann], tone: 'info', private: true }],
  agenda: () => [{ id: 'agenda', off: [], ownLeave: false, teamShifts: false, phone: false, months: 3 }],
  resource: () => [{ id: 'van', code: 'V1', name: 'Van', kind: 'vehicle', capacity: 2, active: true, hours: '', buffer: 0, ahead: 60, maxHours: 8 }],
  feed: ({ ann, mark }) => [{ id: ann, key: mark('feed.address'), from: [], went: { home: { at: 1, wrong: mark('feed.went') } } }],
}
