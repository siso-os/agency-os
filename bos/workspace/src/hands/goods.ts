// origin: siso build. What an agent or somebody's app writes on what is for sale: words and pictures go as its leash says, but what a thing costs,
// what it sells for and how many there are waits for a yes. A key made only for products writes nothing else, and never over what a person typed.
import type { Box } from '../base/box.ts'
import { same, stands } from '../base/merge.ts'
import { KINDS, type Buy, type Change, type Deed, type Field, type Kind, type Move, type Row, type Rule, type StoreSlip, type Table } from '../base/model.ts'
import { isAmount } from '../roles/rights.ts'
import { standsAs } from '../stock/stock.ts'
import { reachOf } from './may.ts'

const counts = (table: Table, field: Field) => isAmount(field) || (!!table.stock && [table.stock.field, table.stock.cost, table.stock.low, table.stock.full, table.stock.pack, table.stock.least].includes(field.id))
const changedIn = (table: Table, { was, now }: Change) => table.fields.filter((field) => !same((was as Row | null)?.values[field.id], (now as Row).values[field.id]))
/** What a row says of the goods it takes or brings: a sale, a visit that uses something up. Nothing while it does not count yet: an order is only taken then. */
function took(here: Pick<Box, 'one'>, move: Move, row: Row | null): string {
  const table = row && !row.bin ? here.one('table', row.table) : undefined; if (!table || standsAs(table, move, row!) !== 'gone') return ''
  const things = [row!.values[move.link]].flat().filter((one) => typeof one === 'string' && one), many = table.fields.find((one) => one.id === move.count)
  return things.length ? JSON.stringify([things, many && (many.type === 'number' ? row!.values[many.id] : row!.values), move.day && row!.values[move.day]]) : ''
}
/** A table whose rows take goods: without the column that says so, or with other words in it, all of them would count another way. More choices bend nothing. */
function bends(move: Move, was: Table, now: Table | null): boolean {
  if (!now) return true
  const used = new Set([move.link, move.count, move.day, move.when?.field])
  return was.fields.some((one) => { const here = now.fields.find((each) => each.id === one.id); return (used.has(one.id) || (!move.when && !!one.options)) && (here?.type !== one.type || !!one.options?.some((each) => !same(each, here.options?.find((other) => other.id === each.id)))) })
}
/** Goods with papers of their own (`stock/goods.ts`, `store/`, `buying/`): a batch with what it cost and until when it is good, a single piece, a trip, a paper that moves them. */
function papers({ of, was, now }: Change): boolean {
  if (of === 'batch' || of === 'piece' || of === 'trip') return true
  if (of === 'make') return !same(was, now)
  if (of === 'slip') return [was, now].some((one) => ['sent', 'done'].includes((one as StoreSlip | null)?.state ?? '')) && !same(was, now)
  return of === 'buy' && [was, now].some((one) => (one as Buy | null)?.state === 'in') && !same(was, now)
}
/** The columns of products in it that hold money or a number of things: what they are called. However it is written: the number itself, one more or one
 *  less, a count, a batch, what is on its way, a price for some days, a purchase that came in, or a row that takes from the shelf. */
export function figures(box: Pick<Box, 'one' | 'all'>, changes: Change[]): string[] {
  const names = new Set<string>(), stock = (table: Table) => names.add(table.fields.find((one) => one.id === table.stock!.field)?.name ?? table.name)
  for (const one of changes) {
    if (papers(one)) { names.add(box.one('house', 'house')?.lang === 'vi' ? 'Tồn kho' : 'The stock'); continue }
    if (one.of === 'table') { const was = one.was as Table | null, now = one.now as Table | null; if (was?.stock && !same(was.stock, now?.stock)) stock(was); if (was) for (const other of box.all('table')) if (other.stock?.moves.some((move) => move.table === was.id && bends(move, was, now))) stock(other); continue }
    if (one.of === 'rule') { for (const act of (one.now as Rule | null)?.then ?? []) { const when = (one.now as Rule).when, table = act.do === 'set' && 'table' in when ? box.one('table', when.table) : undefined, field = table?.stock && table.fields.find((each) => each.id === (act as { field?: string }).field); if (table && field && counts(table, field)) names.add(field.name) } continue }
    if (one.of !== 'row') continue
    const was = one.was as Row | null, now = one.now as Row | null, table = box.one('table', (now ?? was)?.table)
    if (now && !same(was?.make, now.make)) names.add(box.one('house', 'house')?.lang === 'vi' ? 'Thành phần' : 'Recipe')
    if (table?.stock && now) {
      for (const field of changedIn(table, one)) if (counts(table, field)) names.add(field.name)
      if ((['slips', 'coming', 'lots'] as const).some((key) => !same(was?.[key], now[key]))) stock(table)
      if (!same(was?.deals, now.deals)) names.add(table.fields.find((field) => field.type === 'money')?.name ?? table.name)
    }
    for (const other of box.all('table')) for (const move of other.stock?.moves ?? []) if (move.table === (now ?? was)?.table && took(box, move, was) !== took(box, move, now)) stock(other)
  }
  return [...names]
}
/** For a key that is only for products: what may stay of it, what was left as somebody typed it, and what it may not touch at all. */
export function onlyGoods(box: Pick<Box, 'one' | 'all'>, changes: Change[]): { changes: Change[]; left: string[]; no?: string } {
  const out: Change[] = [], left: string[] = [], ours = new Map<string, unknown>()
  for (const deed of box.all('deed')) if (deed.app && deed.state === 'done') for (const one of deed.changes) if (one.of === 'row' && one.now) for (const [field, value] of Object.entries((one.now as Row).values)) if (!same(value, (one.was as Row | null)?.values[field])) ours.set(`${one.item}/${field}/${JSON.stringify(value)}`, true)
  for (const one of changes) {
    if (one.of === 'file' || one.of === 'folder') { out.push(one); continue }
    const table = one.of === 'row' && one.now && one.was ? box.one('table', (one.now as Row).table) : undefined
    if (!table?.stock) return { changes: [], left, no: 'This key is only for the words and pictures of products that are there already.' }
    const was = one.was as Row, now = one.now as Row, fields = changedIn(table, one), [figure] = figures(box, [one])
    if (figure) return { changes: [], left, no: `This key never changes “${figure}”: what things cost, their prices and how many there are is for a person.` }
    const values = { ...was.values }, stays = fields.filter((field) => { const had = was.values[field.id], empty = had === undefined || had === null || had === '' || (Array.isArray(had) && !had.length); if (empty || ours.has(`${one.item}/${field.id}/${JSON.stringify(had)}`)) { values[field.id] = now.values[field.id]; return false } return true })
    if (stays.length) left.push(`${String(was.values[table.fields[0]!.id] ?? one.item)}: ${stays.map((field) => field.name).join(', ')}`)
    if (stays.length < fields.length) out.push({ ...one, now: { ...now, values } })
  }
  return { changes: out, left }
}

