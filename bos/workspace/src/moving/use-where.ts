// origin: siso build. Which places hold what came in, and which of them are off here. A new business starts with few places on, so orders could be in and
// nobody would see them.
import { use } from 'react'
import { useBox, useHouse } from '../base/box.ts'
import { EveryModule } from '../modules.tsx'
import { insteadOf, isOn, turned } from '../own/block.ts'
import type { Area } from './format.ts'
import type { Report } from './move.ts'

const KEPT_IN: Partial<Record<Area, string>> = { customer: 'customers', product: 'stock', batch: 'stock', order: 'orders', invoice: 'money', payment: 'money', debt: 'money', staff: 'people' }

export function useWhere(report: Report) {
  const box = useBox(), house = useHouse(), every = use(EveryModule)
  const held = new Set((Object.keys(KEPT_IN) as Area[]).filter((area) => { const all = report.areas[area]; return !!all && all.make + all.there + all.change + all.kept > 0 }).map((area) => KEPT_IN[area]!))
  const places = every.filter((one) => held.has(one.id)), off = places.filter((one) => !isOn(house, one.id) && !insteadOf(every, house, one.id)), on = places.filter((one) => !off.includes(one))
  return { off, on, turnOn: () => box.patch('house', 'house', { places: off.reduce((names, one) => turned(every, { places: names }, one.id, true), house.places) }) }
}
