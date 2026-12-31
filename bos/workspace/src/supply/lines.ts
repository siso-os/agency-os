// origin: a partner's supplier page, taken over as code. What suppliers say of their own codes, before anything is matched with ours. Alone in its file: the rules
// for selling ask only this, and Home asks those rules, so its first page does not fetch what reads and matches whole lists.
import type { Supply, SupplyLine } from '../base/model.ts'

const DAY = 86_400_000
/** So long ago that what it says about stock is to be asked again. */
export const isOld = (one: Pick<Supply, 'days' | 'read' | 'off'>, now: number): boolean => !one.off && one.days !== undefined && one.read !== undefined && now - one.read > one.days * DAY
/** Has it, has none, or does not say. */
export const hasIt = (line: SupplyLine): boolean | undefined => (line.left !== undefined ? line.left > 0 : line.has)
/** One code of one supplier, as their lists say it. `lists`: where it stands, the one that counts first. */
export interface Said { code: string; line: SupplyLine; lists: Supply[]; currency: string; old: boolean; here?: boolean }

/** What each supplier says of each code. Two lists of one supplier are read together: how many comes from the one that counts, a price from whichever says one. */
export function linesOf(lists: readonly Supply[], now: number): Said[] {
  const by = new Map<string, Supply[]>(), at = new Map<string, Map<string, SupplyLine>>()
  for (const list of [...lists].filter((one) => !one.off).sort((a, z) => Number(!!a.prices) - Number(!!z.prices) || (z.read ?? 0) - (a.read ?? 0))) { const lines = new Map<string, SupplyLine>(); at.set(list.id, lines); for (const one of list.lines) { lines.set(one.code, one); const had = by.get(one.code); if (had) had.push(list); else by.set(one.code, [list]) } }
  return [...by].map(([code, from]) => {
    const all = from.map((list) => ({ list, line: at.get(list.id)!.get(code)! })), first = all[0]!, priced = all.find((one) => one.line.price !== undefined) ?? first, line: SupplyLine = { ...Object.assign({}, ...[...all].reverse().map((one) => one.line)) as SupplyLine }
    for (const part of ['left', 'has', 'said'] as const) { const said = first.list.prices ? undefined : first.line[part]; if (said === undefined) delete line[part]; else Object.assign(line, { [part]: said }) }
    if (priced.line.price !== undefined) line.price = priced.line.price
    if (first.line.seenAt === undefined) delete line.seenAt
    const old = isOld(first.line.seenAt !== undefined ? { ...first.list, read: first.line.seenAt } : first.list, now), has = hasIt(line)
    return { code, line, lists: from, currency: priced.list.currency, old, ...(has === undefined ? {} : { here: has }) }
  })
}
