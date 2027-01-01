// origin: a partner's matching engine, taken over as code. Which of our things a supplier's line is: the codes first, then the names, looked for among those
// that share a word, a code or how a code begins. And one code of theirs for one thing of ours, within one supplier: where two want the same one, the better
// keeps it and is only a look, for one of the two is wrong.
import { gtin, lettersOnly, plain } from './codes.ts'
import { familyOf, score, type Chip, type Heap, type How, type Point, type Reason, type Verdict } from './score.ts'
import { letters, sideOf, spellings, type Cells, type Known, type Side } from './side.ts'

/** One of our things, as a table keeps it. */
export interface Ours extends Cells { id: string; codes: readonly string[] }
/** One line of a supplier's list. */
export interface Theirs extends Cells { code: string }
export interface Index { known: Known; brandless: boolean; things: Map<string, Ours>; sides: Map<string, Side>; bars: Map<string, string[]>; codes: Map<string, Set<string>>; models: Map<string, Set<string>>; words: Map<string, string[]>; begins: Map<string, Set<string>>; families: Map<string, string> }
export interface Match { row: string; how: How; score: number; heap: Heap; reason: Reason; points: Point[] }

const add = <V,>(map: Map<string, Set<V>>, key: string, value: V) => { const had = map.get(key); if (had) had.add(value); else map.set(key, new Set([value])) }
const push = (map: Map<string, string[]>, key: string, value: string) => { const had = map.get(key); if (had) { if (had.at(-1) !== value) had.push(value) } else map.set(key, [value]) }
/** `others`: brands on suppliers' lists. One we do not carry is told apart by its name being there. */
export function knownOf(things: readonly Ours[], others: Iterable<string> = [], { groups = [], viet = false }: { groups?: readonly string[]; viet?: boolean } = {}): Known {
  const brands = new Map<string, string>(), out = new Map<string, string>(), codes = new Map<string, Set<string>>()
  for (const { brand } of things) if (brand) for (const one of spellings(brand)) if (!brands.has(one)) brands.set(one, letters(brand))
  for (const brand of others) for (const one of spellings(brand)) if (!brands.has(one) && /\p{L}{2}/u.test(one)) out.set(one, letters(brand))
  for (const { brand, models } of things) if (brand) for (const model of models ?? []) { const code = lettersOnly(model); if (code) add(codes, letters(brand), code) }
  return { brands, others: out, letters: codes, groups: new Map(groups.map((one) => [letters(one), one])), viet }
}
const addThing = (
  index: Index,
  thing: Ours,
  addSet: (map: Map<string, Set<string>>, key: string, value: string) => void = add,
  pushList: (map: Map<string, string[]>, key: string, value: string) => void = push,
) => {
  const side = sideOf(index.known, { ...thing, barcode: thing.barcode ?? thing.codes.find((one) => gtin(one)) }), { id } = thing
  index.things.set(id, thing); index.sides.set(id, side); index.families.set(id, familyOf(id, side.brand?.key, thing.models ?? []))
  if (side.gtin) pushList(index.bars, side.gtin, id)
  for (const one of [...thing.codes, ...(thing.models ?? [])]) { const code = plain(one); if (code.length > 2) addSet(index.codes, code, id) }
  for (const one of thing.models ?? []) { const code = plain(one); if (code.length > 2) addSet(index.models, code, id) }
  for (const one of `${side.words} ${side.other ?? ''}`.split(' ')) if (one.length > 2) pushList(index.words, one, id)
  for (const code of side.codes) { addSet(index.codes, code, id); if (code.length > 4) addSet(index.begins, code.slice(0, 5), id) }
}
export function indexOf(things: readonly Ours[], known: Known): Index {
  const index: Index = { known, brandless: !known.brands.size, things: new Map(), sides: new Map(), bars: new Map(), codes: new Map(), models: new Map(), words: new Map(), begins: new Map(), families: new Map() }
  for (const thing of things) addThing(index, thing)
  return index
}
/** True when adding `added` leaves `known` (and every supplier line's `Side`) identical to rebuilding `knownOf` from scratch. */
export function sameKnownForAdded(known: Known, added: readonly Ours[]): boolean {
  for (const { brand, group, models } of added) {
    if (brand) {
      if (!known.brands.size) return false
      for (const one of spellings(brand)) if (!known.brands.has(one)) return false
      const key = letters(brand), had = known.letters.get(key)
      for (const model of models ?? []) {
        const code = lettersOnly(model)
        if (code && !had?.has(code)) return false
      }
    }
    if (group && !known.groups.has(letters(group))) return false
  }
  return true
}
/** Incrementally return a new `Index` with `added` inserted without re-indexing existing products or mutating `prev`. */
export function extendIndex(prev: Index, added: readonly Ours[]): Index {
  const index: Index = {
    known: prev.known, brandless: prev.brandless,
    things: new Map(prev.things), sides: new Map(prev.sides),
    bars: new Map(prev.bars), codes: new Map(prev.codes),
    models: new Map(prev.models), words: new Map(prev.words),
    begins: new Map(prev.begins), families: new Map(prev.families),
  }
  const clonedSets = new WeakMap<Map<string, Set<string>>, Set<string>>()
  const clonedArrs = new WeakMap<Map<string, string[]>, Set<string>>()
  const addSet = (map: Map<string, Set<string>>, key: string, value: string) => {
    let seen = clonedSets.get(map); if (!seen) clonedSets.set(map, seen = new Set())
    let had = map.get(key)
    if (!had) map.set(key, new Set([value]))
    else if (seen.has(key)) had.add(value)
    else { seen.add(key); const copy = new Set(had); copy.add(value); map.set(key, copy) }
  }
  const pushList = (map: Map<string, string[]>, key: string, value: string) => {
    let seen = clonedArrs.get(map); if (!seen) clonedArrs.set(map, seen = new Set())
    const had = map.get(key)
    if (!had) map.set(key, [value])
    else if (had.at(-1) === value) return
    else if (seen.has(key)) had.push(value)
    else { seen.add(key); map.set(key, [...had, value]) }
  }
  for (const thing of added) addThing(index, thing, addSet, pushList)
  return index
}
/** What this supplier's refusals taught, for the family of one thing. */
export type Taught = ReadonlyMap<string, ReadonlySet<Chip>>
export interface Asked { /** Things this supplier's other codes have, and those somebody said this line is not. */ not?: ReadonlySet<string>; taught?: Taught; /** Whose list it is. */ seller?: string }

