// origin: siso build. Which purchases are on their way. Alone in its file: Home asks this and nothing else of what is owed to us.
import type { Buy } from '../base/model.ts'

/** Ordered from them, or bought for an order that waits for it. A draft nobody sent is only a thought. */
export const isAwaited = (buy: Pick<Buy, 'state' | 'placed' | 'order' | 'sells'>) => buy.state === 'draft' && (!!buy.placed || (!!buy.order && !buy.sells))
