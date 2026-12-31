// origin: siso build. From a thing to what an agent did to it. Small, because every page of a thing asks it.
import type { Box } from '../base/box.ts'
import type { Deed, Kind } from '../base/model.ts'

/** The last act that changed this thing; its job stands on it, where it was part of one. */
export function changedBy(box: Pick<Box, 'all'>, of: Kind, id: string): Deed | undefined {
  let last: Deed | undefined
  for (const one of box.all('deed')) if (one.state === 'done' && (!last || one.at > last.at) && one.changes.some((each) => each.of === of && each.item === id)) last = one
  return last
}
