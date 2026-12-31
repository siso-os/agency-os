// origin: siso build. Walk-test fixtures for Cases (`flow`, `case`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { flow } from './kinds.ts'

export const walk: WalkFor<typeof flow> = {
  flow: () => [],
  case: () => [],
}
