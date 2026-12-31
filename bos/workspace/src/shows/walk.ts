// origin: siso build. Walk-test fixture for Shows: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { shows } from './kinds.ts'

export const walk: WalkFor<typeof shows> = {
  show: ({ base, ann, day, mark }) => [{ ...base, id: 'shw', title: mark('show'), on: [ann], places: [{ id: 'p1', name: 'Main' }], start: day, minutes: 60, hostZone: 'UTC', houseZone: 'UTC', crew: [{ person: ann }], cues: [{ id: 'c1', title: mark('show.cue'), seconds: 60 }], checks: [], state: 'planned', log: [], figures: [] }],
}
