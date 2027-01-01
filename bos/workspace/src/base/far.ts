// origin: siso build. A catalogue with a description on every product is mostly descriptions, and a list shows none of them. So a page that asks for it gets its
// products without their long texts, and each says which were left out (`far`). They come when a product is opened, or all of them for a page that reads them.
// A text is there whole or not at all, never shortened, so nothing can be mistaken for it. `far` is said on the way to a page and is never kept: `whole` takes it
// out of whatever comes back, and refuses what would write over a text that whoever wrote it had not seen.
import { PAGED, type Change, type Kind, type Row, type Table } from './model.ts'

/** Shorter than this goes along with the rest. */
export const LONG = 200
/** So many products at a time. */
export const TEXTS = 100
/** Of a product (`<id>`), by its column: what was left out of it. */
export type Texts = Record<string, Record<string, string>>

const long = (value: unknown): value is string => typeof value === 'string' && value.length > LONG
const without = (values: Row['values'], ids: readonly string[]) => Object.fromEntries(Object.entries(values).filter(([id]) => !ids.includes(id)))
const bare = ({ far: _, ...row }: Row): Row => row as Row

/** The long texts of a product. Of any other table nothing is left out. */
export const textsOf = (table: Table | undefined, row: Row): Record<string, string> =>
  !table?.sell || !row.values ? {} : Object.fromEntries(table.fields.flatMap((one) => (one.type === 'long' && long(row.values[one.id]) ? [[one.id, row.values[one.id] as string]] : [])))
/** As it goes to a page that asked for it without them. */
export function near(table: Table | undefined, row: Row): Row {
  const far = Object.keys(textsOf(table, row))
  return far.length ? { ...row, values: without(row.values, far), far } : row
}

/** What a page waits for before it is drawn: its records and, unless it says that it reads none of them, every long text. */
export function waitFor(box: { require(kinds?: readonly Kind[]): void; texts(): void }, page: { data?: readonly Kind[]; farTexts?: true } | undefined): void {
  box.require(page?.data)
  if (!page?.farTexts && (page?.data ?? PAGED).includes('row')) box.texts()
}

/** There is a text here, and this page has not read it yet. */
export const isFar = (row: Pick<Row, 'far' | 'values'>, field: string | undefined): boolean => !!field && !!row.far?.includes(field) && row.values[field] === undefined
export const anyFar = (row: Pick<Row, 'far' | 'values'>): boolean => !!row.far?.some((one) => isFar(row, one))

/** With the texts that came for it. What was written in the meantime is newer and stays; a column nothing came for is empty. */
export function brought(row: Row, texts: Record<string, string> | undefined): Row {
  if (!row.far) return row
  const fresh = Object.entries(texts ?? {}).filter(([id]) => isFar(row, id))
  return { ...bare(row), values: { ...row.values, ...Object.fromEntries(fresh) } }
}
/** Somebody else's edit of a text says all there is to know about it, taken away or not. */
export function told(change: Pick<Change, 'of' | 'was' | 'now'>, laid: Change['now']): Change['now'] {
  const row = laid as Row | null
  if (change.of !== 'row' || !row?.far) return laid
  const was = (change.was as Row | null)?.values ?? {}, left = row.far.filter((id) => !(id in was))
  return left.length === row.far.length ? laid : left.length ? { ...row, far: left } : bare(row)
}
/** An edit made from a copy that was in hand before the texts came: they are not what it takes away. */
export function kept(was: Row | null, now: Row): Row {
  if (!now.far || !was || was.far) return now
  const had = now.far.filter((id) => now.values?.[id] === undefined && was.values[id] !== undefined)
  return { ...bare(now), values: { ...now.values, ...Object.fromEntries(had.map((id) => [id, was.values[id]])) } }
}

/** What a page sends, without `far`, and with what it did not have put back from what is here. `lost`: it would put a product here without a text it is known
 *  to have, or write over one that was not read. `gone`: the product as it stood when it was taken away, for whoever brings it back. */
export function whole(change: Change, here: Row | null, table: Table | undefined, gone?: Row): Change | 'lost' {
  if (change.of !== 'row') return change
  const was = change.was as Row | null, now = change.now as Row | null, far = now?.far
  const clean = { ...change, ...(was && 'far' in was ? { was: bare(was) } : {}), ...(now && 'far' in now ? { now: bare(now) } : {}) }
  if (!now) return clean
  if (!here) {
    if (was || !far?.length) return clean
    const back = far.map((id) => [id, now.values?.[id] ?? gone?.values[id]] as const)
    return back.some(([, text]) => text === undefined) ? 'lost' : { ...clean, now: { ...bare(now), values: { ...now.values, ...Object.fromEntries(back) } } }
  }
  const texts = textsOf(table, here)
  // Made a second time, the first one stands.
  if (!was || !Object.keys(texts).length) return clean
  for (const [id, text] of Object.entries(texts)) {
    const had = was.values?.[id], next = now.values?.[id]
    if (had === undefined && next !== undefined && next !== text) return 'lost'
  }
  const slipped = (far ?? []).filter((id) => now.values?.[id] === undefined && was.values?.[id] !== undefined && texts[id] !== undefined)
  return slipped.length ? { ...clean, now: { ...(clean.now as Row), values: { ...now.values, ...Object.fromEntries(slipped.map((id) => [id, was.values[id]])) } } } : clean
}
