// origin: a partner's matching engine, taken over as code. Which of our things a supplier's code is, as people said it. Every yes and no stays, in order; how it
// stands is read from them, and so is what a supplier once got wrong. What nobody said yet is worked out (`work.ts`) and never kept.
import type { Box } from '../base/box.ts'
import { newId, type Pair, type PairStep } from '../base/model.ts'
import type { Chip } from './match/score.ts'

/** One for each code of a supplier, so two people who say it at the same moment write in one place. */
export const pairId = (seller: string, code: string) => `pair ${seller} ${code.trim().toUpperCase()}`
export interface Held { row: string; how: NonNullable<PairStep['how']>; score?: number; by: string; at: number; /** Somebody looked at it again and it is right. */ kept: boolean; /** When they did. */ keptAt?: number; stepId?: string; batch?: string; /** Carried over awaiting human approval under Doubt. */ waiting?: true }
export interface Stands { held?: Held; /** What it was said not to be. */ not: Set<string> }
export function standsAt(pair: Pick<Pair, 'steps'> | undefined): Stands {
  let held: Held | undefined; const not = new Set<string>()
  const undone = new Set(pair?.steps.flatMap(step => step.undoes ? [step.undoes] : []))
  for (const { id, to, row, how = 'hand', score, by, at, batch, undoes, waiting } of pair?.steps ?? []) {
    if (undoes || undone.has(id)) continue
    if (to === 'held') { held = { row, how, ...(score === undefined ? {} : { score }), by, at, kept: false, stepId: id, ...(batch ? { batch } : {}), ...(waiting ? { waiting: true } : {}) }; not.delete(row) } else if (to === 'kept') { if (held?.row === row) { const { waiting: _w, ...rest } = held; held = { ...rest, kept: true, keptAt: at } } } else { if (held?.row === row) held = undefined; if (to === 'refused') not.add(row) }
  }
  return { ...(held ? { held } : {}), not }
}
/** What was wrong each time, by the family of the thing: the same supplier is held to it for that family. */
export function taughtBy(pairs: readonly Pair[], family: (row: string) => string): Map<string, Set<Chip>> {
  const out = new Map<string, Set<Chip>>()
  for (const pair of pairs) for (const { to, row, why } of pair.steps) if (to === 'refused' && why?.length) { const key = family(row), had = out.get(key) ?? new Set<Chip>(); for (const one of why) had.add(one); out.set(key, had) }
  return out
}

export type Said = Pick<PairStep, 'to' | 'row' | 'how' | 'score' | 'why' | 'batch' | 'note' | 'undoes'>
export interface Code { seller: string; code: string }
/** One more word about a code, written after the ones before. */
export function sayOf(box: Box, { seller, code }: Code, said: Said): Pair {
  const id = pairId(seller, code), had = box.one('pair', id), at = Date.now(), step: PairStep = { id: newId(), by: box.me, at, ...said }
  return box.put('pair', had ? { ...had, steps: [...had.steps, step], at } : { id, seller, code, steps: [step], by: box.me, at })
}
export interface Take extends Code { row: string; how?: PairStep['how']; score?: number }
/** These codes are these things, in one step of undo. One thing has one code at a supplier: where another one has it, that is told and nothing is
 *  done, unless somebody said to give it to this one instead. */
export function take(box: Box, all: readonly Take[], replace = false): { done: Take[]; held: { take: Take; by: string }[] } {
  const batch = all.length > 1 ? newId() : undefined
  const sellers = new Set(all.map((one) => one.seller)), has = new Map<string, Pair>(), done: Take[] = [], held: { take: Take; by: string }[] = []
  for (const pair of box.all('pair')) { const row = sellers.has(pair.seller) ? standsAt(pair).held?.row : undefined; if (row) has.set(`${pair.seller} ${row}`, pair) }
  box.together(() => {
    for (const one of all) {
      const key = `${one.seller} ${one.row}`, other = has.get(key); if (!box.one('row', one.row)) continue
      if (other && other.code !== one.code) { if (!replace) { held.push({ take: one, by: other.code }); continue } sayOf(box, other, { batch, to: 'off', row: one.row }) }
      if (other?.code === one.code) { done.push(one); continue }
      has.set(key, sayOf(box, one, { batch, to: 'held', row: one.row, how: one.how ?? 'hand', ...(one.score === undefined ? {} : { score: one.score }) })); done.push(one)
    }
  })
  return { done, held }
}
/** It is not that thing. What was wrong is learnt for this supplier. */
export const refuse = (box: Box, code: Code, row: string, why: readonly Chip[] = []) => sayOf(box, code, { to: 'refused', row, ...(why.length ? { why: [...why] } : {}) })
/** Taken off again, without a word on whether it was wrong. */
export const letGo = (box: Box, code: Code, row: string) => sayOf(box, code, { to: 'off', row })
/** Looked at again, and it is right. */
export const keep = (box: Box, code: Code, row: string) => sayOf(box, code, { to: 'kept', row })
