// The drawn marks of the blocks, fetched once and after the first page (marked.tsx).
type Marks = typeof import('@siso-blocks/bos/marks')
let drawn: Marks | undefined, asked = false
const heard = new Set<() => void>()
export const drawnMarks = () => drawn
export function onMarks(tell: () => void) {
  heard.add(tell)
  if (!asked) { asked = true; import('@siso-blocks/bos/marks').then((all) => { drawn = all; for (const one of heard) one() }, () => { asked = false }) }
  return () => { heard.delete(tell) }
}
