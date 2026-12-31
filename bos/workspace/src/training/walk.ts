// origin: siso build. Walk-test fixture for Staff training: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { training } from './kinds.ts'

export const walk: WalkFor<typeof training> = {
  traintrack: ({ base, mark }) => [{ ...base, id: 'tt', code: 'tt', title: mark('traintrack.title'), summary: mark('traintrack.summary') }],
  trainlesson: ({ base, mark }) => [{ ...base, id: 'tl', code: 'tl', track: 'tt', title: mark('trainlesson.title'), summary: mark('trainlesson.summary'), version: 1, steps: [mark('trainlesson.steps')], team: mark('trainlesson.team'), required: true, acknowledgment: false }],
  trainattempt: ({ base, ann }) => [{ ...base, id: 'ta', staff: ann, lesson: 'tl', version: 1, startedAt: 1, checked: [0] }],
}
