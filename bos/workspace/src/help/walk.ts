// origin: siso build. Walk-test fixtures for the help centre (`helpshelf`, `helppage`, `helpmiss`).
import type { WalkFor } from '../base/server-kind.ts'
import type { help } from './kinds.ts'

export const walk: WalkFor<typeof help> = {
  helpshelf: ({ base, mark }) => [{ ...base, id: 'hs', name: mark('helpshelf.name'), order: 1 }],
  helppage: ({ base }) => [{ ...base, id: 'hp', slug: 'sending-back', docs: {}, shelf: 'hs', order: 1, on: false }],
  helpmiss: ({ base, iso, mark }) => [{ id: 'hm', at: base.at, words: mark('helpmiss.words'), lang: 'en', n: 3, day: iso }],
}
