// origin: siso build. One extension per login. Amounts and renewal dates come from Spend where the workspace has it, else from what an owner wrote down.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { Price } from './price.ts'

export interface Permission {
  id: string
  agent: string
  job: string
  at: number
  until: number
  state: 'waiting' | 'running' | 'denied' | 'done' | 'failed'
  set?: number
  decidedBy?: string
  count?: number
}
export interface AccountsRecord {
  /** The Login ID. Its name, keeper and sharing list always come from that login. */
  id: string
  client: string
  commitment?: string
  /** What we pay for it, where no commitment says so. Only for whoever may see what things cost. */
  price?: Price
  /** The owner of the login has sole use of a personal seat. */
  seat?: { employee: string; unit: 'messages' | 'money'; used: number; limit: number; month: string }
  recent?: { at: number; who: string; event: 'open' | 'count-unread' | 'signed-in' | 'failed' | 'ended' }[]
  last?: number
  request?: Permission
  by: string
  at: number
}

export const accounts = defineModuleKinds({
  id: 'accounts',
  page: { few: true, group: 'team', sideGroup: 'team', after: 'people' },
  asks: true,
  finds: true,
  kinds: { accounts: kind<AccountsRecord>(null, { href: id => to('accounts', id), name: one => one.client }) },
})
