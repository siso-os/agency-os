import { back, type Box } from '../base/box.ts'
import { onto, stands } from '../base/merge.ts'
import type { Change } from '../base/model.ts'

/** Check the entire inverse before starting it. A repeating task creates and then patches the same row. */
export function canUndo(box: Box, step: Change[]) {
  const current = new Map<string, unknown>()
  for (const change of back(step)) {
    const key = change.of + '/' + change.item
    const here = current.has(key) ? current.get(key) : box.one(change.of, change.item) ?? null
    if (!stands(change.now, change.was, here)) return false
    current.set(key, onto(change.was, change.now, here))
  }
  return true
}
