import type { ModuleRequest, SeesFn } from '../base/server-kind.ts'
import type { Kinds } from '../base/model.ts'
import { limitsOf, seesCell } from '../roles/rights.ts'

type Other = 'outlet' | 'pitch' | 'advert' | 'copy'
export const otherSees: { [K in Other]: SeesFn<Kinds[K]> } = {
  outlet: (me, _item, { inside }) => inside(me),
  pitch: (me, _item, { inside }) => inside(me),
  advert: (me, _item, { tills }) => tills(me),
  copy: (me, one, { here, sees }) => {
    const row = here.one('row', one.good)
    return !!row && sees(here, me.id, 'row', row) && Object.keys(one.facts ?? {}).every(field => seesCell(here, limitsOf(here, me), row.table, field, row))
  },
}
export const requests: ModuleRequest[] = [
  {
    method: 'GET', path: '/modules/marketing/today', who: 'person',
    async run({ here }) {
      const { workOf } = await import('./adverts/today.ts')
      return { value: workOf(here.all('advert'), here.one('house', 'house')!.currency) }
    },
  },
  {
    method: 'POST', path: '/modules/marketing/adverts', who: 'person', fresh: true, raw: true, write: 'held',
    async run({ here, who, query, bytes, commit }) {
      const { advertCall } = await import('./adverts/door.ts')
      return { response: await advertCall(here, who, query, bytes ?? null, commit!) }
    },
  },
]
