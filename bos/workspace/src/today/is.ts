// origin: siso build. Whether the first page is the day, in figures and lists: in the frame with the places at the side, once there is something of its own in the
// business. What stands in the figures depends on whether it sells. In the other frames it keeps the page with the picture.
import { useSyncExternalStore } from 'react'
import { useBox, type Box } from '../base/box.ts'
import { isSale } from './sale.ts'

type Read = Pick<Box, 'one' | 'all'> & Partial<Pick<Box, 'hasAny'>>
const any = (box: Read, kind: 'order' | 'row') => box.hasAny?.(kind) ?? (box.all(kind).length > 0)
/** Orders are taken here, or something lies on a shelf to be sold. */
export const takesOrders = (box: Read) => any(box, 'order') || box.all('drawer').length > 0 || box.all('table').some((one) => one.stock)
/** An agency may sell by invoice alone. */
const billsHere = (box: Read) => box.all('bill').some((one) => isSale(box, one))
/** Something is sold here: by order, over a counter, from a shelf or by invoice. */
export const sellsHere = (box: Read) => takesOrders(box) || billsHere(box)
// The bills are asked last: before the first page is whole they are not here yet, and to ask for them is to wait for them.
export const opensToday = (box: Read) => box.one('house', 'house')?.frame === 'side' && (takesOrders(box) || box.all('table').length > 1 || any(box, 'row') || billsHere(box))
export const useToday = () => { const box = useBox(); return useSyncExternalStore(box.subscribe, () => opensToday(box)) }
