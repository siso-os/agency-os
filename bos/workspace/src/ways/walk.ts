// origin: siso build. Walk-test fixture for How we do it (`amend`). Imported only by tests, never by the server or browser.
import { factId } from '../base/facts.ts'
import type { WalkFor } from '../base/server-kind.ts'
import type { ways } from './kinds.ts'

export const walk: WalkFor<typeof ways> = {
  amend: ({ base, COST, mark }) => [
    { ...base, id: 'am', doc: 'mine', title: mark('amend.only'), body: [], from: 1, state: 'open' },
    {
      ...base, id: 'am2', doc: 'page', title: 'Prices',
      body: [{ id: 'b1', type: 'paragraph', props: {}, content: [{ type: 'mention', props: { of: 'fact', id: factId({ of: 'row', id: 'tea', field: 'cost', was: mark('amend.fact'), is: JSON.stringify([COST, 'GBP']) }) } }], children: [] }],
      from: 1, state: 'open',
    },
    { ...base, id: 'am3', doc: 'page', title: mark('amend.draft'), body: [], from: 1, state: 'draft' },
  ],
}
