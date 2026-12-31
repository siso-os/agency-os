// origin: siso build. What a page that is gone had not sent, for each open box: `left.tsx` draws it, `os.tsx` says it once the box is open.
import type { Box } from '../base/box.ts'
import type { Left, Unsent } from './kept.ts'

const kept = new WeakMap<Box, Unsent>(), hears = new Set<() => void>(), NONE: Left = { back: 0, moved: [], refused: [] }
const tell = () => { for (const run of hears) run() }
/** Said once the box is open (`os.tsx`). */
export function setUnsent(box: Box, one: Unsent | undefined) { if (!one) return; kept.set(box, one); one.hear(tell); tell() }
export const unsentOf = (box: Box): Unsent | undefined => kept.get(box)
export const leftNow = (box: Box): Left => kept.get(box)?.now() ?? NONE
export const hearLeft = (run: () => void) => { hears.add(run); return () => { hears.delete(run) } }
