// origin: a partner's supplier page, taken over as code and set on the box. Everything the supplier pages show, worked out from three things: the lists, what
// people said about their codes, and our own rows. Each code of a supplier is ours already, or is put on one of four heaps: sure, to look at, nothing
// like it, or doubtful, which is one that was taken and no longer looks right. Nothing of it is kept, so nothing of it grows old.
import type { Box } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import type { Pair, Row, Supply, SupplyLine, Table } from '../base/model.ts'
import { codeOf, lastCost, shelves, thingOf } from '../buying/find.ts'
import { listed } from '../till/cuts.ts'
import { say } from '../fields/values.ts'
import { gtin, plain } from './match/codes.ts'
import type { Chip, Point } from './match/score.ts'
import { better, extendIndex, find, indexOf, judgeOf, knownOf, sameKnownForAdded, type Index, type Match, type Ours, type Taught, type Theirs } from './match/search.ts'
import { sideOf, type Side } from './match/side.ts'
import { standsAt, taughtBy, type Held, type Stands } from './pairs.ts'
import { byHeadings } from './read.ts'
import { isOld, linesOf, type Said } from './lines.ts'
import { homeOf } from '../stock/door.ts'
import { sharesOf } from './shares.ts'

export { hasIt, isOld, linesOf } from './lines.ts'

/** Why a match no longer looks right. `differs`: the two sides name different things. `double`: another code of the same supplier is this thing as well, and only one can be.
 *  `price`: they ask something else than they did when it was matched. `gone`: our thing is no longer there. */
export type Doubt = { of: 'gone' } | { of: 'waiting' } | { of: 'differs'; points: Point[] } | { of: 'double'; codes: string[] } | { of: 'price'; was: number; now: number; /** In hundredths of one percent. */ by: number }
export type Heap = 'held' | 'doubt' | 'sure' | 'look' | 'none'
/** One code of one supplier: what their lists say of it, and which of our things it is. */
export interface Their { key: string; seller: string; who: string; code: string; line: SupplyLine; /** Where that stands, the one that counts first. */ lists: Supply[]; currency: string; old: boolean; here?: boolean; /** They have it in one of its colours and do not say which: `here` is left out. */ ask?: true; /** The line is matched to the product this colour came from: it reads the price there, and nobody settles the match here. */ shared?: true
  heap: Heap; held?: Held; /** Our row is not there any more. */ gone?: true; not: ReadonlySet<string>; /** Matched, and no longer sure: why. */ doubts?: Doubt[]; /** What the rules would say, for one nobody has settled. */ found?: Match; /** Fact by fact, against the thing it is or might be. */ points: Point[] }
/** Our row, or a line of theirs that is none of ours yet, with everybody who has it: those who do first, and the cheapest of them first. */
export interface Good { id: string; row?: string; name: string; code: string; brand: string; group: string; own?: number; cost?: number; theirs: Their[]; here: boolean; ask: boolean; best?: { cents: number; currency: string; key: string }; /** The best price against what it cost us, in hundredths of one percent. */ vs?: number }
export interface Work { theirs: Their[]; byKey: ReadonlyMap<string, Their>; byRow: ReadonlyMap<string, Their[]>; sellers: { id: string; name: string }[]; index: Index }

const text = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '')
/** Our own rows as the rules read them: what the shelf and the till say about a column, then what the column is called. */
export function oursOf(box: Box): Ours[] {
  return shelves(box).flatMap((table) => {
    const { sell, stock } = table, named = byHeadings(table.fields.map((one) => one.name)), by = (id: string | undefined, part: keyof typeof named) => table.fields.find((one) => one.id === id) ?? table.fields.find((one) => one.name === named[part] && !['money', 'link', 'files', 'person'].includes(one.type))
    const at = { group: by(sell?.group, 'group'), colour: by(undefined, 'colour'), size: by(undefined, 'size'), unit: by(stock?.unit, 'unit'), model: by(undefined, 'model'), pack: by(stock?.pack, 'pack') }, facts = (sell?.facts ?? []).flatMap((id) => table.fields.find((one) => one.id === id) ?? [])
    return box.all('row').flatMap((row): Ours[] => {
      if (row.table !== table.id || row.bin) return []
      const thing = thingOf(box, table, row); if (!thing.name) return []
      const get = (field: Table['fields'][number] | undefined) => (field ? say(box, table, row, field) : ''), pack = Number(get(at.pack))
      return [{ id: row.id, name: thing.name, codes: thing.codes, barcode: thing.codes.find((one) => gtin(one)), models: [get(at.model), ...thing.codes.filter((one) => !gtin(one))].filter(Boolean), brand: thing.brand, group: get(at.group), colour: get(at.colour), size: get(at.size), unit: get(at.unit) || thing.unit, ...(pack > 0 ? { pack } : {}), cells: facts.map(get).filter(Boolean) }]
    })
  })
}
export const theirsOf = (one: SupplyLine): Theirs => ({ code: one.code, name: one.name, barcode: one.bars, models: one.model ? [one.model] : [], brand: one.brand, group: one.group, colour: one.colour, size: one.size, unit: one.unit, ...(one.pack ? { pack: one.pack } : {}) })

