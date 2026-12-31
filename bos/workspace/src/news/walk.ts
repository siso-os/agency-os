// origin: siso build. Walk-test fixtures for letters to readers (`reader`, `newsletter`).
import type { WalkFor } from '../base/server-kind.ts'
import type { news } from './kinds.ts'

export const walk: WalkFor<typeof news> = {
  reader: ({ base, mark }) => [{ ...base, id: 'rd', email: 'rowan.reader@example.com', name: mark('reader.name'), lang: 'en', how: 'web', yes: base.at }],
  newsletter: ({ base }) => [{ ...base, id: 'nl', slug: 'what-is-new', docs: {}, whom: 'all' }],
}
