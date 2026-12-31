// origin: siso build. The words and the drawing of where somebody is.
import type { Box } from '../base/box.ts'
import { itemName } from '../base/href.ts'
import type { Spot } from '../base/model.ts'
import { roomName } from '../talk/room-read.ts'
import type { Module } from '../modules.tsx'

/** "Members", "Plan for spring", or the module when nothing in it is open. Null: you may not know. */
export function placeOf(box: Box, modules: Module[], spot: Pick<Spot, 'path' | 'of' | 'item'>): { name: string; icon?: string; module?: Module } | null {
  if (!spot.path) return null
  const module = modules.find((one) => one.id === spot.path.split('/')[0]), { of, item } = spot
  if (!of || !item) return module ? { name: module.label, module } : null
  if (of === 'table') { const one = box.one('table', item); return one ? { name: one.name, icon: one.icon, module } : null }
  if (of === 'doc') { const one = box.one('doc', item); return one ? { name: one.title || module?.label || '', icon: one.icon, module } : null }
  if (of === 'screen') { const one = box.one('screen', item); return one ? { name: one.name, icon: one.icon, module } : null }
  if (of === 'panel') { const one = box.one('panel', item); return one ? { name: one.name, module } : null }
  if (of === 'room') { const one = box.one('room', item); return one ? { name: roomName(one, box.me, new Map(box.all('person').map((who) => [who.id, who]))), module } : null }
  return { name: itemName(box)(of, item) || module?.label || '', module }
}
