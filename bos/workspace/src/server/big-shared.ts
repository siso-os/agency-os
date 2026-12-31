// origin: siso build. What the lists of all people begin with, gathered once for everybody: the ids of each table's rows, and in which rows somebody's id is
// written. It decides nothing. It only proposes ids, and `sees` weighs every record of them (`big-query.ts`). The log says what was written since.
import { linkSql, type BigKind, type BigTables, type LinkField } from './big-tables.ts'
import { ERASED } from './chain.ts'

/** So many lines of the log are gone through; after more than that a list is made anew. */
export const MOST_BEHIND = 5_000
/** So many people are looked for at once in every row. A business with more has each looked for by itself. */
const MOST_PEOPLE = 500

/** Where this id stands in a list in order, or would. */
export const put = (ids: readonly string[], id: string) => { let a = 0, z = ids.length; while (a < z) { const m = (a + z) >> 1; if (ids[m]! < id) a = m + 1; else z = m } return a }
/** The same ids with these in or out. */
export function changedIds(ids: readonly string[], says: ReadonlyMap<string, boolean>): readonly string[] {
  let out: string[] | undefined
  for (const [id, seen] of says) {
    const from: readonly string[] = out ?? ids, at = put(from, id), there = from[at] === id
    if (there === seen) continue
    out ??= [...ids]
    if (seen) out.splice(at, 0, id); else out.splice(at, 1)
  }
  return out ?? ids
}

/** The ids that have one of these values in this field. Many at a time, and always as many, so that SQLite works the question out once. Needs the links (`linksReady`). */
export function* idsOfAny(big: BigTables, kind: BigKind, field: LinkField, values: readonly string[]): Generator<void, string[]> {
  const out: string[] = []
  for (let n = 0; n < values.length; n += 200) {
    const some = values.slice(n, n + 200)
    while (some.length < 200) some.push(some[0]!)
    for (const row of big.stream(linkSql(kind, field, 200), ...some)) out.push(String(row.id))
    yield
  }
  return out
}

interface Holders { pos: number; people: ReadonlySet<string>; find: RegExp; rows: Map<string, Set<string>> }
interface Shared { tables: Map<string, { pos: number; ids: readonly string[] }>; holders?: Holders; filling?: { made: Holders; after: string } }
const kept = new WeakMap<BigTables, Shared>()
const of = (big: BigTables): Shared => { let had = kept.get(big); if (!had) kept.set(big, (had = { tables: new Map() })); return had }

/** Which rows were written since. Nothing: too many, or somebody was erased, so all of it is gathered again. */
function rowsSince(big: BigTables, pos: number): { rows: Set<string>; pos: number } | undefined {
  const since = big.changes(pos, MOST_BEHIND)
  if (!since || since.some((one) => one.of === ERASED)) return undefined
  return { rows: new Set(since.filter((one) => one.of === 'row').map((one) => one.item)), pos: since.at(-1)?.n ?? pos }
}

/** The ids of a table's rows, in order. */
export function* rowsOf(big: BigTables, table: string): Generator<void, readonly string[]> {
  const { tables } = of(big)
  for (;;) {
    const had = tables.get(table), since = had && rowsSince(big, had.pos)
    if (had && since) {
      if (since.rows.size) had.ids = changedIds(had.ids, new Map([...since.rows].map((id) => [id, big.one('row', id)?.table === table])))
      had.pos = since.pos
      return had.ids
    }
    const pos = big.logN(), ids: string[] = []
    for (let after = ''; ;) {
      let n = 0
      for (const { id } of big.stream("SELECT id FROM items INDEXED BY items_row_table WHERE kind = 'row' AND json_extract(value, '$.table') = ? AND id > ? ORDER BY id LIMIT 5000", table, after)) { ids.push((after = String(id))); n += 1 }
      if (n < 5_000) break
      yield
    }
    tables.set(table, { pos, ids })
    // Once more round: what was written while it was gathered.
  }
}

/** The rows in which the id of one of these people is written, anywhere. Rather too many. */
export function* rowsHolding(big: BigTables, near: ReadonlySet<string>, everybody: () => Iterable<string>): Generator<void, readonly string[]> {
  const shared = of(big)
  for (;;) {
    const had = shared.holders, since = had && [...near].every((id) => had.people.has(id)) ? rowsSince(big, had.pos) : undefined
    if (had && since) {
      for (const id of since.rows) { const one = big.one('row', id); if (one) hold(had, id, JSON.stringify(one)) }
      had.pos = since.pos
      return [...new Set([...near].flatMap((id) => [...(had.rows.get(id) ?? [])]))]
    }
    // When several sellers open together, each advances the same scan by one page.
    // No reader owns it, so closing a page cannot leave the others waiting.
    if (!shared.filling) {
      let people = new Set([...near, ...everybody()])
      if (people.size > MOST_PEOPLE) people = new Set(near)
      // The id as it stands in the record, with its quotes. The longer first, so that none is taken for the beginning of another.
      const words = [...people].map((id) => JSON.stringify(id)).sort((a, z) => z.length - a.length)
      const made: Holders = { pos: big.logN(), people, find: new RegExp(words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g'), rows: new Map() }
      shared.filling = { made, after: '' }
    }
    const scan = shared.filling
    let n = 0
    for (const { id, value } of big.stream("SELECT id, value FROM items WHERE kind = 'row' AND id > ? ORDER BY id LIMIT 1000", scan.after)) { hold(scan.made, String(id), String(value)); scan.after = String(id); n += 1 }
    if (n === 1_000) yield
    else { shared.holders = scan.made; shared.filling = undefined }
  }
}
function hold({ find, rows }: Holders, id: string, value: string) {
  for (const [word] of value.matchAll(find)) { const who = JSON.parse(word) as string, had = rows.get(who); if (had) had.add(id); else rows.set(who, new Set([id])) }
}