interface MatchRun { found: Map<string, Match>; rivals: Map<string, string[]>; lostTo: Map<string, string>; winnerByRow: Map<string, string> }
interface RevLines { byBar: Map<string, number[]>; byCode: Map<string, number[]>; byBegin: Map<string, number[]>; byWord: Map<string, number[]> }
interface Once {
  index: Index; seller: string; said: string; lists: readonly Supply[]; pairs: readonly Pair[]; pairMap: Map<string, Pair>; day: string
  lines: Said[]; lineIdx: Map<string, number>; cells: Map<string, Theirs>; sides: Map<string, Side>
  stands: Map<string, Stands>; taught: Map<string, Set<Chip>>; match: MatchRun
  onRowHeld: Map<string, string[]>; theirs: Their[]; byCode: Map<string, Their>; rev?: RevLines
}
interface KeptBox { rows: readonly Row[]; tables: readonly Table[]; lists: readonly Supply[]; viet: boolean; ours: Ours[]; brands: string[]; index: Index; sellers: Map<string, Once>; rowsByFamily?: Map<string, string[]> }
const kept = new WeakMap<Box, KeptBox>()
const same = <T,>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((one, n) => one === b[n])
const sameStrings = (a: readonly (string | undefined)[] | undefined, b: readonly (string | undefined)[] | undefined) => a === b || (!!a && !!b && a.length === b.length && a.every((one, n) => one === b[n]))
const sameSet = (a: ReadonlySet<string> | undefined, b: ReadonlySet<string> | undefined) => {
  if (a === b) return true
  if (!a || !b || a.size !== b.size) return false
  for (const one of a) if (!b.has(one)) return false
  return true
}
const sameHeld = (a: Held | undefined, b: Held | undefined) => a === b || (!!a && !!b && a.row === b.row && a.how === b.how && a.score === b.score && a.by === b.by && a.at === b.at && a.kept === b.kept && a.keptAt === b.keptAt && a.stepId === b.stepId && a.batch === b.batch)
const sameOursOne = (one: Ours, other: Ours) => one.id === other.id && one.name === other.name && one.barcode === other.barcode && one.brand === other.brand && one.group === other.group && one.colour === other.colour && one.size === other.size && one.unit === other.unit && one.pack === other.pack && sameStrings(one.codes, other.codes) && sameStrings(one.models, other.models) && sameStrings(one.cells, other.cells)
const sameOurs = (a: readonly Ours[], b: readonly Ours[]) => a.length === b.length && a.every((one, i) => sameOursOne(one, b[i]!))
function onlyAddedOurs(prev: readonly Ours[], next: readonly Ours[]): Ours[] | undefined {
  const diff = next.length - prev.length
  if (diff <= 0 || diff > 20) return undefined
  const prevById = new Map<string, Ours>()
  for (const one of prev) prevById.set(one.id, one)
  const added: Ours[] = []
  let matched = 0
  for (const one of next) {
    const old = prevById.get(one.id)
    if (!old) {
      added.push(one)
      if (added.length > 20) return undefined
    } else if (!sameOursOne(old, one)) return undefined
    else matched += 1
  }
  return matched === prev.length && added.length > 0 ? added : undefined
}
const hasRefusedWhy = (pair: Pair | undefined) => !!pair?.steps.some((step) => step.to === 'refused' && !!step.why?.length)
const pushIdx = (map: Map<string, number[]>, key: string, idx: number) => { const had = map.get(key); if (had) { if (had.at(-1) !== idx) had.push(idx) } else map.set(key, [idx]) }
const buildRev = (index: Index, lines: readonly Said[], cells: ReadonlyMap<string, Theirs>, sides: ReadonlyMap<string, Side>): RevLines => {
  const rev: RevLines = { byBar: new Map(), byCode: new Map(), byBegin: new Map(), byWord: new Map() }
  for (let i = 0; i < lines.length; i++) {
    const code = lines[i]!.code, cell = cells.get(code)!, side = sides.get(code)!
    if (side.gtin) pushIdx(rev.byBar, side.gtin, i)
    for (const said of cell.models ?? []) { const p = plain(said); if (p.length > 2) pushIdx(rev.byCode, p, i) }
    const own = plain(cell.code); if (own.length > 2 && !gtin(cell.code)) pushIdx(rev.byCode, own, i)
    for (const c of side.codes) { pushIdx(rev.byCode, c, i); if (c.length > 4) pushIdx(rev.byBegin, c.slice(0, 5), i) }
    if (index.brandless || side.brand?.ours) {
      const prefix = index.brandless ? '' : `${side.brand!.key}\0`
      for (const word of `${side.words} ${side.other ?? ''}`.split(' ')) if (word.length > 2) pushIdx(rev.byWord, prefix + word, i)
    }
  }
  return rev
}
const candidatesForRow = (rev: RevLines, index: Index, lines: readonly Said[], row: string, out: Set<string>, skip: ReadonlyMap<string, string>) => {
  const side = index.sides.get(row), thing = index.things.get(row); if (!side || !thing) return
  const takeAll = (list: number[] | undefined) => { if (!list) return; for (const idx of list) { const code = lines[idx]!.code; if (!skip.has(code)) out.add(code) } }
  if (side.gtin) takeAll(rev.byBar.get(side.gtin))
  for (const one of [...thing.codes, ...(thing.models ?? [])]) { const p = plain(one); if (p.length > 2) takeAll(rev.byCode.get(p)) }
  for (const c of side.codes) { takeAll(rev.byCode.get(c)); if (c.length > 4) takeAll(rev.byBegin.get(c.slice(0, 5))) }
  if (index.brandless || side.brand?.ours) {
    const prefix = index.brandless ? '' : `${side.brand!.key}\0`
    for (const word of `${side.words} ${side.other ?? ''}`.split(' ')) if (word.length > 2) takeAll(rev.byWord.get(prefix + word))
  }
}
/** Could a thing that came free change what this line has? Not when it is none for the line, or plainly weaker than what the line has: whoever takes that one away calls the line up again. A shared code always could. */
const mayMove = (index: Index, cell: Theirs, side: Side, row: string, now: Match | undefined, taught: Taught): boolean => {
  if (side.gtin && index.bars.get(side.gtin)?.includes(row)) return true
  for (const code of [...side.codes, plain(cell.code), ...(cell.models ?? []).map(plain)]) if (index.codes.get(code)?.has(row)) return true
  const next = judgeOf(index, side, row, taught, true)
  return next.heap !== 'none' && (!now || next.heap === 'sure' || (now.heap !== 'sure' && next.score >= now.score))
}
const dupCodesForRow = (rev: RevLines, index: Index, lines: readonly Said[], row: string, out: Set<string>, skip: ReadonlyMap<string, string>) => {
  const side = index.sides.get(row), thing = index.things.get(row); if (!side || !thing) return
  const check = (c: string) => { if (c.length > 2 && (index.codes.get(c)?.size ?? 0) > 1) { const list = rev.byCode.get(c); if (list) for (const idx of list) { const code = lines[idx]!.code; if (!skip.has(code)) out.add(code) } } }
  for (const one of [...thing.codes, ...(thing.models ?? [])]) check(plain(one))
  for (const c of side.codes) check(c)
}
const rowHasDupCode = (index: Index, row: string): boolean => {
  const side = index.sides.get(row), thing = index.things.get(row); if (!side || !thing) return false
  for (const one of [...thing.codes, ...(thing.models ?? [])]) { const p = plain(one); if (p.length > 2 && (index.codes.get(p)?.size ?? 0) > 1) return true }
  for (const c of side.codes) if (c.length > 2 && (index.codes.get(c)?.size ?? 0) > 1) return true
  return false
}
const rowsByFamilyOf = (had: KeptBox): Map<string, string[]> => {
  if (had.rowsByFamily) return had.rowsByFamily
  const map = new Map<string, string[]>()
  for (const [row, fam] of had.index.families) { const all = map.get(fam); if (all) all.push(row); else map.set(fam, [row]) }
  return had.rowsByFamily = map
}
function matchWithSides(
  index: Index,
  lines: readonly Theirs[],
  sides: ReadonlyMap<string, Side>,
  { had = new Map<string, string>(), no, taught, baseTaken, ownerCheck }: { had?: ReadonlyMap<string, string>; no?: ReadonlyMap<string, ReadonlySet<string>>; taught?: Taught; baseTaken?: ReadonlySet<string>; ownerCheck?: (row: string) => string | undefined },
): MatchRun & { hitOwners?: ReadonlySet<string> } {
  const taken = new Set(baseTaken ?? had.values()), found = new Map<string, Match>(), rivals = new Map<string, string[]>(), lostTo = new Map<string, string>(), winnerByRow = new Map<string, string>()
  let left = lines.filter((one) => !had.has(one.code))
  for (let round = 0; left.length && round < 6; round++) {
    const wants = new Map<string, (Match & { code: string; line: Theirs })[]>(), hitOwners = new Set<string>()
    for (const line of left) {
      const refused = no?.get(line.code), match = find(index, line, sides.get(line.code)!, { not: refused?.size ? new Set([...taken, ...refused]) : taken, taught })
      if (!match) continue
      if (ownerCheck) { const hit = ownerCheck(match.row); if (hit !== undefined) { hitOwners.add(hit); continue } }
      const list = wants.get(match.row); if (list) list.push({ ...match, code: line.code, line }); else wants.set(match.row, [{ ...match, code: line.code, line }])
    }
    // All of them at once: one at a time began the whole pass again for each.
    if (hitOwners.size) return { found, rivals, lostTo, winnerByRow, hitOwners }
    left = []
    for (const [row, all] of wants) {
      const [first, ...rest] = all.sort(better); taken.add(row); winnerByRow.set(row, first!.code)
      for (const each of rest) { left.push(each.line); lostTo.set(each.code, first!.code) }
      if (rest.length) rivals.set(first!.code, rest.map((one) => one.code))
      const { code, line: _, ...match } = first!, codes = rivals.get(code)
      found.set(code, codes && match.heap === 'sure' ? { ...match, heap: 'look', how: 'name', score: Math.min(90, match.score), reason: { why: 'rivals', codes } } : match)
    }
  }
  return { found, rivals, lostTo, winnerByRow }
}
function buildTheir(index: Index, seller: string, who: string, one: Said, cell: Theirs, side: Side, st: Stands | undefined, match: Match | undefined, onRowHeld: ReadonlyMap<string, string[]>, taught: Taught): Their {
  const { held, not = new Set<string>() } = st ?? {}, base = { ...one, key: `${seller}/${one.code}`, seller, who, not }
  if (!held) return { ...base, heap: match?.heap ?? 'none', ...(match ? { found: match } : {}), points: match?.points ?? [] }
  if (!index.things.has(held.row)) return { ...base, held, gone: true, heap: 'doubt', doubts: [{ of: 'gone' }], points: [] }
  const { points } = judgeOf(index, side, held.row, taught), wrong = held.kept ? [] : points.filter((point) => point.is === 'differs' && point.of !== 'barcode' && (held.how !== 'hand' || outright(point)))
  const twins = (onRowHeld.get(held.row) ?? []).filter((code) => code !== one.code), doubts: Doubt[] = [...(held.waiting ? [{ of: 'waiting' as const }] : []), ...(twins.length ? [{ of: 'double' as const, codes: twins }] : []), ...(wrong.length ? [{ of: 'differs' as const, points: wrong }] : [])]
  return { ...base, held, heap: doubts.length ? 'doubt' : 'held', ...(doubts.length ? { doubts } : {}), points }
}
function buildOnce(index: Index, seller: string, who: string, lists: readonly Supply[], pairs: readonly Pair[], day: string, now: number): Once {
  const lines = linesOf(lists, now), lineIdx = new Map(lines.map((one, i) => [one.code, i])), pairMap = new Map(pairs.map((one) => [one.id, one]))
  const stands = new Map<string, Stands>(pairs.map((one) => [one.code, standsAt(one)])), taught = taughtBy(pairs, (row) => index.families.get(row) ?? row)
  const cells = new Map<string, Theirs>(), sides = new Map<string, Side>()
  for (const one of lines) { const cell = theirsOf(one.line); cells.set(one.code, cell); sides.set(one.code, sideOf(index.known, cell, who)) }
  const had = new Map<string, string>(), no = new Map<string, ReadonlySet<string>>()
  for (const [code, st] of stands) { if (st.held) had.set(code, st.held.row); no.set(code, st.not) }
  const match = matchWithSides(index, lines.map((one) => cells.get(one.code)!), sides, { had, no, taught })
  const onRowHeld = new Map<string, string[]>()
  for (const { code } of lines) { const row = had.get(code); if (row) { const all = onRowHeld.get(row); if (all) all.push(code); else onRowHeld.set(row, [code]) } }
  const theirs = lines.map((one) => buildTheir(index, seller, who, one, cells.get(one.code)!, sides.get(one.code)!, stands.get(one.code), match.found.get(one.code), onRowHeld, taught))
  const byCode = new Map(theirs.map((one) => [one.code, one]))
  return { index, seller, said: who, lists, pairs, pairMap, day, lines, lineIdx, cells, sides, stands, taught, match, onRowHeld, theirs, byCode }
}
function updateOnce(hadBox: KeptBox, once: Once, pairs: readonly Pair[], nextIndex: Index = once.index, addedRows?: readonly string[]): Once {
  const hasAdded = !!addedRows?.length
  if (!hasAdded && once.index === nextIndex && same(once.pairs, pairs)) return once
  const index = nextIndex, { seller, said: who, lines, lineIdx, cells, sides } = once
  const nextPairMap = new Map<string, Pair>(), nextStands = new Map(once.stands)
  const changedCodes = new Set<string>(), addedTaken = new Set<string>(), removedTaken = new Set<string>(), changedHeldRows = new Set<string>()
  let taughtDirty = false, notChanged = false
  for (const pair of pairs) {
    nextPairMap.set(pair.id, pair)
    const prev = once.pairMap.get(pair.id)
    if (prev === pair) continue
    if (hasRefusedWhy(prev) || hasRefusedWhy(pair)) taughtDirty = true
    const st = standsAt(pair), old = once.stands.get(pair.code)
    nextStands.set(pair.code, st)
    if (!lineIdx.has(pair.code)) continue
    const heldDiff = !sameHeld(old?.held, st.held), notDiff = !sameSet(old?.not, st.not)
    if (heldDiff || notDiff) {
      changedCodes.add(pair.code)
      if (notDiff && !st.held) notChanged = true
      if (heldDiff && old?.held?.row !== st.held?.row) {
        if (old?.held) { removedTaken.add(old.held.row); changedHeldRows.add(old.held.row) }
        if (st.held) { addedTaken.add(st.held.row); changedHeldRows.add(st.held.row) }
      }
    }
  }
  if (nextPairMap.size !== once.pairMap.size) {
    for (const [id, prev] of once.pairMap) {
      if (nextPairMap.has(id)) continue
      if (hasRefusedWhy(prev)) taughtDirty = true
      const old = once.stands.get(prev.code)
      nextStands.delete(prev.code)
      if (!lineIdx.has(prev.code)) continue
      changedCodes.add(prev.code)
      if (old?.not.size) notChanged = true
      if (old?.held) { removedTaken.add(old.held.row); changedHeldRows.add(old.held.row) }
    }
  }
  let nextTaught = once.taught
  const changedFamilies = new Set<string>()
  if (taughtDirty) {
    nextTaught = taughtBy(pairs, (row) => index.families.get(row) ?? row)
    for (const fam of new Set([...once.taught.keys(), ...nextTaught.keys()])) if (!sameSet(once.taught.get(fam), nextTaught.get(fam))) changedFamilies.add(fam)
  }
  const nextHad = new Map<string, string>(), nextNo = new Map<string, ReadonlySet<string>>(), nextOnRowHeld = new Map<string, string[]>()
  for (const { code } of lines) {
    const st = nextStands.get(code)
    if (st?.held) { nextHad.set(code, st.held.row); const all = nextOnRowHeld.get(st.held.row); if (all) all.push(code); else nextOnRowHeld.set(st.held.row, [code]) }
    if (st?.not.size) nextNo.set(code, st.not)
  }
  let nextMatch = once.match
  const rebuiltCodes = new Set<string>(changedCodes)
  for (const row of changedHeldRows) {
    for (const c of once.onRowHeld.get(row) ?? []) rebuiltCodes.add(c)
    for (const c of nextOnRowHeld.get(row) ?? []) rebuiltCodes.add(c)
  }
  if (changedFamilies.size) {
    for (const [code, row] of nextHad) if (changedFamilies.has(index.families.get(row) ?? row)) rebuiltCodes.add(code)
  }
  const matchNeedsUpdate = hasAdded || addedTaken.size > 0 || removedTaken.size > 0 || notChanged || changedFamilies.size > 0 || [...changedCodes].some((c) => (once.match.found.has(c) || once.match.lostTo.has(c)) && nextHad.has(c))
  if (matchNeedsUpdate) {
    let rev = once.rev
    const ensureRev = () => (rev ??= once.rev = buildRev(index, lines, cells, sides))
    const bailout = Math.max(400, Math.floor(lines.length * 0.4))
    const dirty = new Set<string>(), queue: string[] = [], queued = new Set<string>(), freedSeen = new Set<string>()
    const enqueue = (code: string) => { if (!queued.has(code)) { queued.add(code); dirty.add(code); queue.push(code) } }
    const freeRow = (row: string) => {
      if (freedSeen.has(row)) return
      freedSeen.add(row)
      if (nextHadTaken.has(row)) return
      const near = new Set<string>()
      candidatesForRow(ensureRev(), index, lines, row, near, nextHad)
      for (const code of near) if (!dirty.has(code) && mayMove(index, cells.get(code)!, sides.get(code)!, row, once.match.found.get(code), nextTaught)) extra.add(code)
    }
    const nextHadTaken = new Set(nextHad.values()), extra = new Set<string>()
    const drain = () => {
      while (queue.length || extra.size) {
        for (const c of extra) enqueue(c)
        extra.clear()
        const code = queue.pop(); if (code === undefined) continue
        for (const r of once.match.rivals.get(code) ?? []) enqueue(r)
        const boss = once.match.lostTo.get(code); if (boss) enqueue(boss)
        const prevRow = once.match.found.get(code)?.row
        if (prevRow && !nextHadTaken.has(prevRow)) freeRow(prevRow)
        if (dirty.size > bailout) return false
      }
      return true
    }
    for (const code of changedCodes) if (!nextHad.has(code) || once.match.found.has(code) || once.match.lostTo.has(code)) enqueue(code)
    for (const row of addedTaken) {
      const winner = once.match.winnerByRow.get(row); if (winner) enqueue(winner)
      if (rowHasDupCode(index, row)) dupCodesForRow(ensureRev(), index, lines, row, extra, nextHad)
    }
    for (const row of removedTaken) freeRow(row)
    if (hasAdded) {
      for (const row of addedRows!) {
        if (!nextHadTaken.has(row)) candidatesForRow(ensureRev(), index, lines, row, extra, nextHad)
        if (rowHasDupCode(index, row)) dupCodesForRow(ensureRev(), index, lines, row, extra, nextHad)
      }
    }
    if (changedFamilies.size) {
      const byFam = rowsByFamilyOf(hadBox)
      for (const fam of changedFamilies) {
        for (const row of byFam.get(fam) ?? []) {
          const winner = once.match.winnerByRow.get(row); if (winner) enqueue(winner)
          candidatesForRow(ensureRev(), index, lines, row, extra, nextHad)
        }
      }
    }
    let full = !drain()
    let updated: MatchRun | undefined
    while (!full) {
      const untouchedOwner = new Map<string, string>()
      for (const [code, match] of once.match.found) if (!dirty.has(code) && !nextHad.has(code)) untouchedOwner.set(match.row, code)
      const sortedDirty = [...dirty].filter((c) => !nextHad.has(c) && lineIdx.has(c)).sort((a, z) => lineIdx.get(a)! - lineIdx.get(z)!).map((c) => cells.get(c)!)
      const trial = matchWithSides(index, sortedDirty, sides, { had: nextHad, no: nextNo, taught: nextTaught, baseTaken: nextHadTaken, ownerCheck: (row) => untouchedOwner.get(row) })
      if (trial.hitOwners) {
        for (const code of trial.hitOwners) enqueue(code)
        if (!drain()) full = true
        continue
      }
      const found = new Map(once.match.found), rivals = new Map(once.match.rivals), lostTo = new Map(once.match.lostTo), winnerByRow = new Map(once.match.winnerByRow)
      for (const code of dirty) {
        const prev = once.match.found.get(code)
        if (prev && winnerByRow.get(prev.row) === code) winnerByRow.delete(prev.row)
        found.delete(code); rivals.delete(code); lostTo.delete(code)
        rebuiltCodes.add(code)
      }
      for (const [code, match] of trial.found) found.set(code, match)
      for (const [code, list] of trial.rivals) rivals.set(code, list)
      for (const [code, boss] of trial.lostTo) lostTo.set(code, boss)
      for (const [row, code] of trial.winnerByRow) winnerByRow.set(row, code)
      updated = { found, rivals, lostTo, winnerByRow }
      break
    }
    if (full || !updated) {
      nextMatch = matchWithSides(index, lines.map((one) => cells.get(one.code)!), sides, { had: nextHad, no: nextNo, taught: nextTaught })
      for (const { code } of lines) rebuiltCodes.add(code)
    } else nextMatch = updated
  }
  const byCode = new Map(once.byCode)
  const theirs = once.theirs.slice()
  for (const code of rebuiltCodes) {
    const idx = lineIdx.get(code); if (idx === undefined) continue
    const next = buildTheir(index, seller, who, lines[idx]!, cells.get(code)!, sides.get(code)!, nextStands.get(code), nextMatch.found.get(code), nextOnRowHeld, nextTaught)
    theirs[idx] = next; byCode.set(code, next)
  }
  return { ...once, index, pairs, pairMap: nextPairMap, stands: nextStands, taught: nextTaught, match: nextMatch, onRowHeld: nextOnRowHeld, theirs, byCode, ...(once.rev ? { rev: once.rev } : {}) }
}
/** Worked out once for each supplier, and again only when their lists, their codes or one of our things is different: a sale changes none of these. */
export function workOf(box: Box, now: number): Work {
  const lists = box.all('supply'), rows = box.all('row'), tables = box.all('table'), viet = box.one('house', 'house')?.lang === 'vi'
  let had = kept.get(box), addedIds: string[] | undefined
  if (!had || had.viet !== viet || !same(had.rows, rows) || !same(had.tables, tables) || !same(had.lists, lists)) {
    const ours = oursOf(box), brands = [...new Set(lists.flatMap((one) => (one.off ? [] : one.lines.flatMap((line) => line.brand ?? []))))].sort()
    if (!had || had.viet !== viet || !sameStrings(had.brands, brands)) {
      const index = indexOf(ours, knownOf(ours, brands, { groups: [...new Set(ours.map((one) => one.group ?? '').filter(Boolean))], viet }))
      kept.set(box, had = { rows, tables, lists, viet, ours, brands, index, sellers: new Map() })
    } else if (sameOurs(had.ours, ours)) {
      had.rows = rows; had.tables = tables; had.lists = lists
    } else {
      const added = onlyAddedOurs(had.ours, ours)
      if (added && sameKnownForAdded(had.index.known, added)) {
        had.rows = rows; had.tables = tables; had.lists = lists; had.ours = ours
        had.index = extendIndex(had.index, added)
        had.rowsByFamily = undefined
        addedIds = added.map((one) => one.id)
      } else {
        const index = indexOf(ours, knownOf(ours, brands, { groups: [...new Set(ours.map((one) => one.group ?? '').filter(Boolean))], viet }))
        kept.set(box, had = { rows, tables, lists, viet, ours, brands, index, sellers: new Map() })
      }
    }
  }
  const { index, sellers } = had, bySeller = new Map<string, { lists: Supply[]; pairs: Pair[] }>(), at = (id: string) => { let one = bySeller.get(id); if (!one) bySeller.set(id, one = { lists: [], pairs: [] }); return one }
  for (const one of lists) at(one.seller).lists.push(one)
  for (const one of box.all('pair')) bySeller.get(one.seller)?.pairs.push(one)
  const theirs: Their[] = [], names: Work['sellers'] = []
  for (const [seller, one] of bySeller) {
    const who = rowName(box, seller) || one.lists[0]!.name, day = one.lists.map((list) => Number(isOld(list, now))).join(), once = sellers.get(seller)
    names.push({ id: seller, name: who })
    const canUpdate = once && same(once.lists, one.lists) && once.day === day && once.said === who && (once.index === index || (addedIds && once.index.known === index.known))
    const ready = canUpdate
      ? updateOnce(had, once, one.pairs, index, addedIds)
      : buildOnce(index, seller, who, one.lists, one.pairs, day, now)
    sellers.set(seller, ready); theirs.push(...ready.theirs)
  }
  const byRow = new Map<string, Their[]>(), add = (row: string, one: Their) => { const all = byRow.get(row); if (all) all.push(one); else byRow.set(row, [one]) }
  // A product read by its line, and every colour that was parted from it reads the same line.
  const homes = new Map(theirs.flatMap((one) => (one.held ? [[one.held.row, homeOf(box, one.held.row)] as const] : []))), shares = sharesOf(box, new Set(homes.values()))
  for (const one of theirs) if (one.held) {
    const { others, several } = shares(homes.get(one.held.row)!, one.line), { here, ...rest } = one, said: Their = several && here ? { ...rest, ask: true } : one
    add(one.held.row, said)
    if (others.length) { const { doubts: _, ...sure } = said; for (const row of others) add(row, { ...sure, heap: 'held', points: [], shared: true }) }
  }
  return { theirs, byKey: new Map(theirs.map((one) => [one.key, one])), byRow, sellers: names.sort((a, z) => a.name.localeCompare(z.name)), index }
}
/** The codes of one supplier, each on its heap. */
export function sortOut(index: Index, seller: string, who: string, lists: readonly Supply[], pairs: readonly Pair[], now: number): Their[] {
  return buildOnce(index, seller, who, lists, pairs, '', now).theirs
}
/** Both sides say it outright, and they say something else (including model words, set/unit/pack/box): never a guess or a group we worked out for them. */
function outright(point: Point): boolean {
  if (point.why !== 'differs' || !point.theirs.length || !point.ours.length) return false
  return point.of === 'model' || point.of === 'brand' || point.of === 'kind' || point.of === 'fact'
}
/** How far a buying price may move after a match before somebody looks at it again, in hundredths of one percent. */
export const PRICE_MOVED = 3000
/** The same, with the matches whose buying price has moved a lot since somebody last said yes to them. Only for who may see what suppliers ask: such a match stays
 *  among the held ones and says so beside them, so that what is in doubt is the same number for everybody. */
