// origin: own build. Walk-test fixtures for Friday cards (`deck`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { deck } from './kinds.ts'

export const walk: WalkFor<typeof deck> = {
  deck: ({ base, iso }) => [{ ...base, id: iso, title: iso }],
}
