import type { ModuleRequest } from '../base/server-kind.ts'
import { finance } from './accounts.ts'
import { bankCall } from './account-api.ts'
import { creditRemaining, creditsCall } from './credits.ts'
import { nightDue, nightWants } from './night.ts'
import { shipmentsCall } from './shipments.ts'

export const requests: ModuleRequest[] = [
  {
    method: 'GET', path: '/modules/buying/night', who: 'owner',
    run({ here }) {
      const day = nightDue(here, Date.now())
      return { value: { due: !!day, lines: day ? nightWants(here, day).length : 0 } }
    },
  },
  {
    method: 'POST', path: '/modules/buying/supplier-bank', who: 'person', fresh: true, secrets: 'supplier-bank/', write: 'direct',
    async run({ here, who, body, secrets, commit }) {
      return { response: await bankCall(here, who, secrets!, body, commit!) }
    },
  },
  {
    method: 'GET', path: '/modules/buying/credits', who: 'person',
    run({ here, who, query }) {
      const me = here.one('person', who)
      if (!finance(here, me)) return { value: { items: [] } }
      const from = query.get('supplier')?.trim()
      const items = here.all('supplierCredit')
        .filter((one) => !from || one.from === from)
        .map((one) => ({ ...one, remaining: creditRemaining(one) }))
      return { value: { items } }
    },
  },
  {
    method: 'POST', path: '/modules/buying/credits', who: 'person', write: 'direct',
    async run({ here, who, body, commit }) {
      return { response: await creditsCall(here, who, body, commit!) }
    },
  },
  {
    method: 'POST', path: '/modules/buying/shipments', who: 'person', write: 'direct',
    async run({ here, who, body, commit }) {
      return { response: await shipmentsCall(here, who, body, commit!) }
    },
  },
]