export function withPrices(work: Work): Work {
  const moved = (one: Their): Doubt | undefined => {
    if (!one.held || one.gone || !one.line.price) return
    const since = one.held.keptAt ?? one.held.at, first = one.lists.flatMap((list) => (list.currency === one.currency ? list.changes : [])).filter((each) => each.code === one.code && each.what === 'price' && each.at > since && typeof each.was === 'number' && each.was > 0).sort((a, z) => a.at - z.at)[0]
    const was = first?.was as number | undefined, by = was === undefined ? 0 : Math.round((one.line.price / was - 1) * 10_000)
    return was !== undefined && Math.abs(by) > PRICE_MOVED ? { of: 'price', was, now: one.line.price, by } : undefined
  }
  const doubts = new Map(work.theirs.flatMap((one) => { const doubt = moved(one); return doubt ? [[one.key, doubt] as const] : [] })); if (!doubts.size) return work
  const say = (one: Their): Their => { const doubt = doubts.get(one.key); return doubt ? { ...one, doubts: [...one.doubts ?? [], doubt] } : one }, theirs = work.theirs.map(say)
  return { ...work, theirs, byKey: new Map(theirs.map((one) => [one.key, one])), byRow: new Map([...work.byRow].map(([row, all]) => [row, all.some((one) => doubts.has(one.key)) ? all.map(say) : all])) }
}
/** One code against another of our things than the one that was found. */
export const pointsFor = (work: Work, one: Their, row: string): Point[] => (work.index.things.has(row) ? judgeOf(work.index, sideOf(work.index.known, theirsOf(one.line), one.who), row).points : [])