export const judgeOf = (index: Index, line: Side, id: string, taught?: Taught, quick = false): Verdict => score(line, index.sides.get(id)!, { taught: taught?.get(index.families.get(id) ?? id), brandless: index.brandless, quick })
/** At most so many are held beside one line: the rarest of its words choose them. */
const MOST = 300
export const byCodes = (index: Index, line: Side): Set<string> => new Set([...line.codes].flatMap((code) => [...(index.codes.get(code) ?? []), ...(code.length > 4 ? index.begins.get(code.slice(0, 5)) ?? [] : [])]))
export function nearOnes(index: Index, line: Side): string[] {
  const out = byCodes(index, line)
  if (index.brandless || line.brand?.ours) for (const ids of [...new Set(`${line.words} ${line.other ?? ''}`.split(' '))].flatMap((word) => { const ids = index.words.get(word); return ids ? [ids] : [] }).sort((a, z) => a.length - z.length)) {
    for (const id of ids) { if (out.size >= MOST) return [...out]; if (index.brandless || index.sides.get(id)!.brand?.key === line.brand!.key) out.add(id) }
  }
  return [...out]
}
const only = (found: Iterable<string> | undefined): string | undefined => { const all = [...(found ?? [])]; return all.length === 1 ? all[0] : undefined }
/** The one thing a line is, or none. */
export function find(index: Index, theirs: Theirs, line: Side, { not, taught }: Asked = {}): Match | undefined {
  const as = (row: string, verdict: Verdict): Match | undefined => (verdict.heap === 'none' ? undefined : { row, how: verdict.how!, score: verdict.score, heap: verdict.heap, reason: verdict.reason, points: verdict.points })
  const bars = line.gtin ? only(index.bars.get(line.gtin)) : undefined
  // The bars name exactly this one. Where it is taken there is no other to offer.
  if (bars) { const found = as(bars, judgeOf(index, line, bars, taught)); if (found) return not?.has(bars) ? undefined : found }
  // A code agrees for the model, not for its colour or size: what differs makes it nothing, and what one side leaves out makes it a look.
  const byCode = (id: string | undefined, how: 'model' | 'code', codes: string[]): Match | undefined => {
    if (!id || not?.has(id)) return undefined
    const verdict = judgeOf(index, line, id, taught, true), off = verdict.points.some((one) => one.is === 'differs' && one.of !== 'barcode' && !(how === 'code' && one.of === 'model')), lone = verdict.points.filter((one) => one.lone)
    if (off || verdict.reason.why === 'taught') return undefined
    if (verdict.heap === 'sure') return as(id, verdict)
    const named = line.brand?.by === 'line' && line.brand.ours
    return { row: id, how: how === 'code' ? 'code' : named && !lone.length ? 'model' : 'name', score: how === 'code' || (named && !lone.length) ? 95 : 90, heap: how === 'model' && named && !lone.length ? 'sure' : 'look', reason: lone.length ? { why: 'lone', points: lone, codes } : { why: how, codes }, points: verdict.points }
  }
  for (const said of theirs.models ?? []) { const code = plain(said), found = code.length > 2 ? byCode(only(index.models.get(code)), 'model', [code]) : undefined; if (found) return found }
  const own = plain(theirs.code), found = own.length > 2 && !gtin(theirs.code) ? byCode(only([...(index.codes.get(own) ?? [])].filter((id) => !not?.has(id))), 'code', [theirs.code]) : undefined
  if (found) return found
  let best: Match | undefined
  const ahead = (one: Match, than: Match) => (one.heap === than.heap ? one.score > than.score : one.heap === 'sure')
  // Those with its code first: once one of them is sure, no name can say more.
  const seen = new Set<string>()
  for (const ids of [() => byCodes(index, line), () => nearOnes(index, line)]) {
    for (const id of ids()) { if (seen.has(id) || not?.has(id)) continue; seen.add(id); const one = as(id, judgeOf(index, line, id, taught, true)); if (one && one.how !== 'barcode' && (!best || ahead(one, best))) best = one }
    if (best?.heap === 'sure') return best
  }
  return best
}
const RANK: Readonly<Record<How, number>> = { hand: 5, barcode: 4, model: 3, code: 2, name: 1 }
/** Who keeps a thing that two codes want: how it was found, then the score, then the lower code. */
export const better = (a: Match & { code: string }, z: Match & { code: string }) => RANK[z.how] - RANK[a.how] || z.score - a.score || (a.code < z.code ? -1 : 1)
/** A whole list at once. `had`: codes with a thing already, which is theirs. `no`: things a line was said not to be. */
export function matchAll(index: Index, lines: readonly Theirs[], { had = new Map(), no, taught, seller }: { had?: ReadonlyMap<string, string>; no?: ReadonlyMap<string, ReadonlySet<string>>; taught?: Taught; seller?: string } = {}): Map<string, Match> {
  const taken = new Set(had.values()), out = new Map<string, Match>(), rivals = new Map<string, string[]>(), sides = new Map<string, Side>()
  let left = lines.filter((one) => !had.has(one.code)); for (const one of left) sides.set(one.code, sideOf(index.known, one, seller))
  for (let round = 0; left.length && round < 6; round++) {
    const wants = new Map<string, (Match & { code: string; line: Theirs })[]>()
    for (const line of left) { const refused = no?.get(line.code), found = find(index, line, sides.get(line.code)!, { not: refused?.size ? new Set([...taken, ...refused]) : taken, taught }); if (found) wants.set(found.row, [...(wants.get(found.row) ?? []), { ...found, code: line.code, line }]) }
    left = []
    for (const [row, all] of wants) {
      const [first, ...rest] = all.sort(better); taken.add(row); left.push(...rest.map((one) => one.line)); if (rest.length) rivals.set(first!.code, rest.map((one) => one.code))
      const { code, line: _, ...match } = first!, codes = rivals.get(code)
      out.set(code, codes && match.heap === 'sure' ? { ...match, heap: 'look', how: 'name', score: Math.min(90, match.score), reason: { why: 'rivals', codes } } : match)
    }
  }
  return out
}
