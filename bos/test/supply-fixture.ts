// Synthetic. The second person of these tests: whoever brings a list in may not let its held costs through, so somebody else does.
import type { Box } from '../workspace/src/base/box.ts'
import { decide } from '../workspace/src/supply/review.ts'
import type { Supply } from '../workspace/src/supply/kinds.ts'

export const SECOND = { actor: 'second', grants: ['purchasing.approve'] }
export const waiting = (one: Supply) => (one.heldPrices ?? []).filter(h => h.status === 'pending')
export const letIn = (one: Supply, at = Date.now()): Supply => decide(one, waiting(one).map(h => h.id), true, SECOND, at, 'Checked with the supplier').next
export const letAllIn = (box: Box): void => { for (const one of box.all('supply')) if (waiting(one).length) box.put('supply', letIn(one)) }
