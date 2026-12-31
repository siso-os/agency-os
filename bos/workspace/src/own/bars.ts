// origin: siso build. Where the tab stands that brings our own places back round an app with a frame of its own (way-out.tsx), as this device keeps it.
const KNOWN = 'ws-way-known', AT = 'ws-way-out'
const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }, keep = (key: string, words: string) => { try { localStorage.setItem(key, words) } catch { /* it lasts for this page then */ } }
/** Nobody on this device has pressed it yet: it says in words what it is. */
export const isNew = () => read(KNOWN) === null
export const known = () => keep(KNOWN, '1')
/** The edge the tab is on, and how far down it, in parts of a hundred. */
export interface Spot { side: 'left' | 'right'; down: number }
const inside = (down: number) => Math.min(94, Math.max(6, Math.round(down)))
export const spotAt = (x: number, y: number): Spot => ({ side: x < innerWidth / 2 ? 'left' : 'right', down: inside((y / innerHeight) * 100) })
export const nudged = ({ side, down }: Spot, by: number): Spot => ({ side, down: inside(down + by) })
/** Where nobody has moved it: beside a menu at the left there is nothing at the very edge, and on a phone the thumb is at the right. */
export function spotKept(phone: boolean): Spot {
  const [side, down] = (read(`${AT}${phone ? '-phone' : ''}`) ?? '').split(' ')
  return (side === 'left' || side === 'right') && Number(down) ? { side, down: inside(Number(down)) } : phone ? { side: 'right', down: 64 } : { side: 'left', down: 72 }
}
export const keepSpot = (phone: boolean, { side, down }: Spot) => keep(`${AT}${phone ? '-phone' : ''}`, `${side} ${down}`)
