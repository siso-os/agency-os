// origin: siso build. Whose work somebody looks after: the people under them, and for an owner also those who answer to nobody.
import type { Box } from '../base/box.ts'
import type { Person } from '../base/model.ts'
import { topsOf } from '../people/chart.ts'
import { isOwner, under, works } from '../base/line.ts'

export function staffOf(box: Box, id: string): Person[] {
  const me = box.one('person', id), own = under(box, id), loose = me && isOwner(me) ? topsOf(box.all('person')).loose.filter((one) => !isOwner(one)) : []
  return [...new Map([...own, ...loose].filter((one) => works(one) && !one.agent && one.id !== id).map((one) => [one.id, one])).values()]
}
