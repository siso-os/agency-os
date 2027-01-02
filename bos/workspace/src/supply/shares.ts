// origin: a partner's rule for colours parted from one product, told again for the box. One line of a supplier that lists several colours names one price for all
// of them, and its figure is for all of them together. So every colour reads its price, none of them knows how many of it there are, and "none" is none of any.
// A colour with a code of its own at a supplier answers from that. Nothing of it is kept but which product a colour came from. Pure.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { SupplyLine } from '../base/model.ts'
import { homeOf } from '../stock/door.ts'
import { coloursOf, oneColour } from './match/colours.ts'

type Here = Pick<Box, 'all' | 'one'>
type Line = Pick<SupplyLine, 'name' | 'colour'>
/** The colours a line lists, folded, and whether its own column names one and no more: read once for each line, for every page asks. */
const read = new WeakMap<Line, { colours: readonly string[]; single: boolean }>()
function colourOfLine(line: Line) {
  let had = read.get(line)
  if (!had) read.set(line, had = { colours: coloursOf(line.name, line.colour)?.colours.map(fold) ?? [], single: !!oneColour(line.colour) })
  return had
}
/** Ours is one colour, and their line lists several. */
export function oneOfSeveral(here: Pick<Here, 'one'>, id: string, line: Line): boolean {
  const row = here.one('row', id), table = row && here.one('table', row.table), own = (table?.sell?.options ?? []).flatMap((at) => { const field = table!.fields.find((one) => one.id === at), value = row!.values[at]; return value ? [fold(String(field?.options?.find((one) => one.id === value)?.label ?? value))] : [] })
  return own.length > 0 && colourOfLine(line).colours.some((one) => own.includes(one))
}
/** Who else reads a line that is matched to `holder`. `several`: it speaks of more colours than one, so it cannot say how many of any. */
export type Shares = (holder: string, line: Line) => { others: readonly string[]; several: boolean }
/** `held`: every product with a match of its own. */
export function sharesOf(here: Here, held: ReadonlySet<string>): Shares {
  const from = new Map<string, string>(), kin = new Map<string, string[]>()
  for (const row of here.all('row')) {
    if (!row.colourOf || row.bin || row.joined) continue
    let at = homeOf(here, row.colourOf)
    // A colour parted from a colour: up to the first that has a line.
    for (let n = 0, next = here.one('row', at)?.colourOf; next && !held.has(at) && n < 20; n += 1, next = here.one('row', at)?.colourOf) at = homeOf(here, next)
    from.set(row.id, at); const had = kin.get(at); if (had) had.push(row.id); else kin.set(at, [row.id])
  }
  return (holder, line) => {
    const listed = oneOfSeveral(here, holder, line)
    let others = kin.get(holder)?.filter((id) => !held.has(id)) ?? []
    // Its own column says one colour: that line is the holder's alone.
    if (others.length && colourOfLine(line).single) others = []
    // The one they came from is no longer ours to sell, and its line was matched to one of them.
    const root = listed ? from.get(holder) : undefined
    if (root) others = [...new Set([...others, ...[root, ...kin.get(root) ?? []].filter((id) => id !== holder && !held.has(id) && !here.one('row', id)?.bin && oneOfSeveral(here, id, line))])]
    return { others, several: listed || others.length > 0 }
  }
}
