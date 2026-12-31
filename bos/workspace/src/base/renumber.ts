// origin: siso build. The source says a number is taken and which one is free: the new paper takes that one everywhere it stands on this page, and nobody is asked.
import type { Change, Kind, Kinds, TakenNumber } from './model.ts'

/** `step` is the one that was turned down. Every edit of those papers in `edits` gets the free number, so what was typed after it and what undo knows still fit. Gives the papers as they stand now. */
export function renumber(taken: readonly TakenNumber[], step: readonly Change[], edits: Iterable<Change>, held: <K extends Kind>(of: K, id: string) => Kinds[K] | undefined): { of: Kind; item: string; now: Kinds[Kind] }[] {
  const next = new Map(taken.map((one) => [`${one.of}/${one.item}`, one.number])), had = new Map<string, string>()
  for (const { of, item, now } of step) { const to = next.get(`${of}/${item}`), was = (now as { number?: string } | null)?.number; if (to && was && was !== to) had.set(was, to) }
  // Goods that left for it say its number in words.
  const said = <T>(of: Kind, one: T): T => (one && (of === 'trip' || of === 'row') ? JSON.parse(JSON.stringify(one), (key, value: unknown) => { if (key !== 'why' || typeof value !== 'string') return value; for (const [was, to] of had) if (value.endsWith(` ${was}`)) return value.slice(0, -was.length) + to; return value }) as T : one)
  const goes = new Set(step), out = new Map<string, { of: Kind; item: string; now: Kinds[Kind] }>(), turn = (one: Change, side: 'was' | 'now') => { const to = next.get(`${one.of}/${one.item}`), item = one[side] as { number?: string } | null; if (to && item?.number !== undefined && had.has(item.number)) one[side] = { ...item, number: to } as unknown as Kinds[Kind]; else if (goes.has(one)) one[side] = said(one.of, one[side]) }
  for (const one of new Set(edits)) { turn(one, 'was'); turn(one, 'now') }
  for (const { of, item } of step) { const here = held(of, item) as { number?: string } | undefined, to = next.get(`${of}/${item}`); if (!here) continue; if (to && here.number !== undefined && had.has(here.number)) out.set(`${of}/${item}`, { of, item, now: { ...here, number: to } as unknown as Kinds[Kind] }); else if (of === 'trip' || of === 'row') out.set(`${of}/${item}`, { of, item, now: said(of, here) as unknown as Kinds[Kind] }) }
  return [...out.values()]
}
