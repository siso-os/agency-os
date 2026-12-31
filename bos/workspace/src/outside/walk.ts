// origin: siso build. Walk-test fixture data for Outside. Never imported by the browser or shipped server.
import type { WalkFor } from '../base/server-kind.ts'
import type { outside } from './kinds.ts'

export const walk: WalkFor<typeof outside> = {
  site: ({ base, KEY, mark }) => [
    { ...base, id: 'mine', kind: 'mine', key: `${mark('site.mine')}${KEY}`, on: true, table: 'goods', fields: ['memo'] },
    { ...base, id: 'front', kind: 'front', key: `front${KEY}`, on: true, title: 'Team' },
    { ...base, id: 'shop', kind: 'shop', key: `shop${KEY}`, on: true, shop: {} },
  ],
  offer: ({ base }) => [{ ...base, id: 'of', name: 'Cut', order: 1, on: true, minutes: 30, who: [], books: [], seats: 1, gap: 0, soon: 0, ahead: 30, until: 1 }],
  visit: () => [],
}
