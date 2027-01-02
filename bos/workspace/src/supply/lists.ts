// origin: a partner's supplier page, taken over as code and set on the box. A supplier's price list or stock list comes in: what is on it now takes the place of what was, and what is different
// since the last time is written down line by line. One that looks wrong is held (`hold.ts`).
import type { Box } from '../base/box.ts'
import { newId, type Supply, type SupplyChange, type SupplyLine, type SupplyRead } from '../base/model.ts'
import type { List } from './read.ts'
import { compare, feederOf, guarded } from './review.ts'
import { hasIt } from './work.ts'

export const READS = 30
export const DEFAULT_POLL_INTERVAL_MS = 30 * 60 * 1000
const CHANGES = 500
/** What is different, the lines in the order they stand now and those that are gone behind them. Nothing: it is all as it was. */
export function changed(was: readonly SupplyLine[], now: readonly SupplyLine[], at: number): SupplyChange[] {
  const had = new Map(was.map((one) => [one.code, one])), left = new Set(had.keys()), out: SupplyChange[] = []
  const put = (one: SupplyLine, what: SupplyChange['what'], more: Pick<SupplyChange, 'was' | 'now'> = {}) => out.push({ id: `${at}.${out.length}`, at, code: one.code, name: one.name, what, ...Object.fromEntries(Object.entries(more).filter(([, value]) => value !== undefined)) })
  for (const one of now) {
    const before = had.get(one.code); left.delete(one.code); if (!before) { put(one, 'new', { now: one.left ?? one.said }); continue }
    const then = hasIt(before), here = hasIt(one), count = { was: before.left ?? before.said, now: one.left ?? one.said }
    if (then !== false && here === false) put(one, 'out', count); else if (then === false && here !== false) put(one, 'back', count); else if (one.left !== before.left) put(one, 'left', count)
    if (one.price !== before.price && (one.price !== undefined || before.price !== undefined)) put(one, 'price', { was: before.price, now: one.price })
    if (one.due !== before.due) put(one, 'due', { was: before.due, now: one.due })
  }
  for (const code of left) put(had.get(code)!, 'gone', { was: had.get(code)!.left ?? had.get(code)!.said })
  return out
}
/** The list as it stands with this read in it. */
export function readInto(one: Supply, list: Pick<List, 'lines' | 'odd' | 'map' | 'currency' | 'prices' | 'needsUnit'> & Partial<Pick<List, 'malformed'>>, { by, fed, at, file, replaceList, id = newId() }: { by: string; /** Who stands behind it, when it is not whoever takes it in. */ fed?: string; at: number; file?: string; replaceList?: boolean; id?: string }): Supply {
  if (list.needsUnit?.length) throw new Error('unit')
  const replace = replaceList ?? !compare(one, list.lines).isPartialList
  if (!replace && one.currency !== list.currency) throw new Error('currency')
  // A price-only supplement says nothing about stock. Keep its original observation date.
  const stock = new Map(one.lines.map(line => [line.code, line]))
  const supplement = !replace && list.prices && !one.prices
  const incoming = supplement ? list.lines.map(line => {
    const old = stock.get(line.code)
    return old ? { ...line, left: old.left, has: old.has, said: old.said, seenAt: old.seenAt ?? one.read } : line
  }) : list.lines
  const result = guarded(one, incoming, list.currency, id, at, replace, by, fed ?? (by === 'server' ? feederOf(one) : undefined))
  const read: SupplyRead = { id, replaceList: replace, at, by, many: list.lines.length, ...(file ? { file } : {}), ...(list.odd.length ? { odd: list.odd.length } : {}) }, news = one.read === undefined ? [] : changed(one.lines, result.lines, at), { ask: _ask, held: _held, starMalformed: _malformed, ...left } = one
  return { ...left, ...result, map: list.map, currency: list.currency, ...((list.prices && !supplement) || one.prices ? { prices: true } : {}), ...(list.malformed?.length ? { starMalformed: list.malformed } : {}), read: at, reads: [...one.reads, read].slice(-READS), changes: [...one.changes, ...news].slice(-CHANGES) }
}
/** It could not be read: what it said the last time stays, and why is written beside it. */
export function readWrong(one: Supply, wrong: string, { by, at }: { by: string; at: number }): Supply { const { ask: _ask, ...left } = one; return { ...left, reads: [...one.reads, { id: newId(), at, by, many: 0, wrong }].slice(-READS) } }

export type New = Pick<Supply, 'name' | 'seller' | 'way'> & Partial<Pick<Supply, 'url' | 'days'>>
export function addList(box: Box, made: New, list: List, file?: string): Supply { const at = Date.now(); return box.put('supply', readInto({ id: newId(), currency: list.currency, lines: [], reads: [], changes: [], by: box.me, at, ...made }, list, { by: box.me, at, ...(file ? { file } : {}) })) }
export function renewList(box: Box, id: string, list: List, file?: string, replaceList?: boolean): Supply | undefined { const one = box.one('supply', id); return one && box.put('supply', readInto(one, list, { by: box.me, replaceList, at: Date.now(), ...(file ? { file } : {}) })) }

export type Health = 'ok' | 'old' | 'wrong' | 'off'
/** How a list is: not used, not to be read the last time, older than it may be, or well. */
export function healthOf(one: Supply, now: number): Health { return one.off ? 'off' : one.held || (one.reads.at(-1)?.wrong && !one.reads.at(-1)!.no) ? 'wrong' : one.days !== undefined && one.read !== undefined && now - one.read > one.days * 86_400_000 ? 'old' : 'ok' }
/** Since when it cannot be read: the first of the bad ones in a row. */
export const wrongSince = (one: Supply): number | undefined => { let at: number | undefined; for (const read of [...one.reads].reverse()) { if (!read.wrong || read.no) break; at = read.at } return at }
