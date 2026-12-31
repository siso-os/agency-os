// Who sees which client. Every answer a page gives (rows, counts, totals, search, news) is made from what is left after
// the hidden clients are taken out, so nothing on it can say that they exist.
import { fold } from '../base/fold.ts'
import { clock, idOf, must } from './refusal.ts'

export type Member = Readonly<{ id: string; active: boolean; /** Sees every client: an owner. Said outright, never guessed. */ all?: boolean }>
export type Assignment = Readonly<{ member: string; client: string; from: number; /** The first moment it no longer holds. */ until?: number }>
/** Something that belongs to clients. A row of two clients needs both. `shared` marks what the whole team may see. */
export type Owned = Readonly<{ id: string; clients: readonly string[]; shared?: boolean }>
export type Money = Readonly<{ currency: string; amountMinor: bigint }>

export type Scope = Readonly<{ member: string; active: boolean; all: boolean; clients: ReadonlySet<string> }>

/** What a member sees at this moment. Work it out for each request: a kept scope outlives the assignment it came from. */
export function scopeOf(member: Member, assignments: readonly Assignment[], now: number): Scope {
  idOf(member.id, 'member'); clock(now)
  const mine = member.active ? assignments.filter(one => one.member === member.id && one.from <= now && (one.until === undefined || now < one.until)) : []
  return Object.freeze({ member: member.id, active: member.active, all: member.active && member.all === true, clients: new Set(mine.map(one => one.client)) })
}

/** A row that names no client and is not marked shared is hidden: somebody forgot to say whose it is. */
export function sees(scope: Scope, row: Owned): boolean {
  if (scope.all) return true
  if (row.clients.length === 0) return row.shared === true && scope.active
  return row.clients.every(client => scope.clients.has(client))
}

export const visible = <T extends Owned>(scope: Scope, rows: readonly T[]): T[] => rows.filter(row => sees(scope, row))

/** One row. A hidden one and one that was never there give the same answer. */
export const open = <T extends Owned>(scope: Scope, rows: readonly T[], id: string): T | null => visible(scope, rows).find(row => row.id === id) ?? null

export const count = (scope: Scope, rows: readonly Owned[]): number => visible(scope, rows).length

/** Totals by currency. A currency only hidden clients use is not in the answer, not even as zero. */
export function totals<T extends Owned>(scope: Scope, rows: readonly T[], money: (row: T) => Money): Map<string, bigint> {
  const sums = new Map<string, bigint>()
  for (const row of visible(scope, rows)) {
    const { currency, amountMinor } = money(row)
    must(typeof amountMinor === 'bigint', 'BAD_MONEY', 'A total needs whole minor units')
    sums.set(currency, (sums.get(currency) ?? 0n) + amountMinor)
  }
  return sums
}

export type Found<T> = Readonly<{ hits: readonly T[]; total: number; /** The id to go on from. */ next: string | null }>

/** Search and lists. The hidden rows go before anything is matched, counted or cut into pages, so a page is never short, a
 *  total never off and a cursor never points at a row the reader may not see. */
export function search<T extends Owned>(scope: Scope, rows: readonly T[], words: string, text: (row: T) => string, page: { limit?: number; after?: string } = {}): Found<T> {
  const limit = page.limit ?? 20
  must(Number.isSafeInteger(limit) && limit > 0 && limit <= 200, 'BAD_PAGE', 'A page holds 1 to 200 rows')
  const asked = fold(words).split(/\s+/).filter(Boolean)
  const found = visible(scope, rows).filter(row => { const at = fold(text(row)); return asked.every(word => at.includes(word)) })
  const start = page.after === undefined ? 0 : found.findIndex(row => row.id === page.after) + 1
  // An unknown cursor and a hidden one say the same.
  must(page.after === undefined || start > 0, 'BAD_CURSOR', 'This list has moved on. Start it again')
  const hits = found.slice(start, start + limit)
  return { hits, total: found.length, next: start + limit < found.length ? hits.at(-1)!.id : null }
}

export type Notice = Owned & Readonly<{ at: number; read?: boolean }>

/** The news of one member, newest first, with a badge that counts only what is in it. */
export function feed<T extends Notice>(scope: Scope, notices: readonly T[]): Readonly<{ items: readonly T[]; unread: number }> {
  const items = visible(scope, notices).sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1))
  return { items, unread: items.filter(one => !one.read).length }
}
