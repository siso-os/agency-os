// origin: a partner's search for the heading of a sheet (a column of days or amounts decides it), written anew. Which line of a sheet has the names of its
// columns, when titles, banners over some of them and lines about the report come first. Pure.
import { fold } from '../base/fold.ts'

export const LOOKED = 30, filled = (line: string[]) => line.filter((one) => one.trim()).length
const UNDER = 8
/** A row of names stands right over days or amounts: such a column says where it is, however many titles, banners and lines about the report come first. */
export function headIn(cells: string[][], isTyped: (words: string) => boolean): number | undefined {
  let best: { n: number; typed: number; wide: number } | undefined
  for (const [n, line] of cells.slice(0, LOOKED).entries()) {
    const said = line.map((one) => one.trim()), names = said.filter(Boolean), under = cells.slice(n + 1, n + 1 + UNDER); if (names.length < 2 || !under.length || new Set(names.map(fold)).size < names.length * .8 || names.some((one) => isTyped(one) || one.includes('@'))) continue
    const usual = under.map(filled).sort((a, z) => a - z)[Math.floor(under.length / 2)]!; if (names.length < usual * .6) continue
    // Over a banner's words the next thing down is a name, not an amount.
    const typed = said.flatMap((one, k) => { const below = one ? under.map((each) => each[k]?.trim() ?? '').filter(Boolean) : []; return below.length && isTyped(below[0]!) && below.filter(isTyped).length >= below.length * .6 ? [k] : [] })
    if (!typed.length || cells.slice(0, n).some((each) => filled(each) >= names.length * .6 && typed.filter((k) => isTyped(each[k]?.trim() ?? '')).length >= typed.length * .6)) continue
    if (!best || typed.length > best.typed || (typed.length === best.typed && names.length > best.wide)) best = { n, typed: typed.length, wide: names.length }
  }
  return best?.n
}
