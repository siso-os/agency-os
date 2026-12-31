// origin: siso build. Orders by what has to happen next.
import type { Order } from '../base/model.ts'
import type { Pot } from './pay.ts'

/** `spare`: more was paid than it comes to, so some has to go back. */
export type Need = 'spare' | 'confirm' | 'make' | 'hand' | 'owe'
export const NEEDS: Need[] = ['confirm', 'make', 'hand', 'owe', 'spare']
/** What has to happen next with it. Nothing once it is theirs and paid, while it is on hold at the counter, or while it is still a quote. */
export const needOf = (order: Order, pot: Pick<Pot, 'owes' | 'spare'>): Need | undefined => (order.state === 'draft' ? (order.drawer || order.quote ? undefined : 'confirm') : order.state === 'confirmed' ? 'make' : order.state === 'ready' ? 'hand' : pot.spare ? 'spare' : order.state === 'over' && pot.owes ? 'owe' : undefined)
/** The soonest first; without a day after those with one, the longest there first. */
export const bySoon = (a: Order, z: Order) => `${a.day ?? '9999'} ${a.time ?? '99'}`.localeCompare(`${z.day ?? '9999'} ${z.time ?? '99'}`) || a.at - z.at
export const isLate = (order: Order, today: string) => !!order.day && order.day < today && (order.state === 'confirmed' || order.state === 'ready')
