// origin: siso build, after a partner's screens. What goes out: each order that has an address and is not on its way yet, by the next thing to do with it, and
// the parcels that came back and wait for the store. Pure.
import type { Box } from '../base/box.ts'
import type { Order, Parcel } from '../base/model.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { isAlive, isGoing, stepOf } from './parcel.ts'

/** Where it has to go. Somebody who fetches it has none. */
export const placeOf = (order: Pick<Order, 'place' | 'placed'>): string => (order.placed?.pickup ? '' : (order.place ?? order.placed?.to ?? '')).trim()
export type Do = 'make' | 'pack' | 'hand'
export const DOES: Do[] = ['make', 'pack', 'hand']
export interface Task { order: Order; parcel?: Parcel; do: Do; /** Wanted before today. */ late: boolean; /** Nothing is done with it yet, and it is not wanted before the day after tomorrow. */ ahead: boolean }
type Here = Pick<Box, 'all' | 'one'>
const soon = (a: Task, z: Task) => (a.order.day ?? '9999').localeCompare(z.order.day ?? '9999') || (a.order.time ?? '99').localeCompare(z.order.time ?? '99') || a.order.at - z.order.at
export function tasksOf(box: Here, today: string): Task[] {
  const next = dayKey(dayAt(today) + 129_600_000)
  const alive = new Map<string, Parcel>(), again = new Set<string>(); for (const one of box.all('parcel')) { if (isAlive(one)) alive.set(one.order, one); if (one.got?.then === 'again') again.add(one.order) }
  return box.all('order').flatMap((order): Task[] => {
    const parcel = alive.get(order.id), open = order.state === 'confirmed' || order.state === 'ready' || (order.state === 'over' && (again.has(order.id) || parcel?.state === 'made'))
    // What a marketplace sends for us it follows by itself.
    if (!open || (parcel && parcel.state !== 'made') || (!parcel && (!placeOf(order) || order.market))) return []
    return [{ order, ...(parcel ? { parcel } : {}), do: !parcel ? 'make' : parcel.packed ? 'hand' : 'pack', late: !!order.day && order.day < today, ahead: !parcel && order.state !== 'ready' && !!order.day && order.day > next }]
  }).sort(soon)
}
/** Came back, and the store has not said what it found: the longest waiting first. */
export const backOf = (box: Here): Parcel[] => box.all('parcel').filter((one) => one.state === 'back' && !one.got).sort((a, z) => (stepOf(a, 'back')?.at ?? 0) - (stepOf(z, 'back')?.at ?? 0))
/** All of them, those between us and a door first, and the last that moved first. */
export const allOf = (box: Here): Parcel[] => { const last = (one: Parcel) => one.steps.at(-1)?.at ?? one.at; return [...box.all('parcel')].sort((a, z) => Number(isGoing(z)) - Number(isGoing(a)) || last(z) - last(a)) }
