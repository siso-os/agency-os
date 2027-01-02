// origin: a partner's supplier page (the assistant that parts wrong matches), taken over as rules and written anew. Parting a match on somebody's word: which code, which
// thing of ours it is on now, and why. A code that is on something else by now, or that a barcode or the maker's own code proves, is left as it is and named.
import type { Box } from '../base/box.ts'
import type { Pair } from '../base/model.ts'
import { knowsNoSuppliers, limitsOf, noSupplierPrices } from '../roles/api.ts'
import type { Chip } from './match/score.ts'
import { sayOf, standsAt } from './pairs.ts'
import { offered, withPrices, workOf, type Their, type Work } from './work.ts'

export const MOST_PARTS = 50
export type LeftWhy = 'unmatched' | 'other' | 'several' | 'sure' | 'twice'
export interface PartAsk { code: string; /** Which of our things it is on now. */ row: string; /** The supplier, where two have the same code. */ seller?: string; why: string; what?: readonly Chip[] }
export interface PartLeft { ask: PartAsk; why: LeftWhy; /** What it is on instead. */ on?: string }
export interface Parted { done: { ask: PartAsk; pair: Pair }[]; left: PartLeft[]; /** Our things that no supplier has any more. */ bare: string[]; /** Those whose best offer went with it. Only for who may see what suppliers ask. */ price: string[] }

const same = (a: string, z: string) => a.trim().toUpperCase() === z.trim().toUpperCase()
/** Whoever may not know who supplies what does not get to ask either. */
export const knowsSuppliers = (box: Box): boolean => { const me = box.one('person', box.me); return !!me && !knowsNoSuppliers(box, me) }
/** The work as whoever asks may see it: a price that moved is a reason only for who may see prices. */
export function workFor(box: Box, now: number): Work { const work = workOf(box, now); return noSupplierPrices(box, limitsOf(box, box.one('person', box.me))) ? work : withPrices(work) }
/** The same bar code, by a brand that does not differ, or the maker's own code with nothing else that differs: the same thing, whatever it is called. */
export function provenBy(one: Their | undefined): boolean {
  if (!one) return false
  const differs = one.points.filter((point) => point.is === 'differs' && point.of !== 'barcode'), same = (of: 'barcode' | 'model') => one.points.some((point) => point.of === of && point.is === 'same')
  return (same('barcode') && !differs.some((point) => point.of === 'brand')) || (same('model') && !differs.length)
}

export function partMatches(box: Box, asks: readonly PartAsk[], now = Date.now()): Parted {
  const work = workFor(box, now), out: Parted = { done: [], left: [], bare: [], price: [] }, seen = new Set<string>(), best = new Map<string, string>()
  const held = new Map<string, { pair: Pair; row: string }[]>()
  for (const pair of box.all('pair')) { const row = standsAt(pair).held?.row; if (row) { const key = pair.code.trim().toUpperCase(); held.set(key, [...held.get(key) ?? [], { pair, row }]) } }
  const cheapest = (row: string) => (work.byRow.get(row) ?? []).filter((one) => offered(one) && !one.old && one.line.price).sort((a, z) => a.line.price! - z.line.price!)[0]
  const seesPrices = !noSupplierPrices(box, limitsOf(box, box.one('person', box.me)))
  box.together(() => {
    for (const ask of asks) {
      const all = (held.get(ask.code.trim().toUpperCase()) ?? []).filter((one) => !ask.seller || one.pair.seller === ask.seller), here = all.filter((one) => one.row === ask.row), no = (why: LeftWhy, on?: string) => { out.left.push({ ask, why, ...(on ? { on } : {}) }) }
      if (!here.length) { no(all.length ? 'other' : 'unmatched', all[0]?.row); continue }
      if (here.length > 1) { no('several'); continue }
      const { pair } = here[0]!; if (seen.has(pair.id)) { no('twice'); continue }
      seen.add(pair.id)
      const their = work.theirs.find((one) => one.seller === pair.seller && same(one.code, pair.code)); if (provenBy(their)) { no('sure'); continue }
      if (seesPrices && !best.has(ask.row)) best.set(ask.row, cheapest(ask.row)?.code ?? '')
      out.done.push({ ask, pair: sayOf(box, pair, { to: 'refused', row: ask.row, ...(ask.what?.length ? { why: [...new Set(ask.what)] } : {}), note: ask.why.trim().slice(0, 300) }) })
    }
  })
  const still = new Set(box.all('pair').flatMap((one) => standsAt(one).held?.row ?? []))
  for (const row of new Set(out.done.map((one) => one.ask.row))) if (!still.has(row)) out.bare.push(row); else if (out.done.some((one) => one.ask.row === row && best.get(row) && same(best.get(row)!, one.pair.code))) out.price.push(row)
  return out
}
