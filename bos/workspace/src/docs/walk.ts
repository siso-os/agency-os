// origin: siso build. Walk test fixtures for Docs. Test-only: never ships with the server.
import { factId } from '../base/facts.ts'
import type { WalkFor } from '../base/server-kind.ts'
import type { docs } from './kinds.ts'

const body = (...content: unknown[]) => [{ id: 'b1', type: 'paragraph', props: {}, content, children: [] }]
const fact = (cost: number, field: string, was: string) => ({ type: 'mention', props: { of: 'fact', id: factId({ of: 'row', id: 'tea', field, was, is: JSON.stringify([cost, 'GBP']) }) } })

export const walk: WalkFor<typeof docs> = {
  doc: ({ base, made, ann, COST, KEY, mark }) => [
    { ...made, id: 'page', parent: null, order: 1, title: 'Prices', body: body({ type: 'text', text: 'It costs ', styles: {} }, fact(COST, 'cost', mark('doc.fact'))), web: { ...base, key: KEY } },
    { ...made, id: 'mine', parent: null, order: 2, title: mark('doc.only'), body: [], only: [ann] },
  ],
  past: ({ ann, COST, mark }) => [
    { id: 'v1', doc: 'page', at: 2, who: [ann], had: { by: ann, at: 1 }, title: 'Prices', body: body(fact(COST, 'cost', mark('past.fact'))) },
  ],
}