/** One change taken apart by its columns, so that what somebody has touched since does not hold the rest of it back. */
function apart(one: Change, here: unknown): Change[] {
  if (one.of !== 'row' || !one.was || !one.now || stands(one.was, one.now, here)) return [one]
  const was = one.was as Row, now = one.now as Row, rest = ({ values: _values, at: _at, by: _by, ...more }: Row) => more, whole = !same(rest(was), rest(now)), keys = [...new Set([...Object.keys(was.values), ...Object.keys(now.values)])].filter((key) => !same(was.values[key], now.values[key]))
  return whole || keys.length < 2 ? [one] : keys.map((key) => ({ ...one, id: `${one.id}/${key}`, now: { ...was, values: { ...was.values, [key]: now.values[key] } } }))
}
/** Told of a thing, and no work on it: these do not keep it. */
const TOLD_OF = new Set<Kind>(['deed', 'past', 'notice', 'ran', 'job', 'house', 'person', 'snag'])
/** Whether a text holds this very name, and not only a longer one that begins or ends with it. */
function names(text: string, id: string): boolean {
  for (let at = text.indexOf(id); at >= 0; at = text.indexOf(id, at + 1)) if (!/[\w-]/.test(text[at - 1] ?? '') && !/[\w-]/.test(text[at + id.length] ?? '')) return true
  return false
}
/** What it made that something points at now which was not made with it: a remark on a page, an answer under a message, rows in a table, a payment
 *  of a bill. Taken away, that would hang on nothing, so it stays. What the same hand made in other deeds does not count. */
export function leaned(box: Pick<Box, 'all'>, deed: Pick<Deed, 'changes'> & Partial<Pick<Deed, 'by' | 'app'>>): Set<string> {
  const made = new Set(deed.changes.flatMap((one) => (!one.was && one.now ? [one.item] : []))), held = new Set<string>()
  if (!made.size) return held
  const own = new Set(deed.changes.map((one) => `${one.of}/${one.item}`))
  if (deed.by) for (const one of box.all('deed')) if (one.by === deed.by && one.app?.id === deed.app?.id) for (const each of one.changes) if (!each.was) own.add(`${each.of}/${each.item}`)
  for (const kind of KINDS) if (!TOLD_OF.has(kind)) for (const one of box.all(kind)) {
    if (own.has(`${kind}/${one.id}`)) continue
    const text = JSON.stringify(one); for (const id of made) if (!held.has(id) && names(text, id)) held.add(id)
  }
  return held
}
/** What of it stands as it was written, and can be put back; and what somebody has changed since, or built on, which stays with them. */
export function parted(box: Pick<Box, 'one' | 'all'>, deed: Pick<Deed, 'changes'> & Partial<Pick<Deed, 'by' | 'app'>>): { free: Change[]; left: Change[] } {
  const free: Change[] = [], left: Change[] = [], kept = leaned(box, deed)
  for (const one of deed.changes) for (const each of apart(one, box.one(one.of, one.item) ?? null)) (!(!one.was && kept.has(one.item)) && stands(each.was, each.now, box.one(each.of, each.item) ?? null) ? free : left).push(each)
  return { free, left }
}
const MONEY = new Set<Kind>(['payment', 'bill', 'transfer', 'supply'])
/** Taking it back is for a person: one of them said yes to it, or there is a price, a cost or a number of things in it. */
export const forPeople = (box: Pick<Box, 'one' | 'all'>, deed: Pick<Deed, 'by' | 'said' | 'changes' | 'app'>): boolean =>
  (!!deed.said && (!!deed.app || deed.said.by !== deed.by)) || figures(box, deed.changes).length > 0 || deed.changes.some((one) => {
    if (MONEY.has(one.of) || reachOf(one) === 'money') return true
    const row = (one.now ?? one.was) as Row | null, table = one.of === 'row' && row ? box.one('table', row.table) : undefined
    return !!table && table.fields.some((field) => counts(table, field) && !same((one.was as Row | null)?.values[field.id], (one.now as Row | null)?.values[field.id]))
  })
/** Which thing, and of a row which column. */
export const partOf = (one: Change): string => [one.of, one.item, ...(one.of === 'row' && one.id.includes('/') ? [one.id.split('/').at(-1)!] : [])].join('/')
