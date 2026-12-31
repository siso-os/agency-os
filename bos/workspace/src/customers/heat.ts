// origin: siso build. How near somebody is to buying: warm, cold, or later. Set for one or for several at once, and taken back in one step.
import type { Box } from '../base/box.ts'
import type { Heat, Order } from '../base/model.ts'
import { isAsked } from '../order-rules/quotes.ts'

export const HEATS = ['warm', 'later', 'cold'] as const satisfies readonly Heat[]
/** Those that are still open and are not like that already. Gives how many changed. */
export function setHeat(box: Box, ids: readonly string[], heat: Heat | undefined): number {
  const some = [...new Set(ids)].map((id) => box.one('order', id)).filter((one): one is Order => !!one && isAsked(one) && one.quote!.heat !== heat)
  box.together(() => { for (const one of some) box.patch('order', one.id, { quote: { ...one.quote!, heat } }) })
  return some.length
}
const RANK: Record<Heat, number> = { warm: 0, later: 2, cold: 3 }
/** Warm ones first, then those nobody has said it of, then the rest. */
export const byHeat = (a: Order, z: Order): number => (a.quote?.heat ? RANK[a.quote.heat] : 1) - (z.quote?.heat ? RANK[z.quote.heat] : 1)
