// origin: siso build. Walk-test fixture for Whiteboards (`board`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { boards } from './kinds.ts'

export const walk: WalkFor<typeof boards> = {
  board: ({ made }) => [{ ...made, id: 'wb', title: 'Board', drawn: {} }],
}
