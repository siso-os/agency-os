// origin: siso build. A look somebody tries on: it lies over the house on this screen and nowhere else. Every page, the frame and the
// logo wear it, nobody else sees it, and nothing is kept until they say so.
import type { House } from './model.ts'

/** What of a house may be tried on: how it looks, never what it knows. */
export type Tried = Partial<Pick<House, 'look' | 'second' | 'letters' | 'frame' | 'icons' | 'corners' | 'spacing' | 'sheet' | 'glow' | 'side' | 'logo' | 'ground' | 'groundChosen'>>
let now: { on: object; part: Tried } | null = null
const ears = new Set<() => void>(), laid = new WeakMap<House, { part: Tried; house: House }>()

/** What is tried on in this box, if anything is. */
export const triedOn = (box: object): Tried | undefined => (now?.on === box ? now.part : undefined)
/** Tries a part on in this box, in place of what was tried before; nothing takes it off. */
export function tryOn(box: object, part: Tried | null): void { now = part && { on: box, part }; for (const ear of [...ears]) ear() }
export const hearTried = (ear: () => void) => { ears.add(ear); return () => { ears.delete(ear) } }
/** The house as it looks here: the same one as long as neither it nor what is tried on has changed. */
export function dressed(house: House, part: Tried | undefined): House {
  if (!part || !house) return house
  let had = laid.get(house); if (had?.part !== part) laid.set(house, had = { part, house: { ...house, ...part } })
  return had!.house
}
