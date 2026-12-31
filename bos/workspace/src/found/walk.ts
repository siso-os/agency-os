// origin: siso build. Walk-test fixtures for Found (`phrase`, `moved`, `leaf`, `heading`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { found } from './kinds.ts'

export const walk: WalkFor<typeof found> = {
  phrase: ({ base, mark }) => [{ ...base, id: 'ph', words: mark('phrase.words'), page: 'home', stands: [] }],
  moved: ({ base, mark }) => [{ ...base, id: 'mv', from: '/old', to: `/s/${mark('moved.to')}` }],
  leaf: ({ base, iso, mark }) => [{ ...base, id: 'lf', kind: 'guide', slug: 'oak', docs: {}, on: false, day: iso, sign: mark('leaf.sign') }],
  heading: ({ base, mark }) => [{ ...base, id: 'home', title: { en: mark('heading.title') } }],
}
