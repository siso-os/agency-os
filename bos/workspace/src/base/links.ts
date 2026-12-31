// origin: siso build. Where a thing lives and what it is called (including live facts and chart cards).
import type { Box } from './box.ts'
import { factNow, readFact } from './facts.ts'
import { itemName } from './href.ts'
import { titleOf } from '../numbers/names.ts'

export { hrefOf, itemName, rowName, type On } from './href.ts'

/** What any referenced thing is called, including chart cards and live document facts. */
export const nameOf = (box: Box) => (of: string, id: string): string =>
  (of === 'card' && box.one('card', id)
    ? titleOf(box, box.one('card', id)!, box.one('house', 'house')?.lang ?? 'en')
    : of === 'fact'
      ? factNow(box, readFact(id))
      : itemName(box)(of, id)) ?? ''
