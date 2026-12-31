// origin: siso build. The shared login in workspace-walk.
import type { WalkFor } from '../base/server-kind.ts'
import type { accounts } from './kinds.ts'
export const walk: WalkFor<typeof accounts> = {
  accounts: ({ base, mark }) => [{ ...base, id: 'lg', client: mark('accounts.client') }],
}