/** What one cost the last time: what the shelf says, else what stands on the newest purchase of it. */
function costsOf(box: Box): (table: Table, row: Row) => number | undefined {
  const last = new Map<string, { day: string; cents: number }>(), house = box.one('house', 'house')!.currency
  for (const buy of box.all('buy')) if (buy.state === 'in' && buy.currency === house) for (const line of buy.lines) { const had = last.get(line.stock); if (line.price !== undefined && (!had || had.day <= buy.day)) last.set(line.stock, { day: buy.day, cents: line.price }) }
  return (table, row) => lastCost(box, table, row) ?? last.get(row.id)?.cents
}
/** They have it, in one colour or another: what they ask for it counts. */
export const offered = (one: Their): boolean => !!one.here || !!one.ask
const cheap = (house: string) => (a: Their, z: Their) => Number(!!z.here) - Number(!!a.here) || Number(offered(z)) - Number(offered(a)) || Number(a.old) - Number(z.old) || Number(z.currency === house) - Number(a.currency === house) || (a.line.price || Infinity) - (z.line.price || Infinity) || a.who.localeCompare(z.who)
/** Our things that somebody has on a list, and the lines that are none of ours yet, each once, by name. */
export function goodsOf(box: Box, work: Work): Good[] {
  const house = box.one('house', 'house')!.currency, order = cheap(house), tables = new Map(shelves(box).map((one) => [one.id, one])), out: Good[] = [], costs = costsOf(box)
  const whole = (one: Omit<Good, 'here' | 'ask' | 'best' | 'vs'>): Good => {
    const theirs = [...one.theirs].sort(order), first = theirs.find((each) => offered(each) && !each.old && each.line.price), best = first?.line.price ? { cents: first.line.price, currency: first.currency, key: first.key } : undefined
    return { ...one, theirs, here: theirs.some((each) => each.here && !each.old) || (one.own ?? 0) > 0, ask: theirs.some((each) => (each.old && each.here) || each.ask), ...(best ? { best } : {}), ...(best && one.cost && best.currency === house ? { vs: Math.round((best.cents / one.cost - 1) * 10_000) } : {}) }
  }
  for (const [id, theirs] of work.byRow) {
    const row = box.one('row', id), table = row && tables.get(row.table); if (!row || !table || row.bin) continue
    const thing = thingOf(box, table, row), group = table.fields.find((one) => one.id === table.sell?.group), cost = costs(table, row)
    out.push(whole({ id, row: id, name: thing.name, code: codeOf(box, id), brand: thing.brand, group: group ? say(box, table, row, group) : '', ...(thing.level === undefined ? {} : { own: thing.level }), ...(cost === undefined ? {} : { cost }), theirs }))
  }
  for (const one of work.theirs) if (!one.held || one.gone) out.push(whole({ id: one.key, name: one.line.name, code: one.line.code, brand: one.line.brand ?? '', group: one.line.group ?? '', theirs: [one] }))
  return out.sort((a, z) => a.name.localeCompare(z.name))
}
/** What our thing is called, with its code. */
export const ourName = (box: Box, row: string): string => [rowName(box, row) || row, codeOf(box, row)].filter(Boolean).join(', ')
/** What we sell it for. */
export const sellOf = (box: Box, row: string | undefined): number | undefined => listed(box, row)
