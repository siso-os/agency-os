import type { ModuleRequest } from '../base/server-kind.ts'
import { supplierFilesCall, type Upload } from './archive-api.ts'
import { matchesCall } from './bulk.ts'
import { lacksOf } from './sells.ts'

const pending = new Map<string, Upload>()

export const requests: ModuleRequest[] = [
  {
    method: 'GET', path: '/modules/supply/shortage', who: 'owner',
    run: ({ here }) => ({ value: lacksOf(here, Date.now()).map(({ order, row, n }) => ({ order: order.id, row, n })) }),
  },
  {
    method: 'GET', path: '/modules/supply/availability', who: 'person',
    run: ({ supplierAvailability }) => ({ value: supplierAvailability ? supplierAvailability(Date.now()) : { hidden: true, now: Date.now(), rows: {} } }),
  },
  {
    method: 'POST', path: '/modules/supply/files', who: 'person', fresh: true, files: 'supplier/', own: 'supply', write: 'direct',
    async run({ here, who, body, files, own, commit }) {
      return { response: await supplierFilesCall(pending, here, who, files!, id => own!('supply', id), body, commit!) }
    },
  },
  {
    method: 'POST', path: '/modules/supply/matches', who: 'person', write: 'direct',
    async run({ here, who, body, commit, supplierWork }) {
      return { response: await matchesCall(here, who, body, commit!, Date.now(), supplierWork) }
    },
  },
]
