import type { ModuleRequest } from '../base/server-kind.ts'
import { approvePriceSuggestion, dismissPriceSuggestion, listPriceSuggestions } from '../prices/api.ts'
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
  {
    method: 'GET',
    path: '/modules/goods/price-suggestions',
    who: 'person',
    files: 'price-suggestions/',
    async run({ here, who, query, files }) {
      return { response: await listPriceSuggestions(here, who, query, files) }
    },
  },
  {
    method: 'POST',
    path: '/modules/goods/price-suggestions/approve',
    who: 'person',
    files: 'price-suggestions/',
    write: 'direct',
    async run({ here, who, body, files, commit }) {
      return { response: await approvePriceSuggestion(here, who, body, files, commit!) }
    },
  },
  {
    method: 'POST',
    path: '/modules/goods/price-suggestions/dismiss',
    who: 'person',
    files: 'price-suggestions/',
    async run({ here, who, body, files }) {
      return { response: await dismissPriceSuggestion(here, who, body, files) }
    },
  },
]
