// origin: siso build. Walk-test fixture for Coach: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { coach } from './kinds.ts'

export const walk: WalkFor<typeof coach> = {
  rubric: ({ base }) => [{ ...base, id: 'ru', name: 'Talk', fit: 'talk', version: 1, lines: [{ id: 'l', words: 'Says when', worth: 1, miss: 'Say a day.' }] }],
  score: ({ base, ann, mark }) => [{ ...base, id: `thread.t.${ann}.${ann}`, on: { of: 'thread', id: 't' }, who: ann, judge: ann, rubric: 'ru', version: 1, lines: { l: { ok: false, why: mark('score') } }, done: 1 }],
  focus: ({ base, ann, iso, mark }) => [{ ...base, id: 'fo', who: ann, rubric: 'ru', line: 'l', words: mark('focus'), until: iso }],
  practice: ({ base, ann, mark }) => [{ ...base, id: 'pr', who: ann, rubric: 'ru', name: 'Hanna', how: 'talk', long: 1, said: [{ id: 'q', by: 'me', words: mark('practice'), at: 0 }] }],
}
