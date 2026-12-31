// origin: siso build. Which edits have to be asked about before they are written. By itself: every page asks this, and few need the answer.
import type { Change, Kept, Kind } from '../base/model.ts'
import { READS } from '../profit/reads.ts'

/** Words on their way out: they are looked at once more (`care/last.ts`). A house without a private list is asked no more than whether it has one. */
export const LEAVES = new Set<Kind>(['turn', 'pitch', 'reach'])
export const leaves = (changes: Change[]) => changes.some((one) => LEAVES.has(one.of) && !!one.now && (one.now as { way?: string }).way !== 'in')
const LOOKED: Kind[] = ['guard', 'thread', 'turn']

/** What the check below has to be given of what is kept. */
export const ASKS: Kind[] = ['order', 'payment', 'bill', 'drawer']
export const WATCHED = new Set<Kind>(['person', 'leave', 'week', 'slip', 'report', 'bill', 'order', 'payment', 'drawer', 'entry', 'buy', 'trip', 'cost', 'budget', 'closing', 'transfer', 'journal', 'asset', 'plan', 'payee', 'saleCheck', 'prepaid', 'coupon'])
/** Money that moves is held against what moved a moment ago, and against who gets it. */
const MOVES = new Set<Kind>(['bill', 'payment', 'transfer', 'buy', 'drawer', 'payee', 'order']), HELD: Kind[] = [...ASKS, 'transfer', 'buy', 'payee', 'row', 'table', 'batch', 'trip']
/** Lines of the bank are looked at beside what they say was paid. */
const BESIDE: Kind[] = [...ASKS, 'entry', 'account', 'transfer']
/** What `refused` has to be given of what is kept, or nothing when these edits are none of its business. */
export const watched = (changes: Change[]): Kind[] | null => (changes.some((one) => WATCHED.has(one.of) || (one.of === 'file' && !!(one.was as Kept | null)?.of)) || leaves(changes) ? [...new Set<Kind>(['person', 'leave', 'house', 'closing', ...(changes.some(one => one.of === 'slip') ? ['row' as const, 'table' as const, 'batch' as const, 'trip' as const, 'slip' as const] : []), ...(changes.some(one => one.of === 'report') ? [...ASKS, 'parcel' as const, 'report' as const, 'role' as const] : []), ...(leaves(changes) ? LOOKED : []), ...(changes.some((one) => MOVES.has(one.of)) ? HELD : []), ...(changes.some((one) => one.of === 'coupon') ? ['coupon' as const] : []), ...(changes.some((one) => one.of === 'journal') ? [...READS, 'payrun' as const, 'week' as const, 'journal' as const] : changes.some((one) => one.of === 'closing') ? READS : changes.some((one) => one.of === 'transfer') ? ['account' as const, 'transfer' as const] : []), ...(changes.some((one) => one.of === 'saleCheck') ? [...BESIDE, 'transit' as const, 'role' as const, 'saleCheck' as const] : []), ...(changes.some((one) => one.of === 'prepaid') ? ['prepaid' as const] : []), ...(changes.some((one) => one.of === 'entry') ? BESIDE : changes.some((one) => one.of === 'order' || one.of === 'payment' || one.of === 'drawer') ? ASKS : [])])] : null)
