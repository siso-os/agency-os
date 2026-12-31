// origin: a partner's supplier page (the queue its nightly run leaves), taken over as rules and written anew. What the night prepared for the morning: after a list was read by itself,
// the codes that look like something of ours since, the matches that look wrong since, and the lines that are new. It is a list of what to look at: nothing in it has changed
// a match or a price. One that is no longer so closes by itself. Only where the house has said so are proven matches taken in the night, and never a price.
import type { Box } from '../base/box.ts'
import type { Night } from '../base/model.ts'
import { applyMatchChanges, planExactApprove } from './bulk.ts'
import type { NightItem } from './kinds.ts'
import { workOf, type Their, type Work } from './work.ts'

export const nightId = (seller: string) => `night ${seller}`
const MOST = 2000
type State = Pick<NightItem, 'what' | 'row'> & { key: string }

/** What there is to say about a code now. Nothing: it is settled, or nobody has it. */
function stateOf(one: Their): State | undefined {
  if (one.heap === 'doubt') return { what: 'doubt', row: one.held!.row, key: `doubt ${one.held!.row} ${(one.doubts ?? []).map((each) => each.of).sort().join()}` }
  if ((one.heap === 'sure' || one.heap === 'look') && one.found) return { what: 'match', row: one.found.row, key: `match ${one.found.row}` }
  return one.heap === 'none' && one.here !== false ? { what: 'new', key: 'new' } : undefined
}
/** Without prices: whoever may not see what things cost reads the same night, and a price that moved has its own list. */
const statesOf = (box: Box, seller: string, now: number) => new Map(workOf(box, now).theirs.flatMap((one): [string, State][] => { const state = one.seller === seller ? stateOf(one) : undefined; return state ? [[one.code, state]] : [] }))

/** Looks at one supplier's codes before their list is read, and again after: what is different is what waits in the morning. */
export function nightOf(box: Box, seller: string, now: number): () => Night | undefined {
  const known = box.all('supply').some((one) => one.seller === seller && !one.off && one.lines.length > 0), before = known ? statesOf(box, seller, now) : undefined
  return () => {
    // The first list of a supplier is all new: whoever brought it in goes through it, not a morning.
    if (!before) return
    let took: Night['took']
    if (box.one('house', 'house')?.nightMatches) { const { changes, result } = planExactApprove(box, 'server', { seller }, now); if (result.batch && changes.length) { applyMatchChanges(box, changes); took = { batch: result.batch, n: result.approved, at: now } } }
    const after = statesOf(box, seller, now), had = box.one('night', nightId(seller)), items: NightItem[] = [], was = new Map(had?.items.map((one) => [one.code, one]))
    for (const [code, { key, ...state }] of after) {
      const old = was.get(code), news = before.get(code)?.key !== key
      if (news) items.push({ code, ...state, at: now }); else if (old && old.what === state.what && old.row === state.row) items.push(old)
    }
    const there = new Map(items.map((one) => [one.code, one])), later = Object.fromEntries(Object.entries(had?.later ?? {}).filter(([code, { at }]) => (there.get(code)?.at ?? Infinity) <= at))
    if (!had && !items.length && !took) return
    const { took: last, later: _later, ...rest } = had ?? { id: nightId(seller), seller, by: 'server', at: now, items: [] }
    return box.put('night', { ...rest, at: now, items: items.slice(-MOST), ...(Object.keys(later).length ? { later } : {}), ...(took ?? last ? { took: took ?? last! } : {}) })
  }
}

/** The codes of the night that are still so, as whoever looks may see them. `later`: those somebody put aside. */
export function nightCodes(nights: readonly Night[], work: Work, later = false): Their[] {
  return nights.flatMap((night) => night.items.flatMap((item) => {
    const one = work.byKey.get(`${night.seller}/${item.code}`), state = one && stateOf(one)
    return state && state.what === item.what && state.row === item.row && !!night.later?.[item.code] === later ? [one] : []
  }))
}
/** Put aside for another day, or taken up again. */
export function putAside(box: Box, all: readonly Their[], aside: boolean): number {
  let n = 0
  box.together(() => { for (const seller of new Set(all.map((one) => one.seller))) {
    const night = box.one('night', nightId(seller)); if (!night) continue
    const later = { ...night.later }; for (const one of all) if (one.seller === seller && night.items.some((item) => item.code === one.code) && !!later[one.code] !== aside) { n += 1; if (aside) later[one.code] = { by: box.me, at: Date.now() }; else delete later[one.code] }
    const { later: _later, ...rest } = night; box.put('night', { ...rest, ...(Object.keys(later).length ? { later } : {}) })
  } })
  return n
}
/** Proven matches the last night took by itself, while they can still be put back. */
export const tookStill = (box: Box, nights: readonly Night[], now: number) => nights.flatMap(({ took }) => (took && now < took.at + 7 * 86_400_000 && box.all('pair').some((one) => one.steps.at(-1)?.batch === took.batch) ? [took] : []))
