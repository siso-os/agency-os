// origin: a partner's supplier page, taken over as code and set on the box. Everything the supplier pages show, worked out from three things: the lists, what
// people said about their codes, and our own rows. Each code of a supplier is ours already, or is put on one of four heaps: sure, to look at, nothing
// like it, or doubtful, which is one that was taken and no longer looks right. Nothing of it is kept, so nothing of it grows old.
import type { Box } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import type { Pair, Row, Supply, SupplyLine, Table } from '../base/model.ts'
import { codeOf, lastCost, shelves, thingOf } from '../buying/find.ts'
import { listed } from '../till/cuts.ts'
import { say } from '../fields/values.ts'
import { gtin } from './match/codes.ts'
import type { Point } from './match/score.ts'
import { indexOf, judgeOf, knownOf, matchAll, type Index, type Match, type Ours, type Theirs } from './match/search.ts'
import { sideOf } from './match/side.ts'
import { standsAt, taughtBy, type Held, type Stands } from './pairs.ts'
import { byHeadings } from './read.ts'
import { isOld, linesOf } from './lines.ts'

export { hasIt, isOld, linesOf } from './lines.ts'

/** Why a match no longer looks right. `differs`: the two sides name different things. `double`: another code of the same supplier is this thing as well, and only one can be.
 *  `price`: they ask something else than they did when it was matched. `gone`: our thing is no longer there. */
