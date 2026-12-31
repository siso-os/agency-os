// origin: siso build. What the slips of the store come to, each kind in one figure: what went out without a sale, how much of what was counted was right,
// and what is under way from one store to another. Only what was done counts; a draft moved nothing. No page in here.
import type { StoreSlip } from '../base/model.ts'
import { round3 } from '../stock/lots.ts'
import { offIn } from './slips.ts'

const piecesOf = (slip: StoreSlip) => slip.lines.reduce((n, line) => n + line.n, 0), first = (some: StoreSlip[]) => some.reduce<number | undefined>((at, slip) => Math.min(at ?? Infinity, slip.at), undefined)
export interface Gone { pieces: number; by: Record<NonNullable<StoreSlip['why']>, number>; since?: number }
export function goneIn(slips: StoreSlip[]): Gone {
  const some = slips.filter((one) => one.do === 'out' && one.state === 'done'), by: Gone['by'] = { back: 0, waste: 0, own: 0 }, since = first(some)
  for (const one of some) by[one.why ?? 'waste'] = round3(by[one.why ?? 'waste'] + piecesOf(one))
  return { pieces: round3(by.back + by.waste + by.own), by, ...(since === undefined ? {} : { since }) }
}
/** A line that was counted and is as it should be, one where more was found, one where some was missing. */
export interface Counted { lines: number; right: number; more: number; less: number; since?: number }
export function countedIn(slips: StoreSlip[]): Counted {
  const some = slips.filter((one) => one.do === 'count' && one.state === 'done'), off = some.flatMap(offIn), lines = some.reduce((n, one) => n + one.lines.length, 0), since = first(some)
  return { lines, right: lines - off.length, more: off.filter((line) => line.n > (line.was ?? 0)).length, less: off.filter((line) => line.n < (line.was ?? 0)).length, ...(since === undefined ? {} : { since }) }
}
/** `way`: under way now. `into`: what arrived, by the store it went to, the most first. */
export interface Carried { way: number; loads: number; pieces: number; into: { store: string; n: number }[]; since?: number }
export function carriedIn(slips: StoreSlip[]): Carried {
  const some = slips.filter((one) => one.do === 'carry'), there = some.filter((one) => one.state === 'done'), at = new Map<string, number>(), since = first(there)
  for (const one of there) at.set(one.to ?? '', round3((at.get(one.to ?? '') ?? 0) + piecesOf(one)))
  return { way: round3(some.filter((one) => one.state === 'sent').reduce((n, one) => n + piecesOf(one), 0)), loads: there.length, pieces: round3(there.reduce((n, one) => n + piecesOf(one), 0)), into: [...at].map(([store, n]) => ({ store, n })).sort((a, z) => z.n - a.n), ...(since === undefined ? {} : { since }) }
}
