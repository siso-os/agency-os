// origin: siso build. Walk-test fixture for Made to order: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { bespoke } from './kinds.ts'

export const walk: WalkFor<typeof bespoke> = {
  commission: ({ base, ann, KEY, mark }) => [{ ...base, id: 'cm', number: mark('commission'), who: mark('commission.who'), phone: mark('commission.phone'), title: mark('commission.title'), words: mark('commission.words'), exact: mark('commission.exact'), order: 'o', state: 'making', steps: [{ id: 's', to: 'asked', by: ann, at: 1, why: mark('commission.step') }], tries: [{ id: 't', file: 'f', words: mark('commission.try'), by: ann, at: 1 }], marks: [{ id: 'm', try: 't', words: mark('commission.mark'), by: ann, at: 1 }], key: KEY.replace(/^../, 'cm') }],
}
