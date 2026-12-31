import type { ModuleRequest } from '../base/server-kind.ts'
import { priceWaitCall } from './price-wait.ts'

export const requests: ModuleRequest[] = [
  {
    method: 'POST',
    path: '/modules/goods/price-wait',
    who: 'person',
    write: 'direct',
    async run({ here, who, body, commit }) {
      return { response: await priceWaitCall(here, who, body, commit!) }
    },
  },
]
