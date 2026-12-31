// origin: siso build. The places of a workspace by the part of the business they belong to, for the menus that show all of them.
import type { NotchPlace } from './notch-frame.tsx'

/** The places of each part together, in the order the parts first come. */
export const inParts = (places: NotchPlace[]): [string, NotchPlace[]][] => { const all = new Map<string, NotchPlace[]>(); for (const one of places) { const part = one.part ?? ''; all.set(part, [...all.get(part) ?? [], one]) } return [...all] }
