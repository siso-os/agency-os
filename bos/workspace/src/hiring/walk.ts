// origin: siso build. Walk-test fixtures for hiring (`opening`, `hopeful`).
import type { WalkFor } from '../base/server-kind.ts'
import type { hiring } from './kinds.ts'

export const walk: WalkFor<typeof hiring> = {
  opening: ({ base, mark, ann }) => [{ ...base, id: 'op', title: mark('opening.title'), slug: 'baker', on: false, work: 'full', docs: {}, asks: [], steps: [{ id: 'new', name: 'New' }], lead: ann }],
  hopeful: ({ base, mark }) => [{ ...base, id: 'ho', opening: 'op', name: mark('hopeful.name'), words: mark('hopeful.words'), step: 'new', marks: { ann: { stars: 4, words: mark('hopeful.mark'), at: 1 } } }],
}
