// origin: siso build. Walk-test fixture for Wins (`thanks`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { wins } from './kinds.ts'

export const walk: WalkFor<typeof wins> = {
  thanks: () => [],
}
