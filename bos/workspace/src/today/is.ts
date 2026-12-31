// origin: siso build. Whether the first page is the day, in figures and lists: in the frame with the places at the side, once there is something of its own in the
// business. What stands in the figures depends on whether it sells. In the other frames it keeps the page with the picture.
import { useSyncExternalStore } from 'react'
import { useBox, type Box } from '../base/box.ts'

type Read = Pick<Box, 'one' | 'all'> & Partial<Pick<Box, 'hasAny'>>
const any = (box: Read, kind: 'order' | 'row') => box.hasAny?.(kind) ?? (box.all(kind).length > 0)
/** Something is sold here, or lies on a shelf to be sold. */
export const sellsHere = (box: Read) => any(box, 'order') || box.all('drawer').length > 0 || box.all('table').some((one) => one.stock)
export const opensToday = (box: Read) => box.one('house', 'house')?.frame === 'side' && (sellsHere(box) || box.all('table').length > 1 || any(box, 'row'))
export const useToday = () => { const box = useBox(); return useSyncExternalStore(box.subscribe, () => opensToday(box)) }