export type Doubt = { of: 'gone' } | { of: 'differs'; points: Point[] } | { of: 'double'; codes: string[] } | { of: 'price'; was: number; now: number; /** In hundredths of one percent. */ by: number }
export type Heap = 'held' | 'doubt' | 'sure' | 'look' | 'none'
/** One code of one supplier: what their lists say of it, and which of our things it is. */
export interface Their { key: string; seller: string; who: string; code: string; line: SupplyLine; /** Where that stands, the one that counts first. */ lists: Supply[]; currency: string; old: boolean; here?: boolean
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

interface Once { index: Index; said: string; lists: readonly Supply[]; pairs: readonly Pair[]; day: string; theirs: Their[] }
const kept = new WeakMap<Box, { said: string; index: Index; sellers: Map<string, Once> }>()
const same = <T,>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((one, n) => one === b[n])
/** Worked out once for each supplier, and again only when their lists, their codes or one of our things is different: a sale changes none of these. */
export function workOf(box: Box, now: number): Work {
  const ours = oursOf(box), lists = box.all('supply'), brands = [...new Set(lists.flatMap((one) => (one.off ? [] : one.lines.flatMap((line) => line.brand ?? []))))].sort(), viet = box.one('house', 'house')?.lang === 'vi', said = JSON.stringify([ours, brands, viet]); let had = kept.get(box)
  if (had?.said !== said) kept.set(box, had = { said, index: indexOf(ours, knownOf(ours, brands, { groups: [...new Set(ours.map((one) => one.group ?? '').filter(Boolean))], viet })), sellers: new Map() })
  const { index, sellers } = had, bySeller = new Map<string, { lists: Supply[]; pairs: Pair[] }>(), at = (id: string) => { let one = bySeller.get(id); if (!one) bySeller.set(id, one = { lists: [], pairs: [] }); return one }
  for (const one of lists) at(one.seller).lists.push(one)
  for (const one of box.all('pair')) bySeller.get(one.seller)?.pairs.push(one)
  const theirs: Their[] = [], names: Work['sellers'] = []
  for (const [seller, one] of bySeller) {
    const who = rowName(box, seller) || one.lists[0]!.name, day = one.lists.map((list) => Number(isOld(list, now))).join(), once = sellers.get(seller)
    names.push({ id: seller, name: who })
    const ready = once && same(once.lists, one.lists) && same(once.pairs, one.pairs) && once.day === day && once.said === who ? once : { index, said: who, day, ...one, theirs: sortOut(index, seller, who, one.lists, one.pairs, now) }
    sellers.set(seller, ready); theirs.push(...ready.theirs)
  }
  const byRow = new Map<string, Their[]>(); for (const one of theirs) if (one.held) { const all = byRow.get(one.held.row); if (all) all.push(one); else byRow.set(one.held.row, [one]) }
  return { theirs, byKey: new Map(theirs.map((one) => [one.key, one])), byRow, sellers: names.sort((a, z) => a.name.localeCompare(z.name)), index }
}
/** The codes of one supplier, each on its heap. */
export function sortOut(index: Index, seller: string, who: string, lists: readonly Supply[], pairs: readonly Pair[], now: number): Their[] {
  const lines = linesOf(lists, now), stands = new Map<string, Stands>(pairs.map((one) => [one.code, standsAt(one)])), taught = taughtBy(pairs, (row) => index.families.get(row) ?? row), cells = new Map(lines.map((one) => [one.code, theirsOf(one.line)]))
  const had = new Map([...stands].flatMap(([code, { held }]): [string, string][] => (held ? [[code, held.row]] : []))), no = new Map([...stands].map(([code, one]) => [code, one.not])), found = matchAll(index, [...cells.values()], { had, no, taught, seller: who })
  // Two codes of one supplier on one thing of ours: came over from an older book, or were set by two people at once. One of the two is wrong, whatever else agrees.
  const onRow = new Map<string, string[]>(); for (const { code } of lines) { const row = had.get(code); if (row) onRow.set(row, [...onRow.get(row) ?? [], code]) }
  return lines.map((one): Their => {
    const { held, not = new Set<string>() } = stands.get(one.code) ?? {}, base = { ...one, key: `${seller}/${one.code}`, seller, who, not }, match = found.get(one.code)
    if (!held) return { ...base, heap: match?.heap ?? 'none', ...(match ? { found: match } : {}), points: match?.points ?? [] }
    if (!index.things.has(held.row)) return { ...base, held, gone: true, heap: 'doubt', doubts: [{ of: 'gone' }], points: [] }
    // Whoever looked at it again knows better than a rule, and so does whoever chose it by hand, but for what both sides say outright: then it was the wrong line.
    // Bars that differ are a second pack of the same thing as often as not.
    const { points } = judgeOf(index, sideOf(index.known, cells.get(one.code)!, who), held.row, taught), wrong = held.kept ? [] : points.filter((point) => point.is === 'differs' && point.of !== 'barcode' && (held.how !== 'hand' || outright(point)))
    const twins = (onRow.get(held.row) ?? []).filter((code) => code !== one.code), doubts: Doubt[] = [...(twins.length ? [{ of: 'double' as const, codes: twins }] : []), ...(wrong.length ? [{ of: 'differs' as const, points: wrong }] : [])]
    return { ...base, held, heap: doubts.length ? 'doubt' : 'held', ...(doubts.length ? { doubts } : {}), points }
  })
}
/** Both sides say it, and they say something else: not a brand or a group we worked out for them, nor words that only might name a model. */
function outright(point: Point): boolean {
  if (point.why !== 'differs' || !point.theirs.length || !point.ours.length) return false
  return point.of === 'model' ? [point.theirs, point.ours].every((all) => all.some((one) => /\d/.test(one))) : point.of === 'brand' || point.of === 'kind' || (point.of === 'fact' && !['set', 'unit', 'pack', 'box'].includes(point.fact!))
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
  let any = false
  const theirs = work.theirs.map((one): Their => { const doubt = moved(one); if (!doubt) return one; any = true; return { ...one, doubts: [...one.doubts ?? [], doubt] } }); if (!any) return work
  const byKey = new Map(theirs.map((one) => [one.key, one]))
  return { ...work, theirs, byKey, byRow: new Map([...work.byRow].map(([row, all]) => [row, all.map((one) => byKey.get(one.key)!)])) }
}
/** One code against another of our things than the one that was found. */
export const pointsFor = (work: Work, one: Their, row: string): Point[] => (work.index.things.has(row) ? judgeOf(work.index, sideOf(work.index.known, theirsOf(one.line), one.who), row).points : [])

/** What one cost the last time: what the shelf says, else what stands on the newest purchase of it. */
function costsOf(box: Box): (table: Table, row: Row) => number | undefined {
  const last = new Map<string, { day: string; cents: number }>(), house = box.one('house', 'house')!.currency
  for (const buy of box.all('buy')) if (buy.state === 'in' && buy.currency === house) for (const line of buy.lines) { const had = last.get(line.stock); if (line.price !== undefined && (!had || had.day <= buy.day)) last.set(line.stock, { day: buy.day, cents: line.price }) }
  return (table, row) => lastCost(box, table, row) ?? last.get(row.id)?.cents
}
const cheap = (house: string) => (a: Their, z: Their) => Number(!!z.here) - Number(!!a.here) || Number(a.old) - Number(z.old) || Number(z.currency === house) - Number(a.currency === house) || (a.line.price || Infinity) - (z.line.price || Infinity) || a.who.localeCompare(z.who)
/** Our things that somebody has on a list, and the lines that are none of ours yet, each once, by name. */
export function goodsOf(box: Box, work: Work): Good[] {
  const house = box.one('house', 'house')!.currency, order = cheap(house), tables = new Map(shelves(box).map((one) => [one.id, one])), out: Good[] = [], costs = costsOf(box)
  const whole = (one: Omit<Good, 'here' | 'ask' | 'best' | 'vs'>): Good => {
    const theirs = [...one.theirs].sort(order), first = theirs.find((each) => each.here && !each.old && each.line.price), best = first?.line.price ? { cents: first.line.price, currency: first.currency, key: first.key } : undefined
    return { ...one, theirs, here: theirs.some((each) => each.here && !each.old) || (one.own ?? 0) > 0, ask: theirs.some((each) => each.old && each.here), ...(best ? { best } : {}), ...(best && one.cost && best.currency === house ? { vs: Math.round((best.cents / one.cost - 1) * 10_000) } : {}) }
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
