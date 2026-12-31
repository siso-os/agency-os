// origin: a partner's posting run and trial balance, taken over and set on the box. The journal: what stands in it, and what has still to be written. It is only
// added to. Each night takes every paper as it is today, holds it against what was written for it, and writes the difference: nothing, when nothing changed.
// Nobody writes an entry by hand, for whoever keeps the books reckons them again before they are taken (`wrongJournal`). Pure.
import type { Change, Journal, JournalEntry } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { closedUntil } from '../profit/closed.ts'
import type { Here } from '../profit/earned.ts'
import type { Span } from '../profit/period.ts'
import { accountsOf, type Account, type Sort } from './accounts.ts'
import { papersOf, whatOf, type Line, type Paper } from './papers.ts'

/** An entry with its number, `12-3`; one that is not written yet has none. */
export interface Entry extends JournalEntry { no?: string }
const nextDay = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10), sorted = (lines: Line[]): Line[] => lines.filter(([, cents]) => cents).sort(([a], [z]) => (a < z ? -1 : 1))
const runsOf = (here: Here) => [...here.all('journal')].sort((a, z) => Number(a.id) - Number(z.id))

/** Exact integer double-entry invariant: every posting line is a safe integer and debits minus credits equals 0. */
export function isBalanced(entry: Pick<JournalEntry, 'lines'>): boolean {
  let total = 0n
  for (const [, cents] of entry.lines) {
    if (!Number.isSafeInteger(cents)) return false
    total += BigInt(cents)
  }
  return total === 0n
}

/** Fail closed at write time if a journal entry is not balanced in exact integer arithmetic. */
export function assertBalanced(entry: Pick<JournalEntry, 'paper' | 'lines'>): void {
  let total = 0n
  for (const [, cents] of entry.lines) {
    if (!Number.isSafeInteger(cents)) throw new Error(`Unbalanced journal entry ${entry.paper}: non-integer amount ${String(cents)}`)
    total += BigInt(cents)
  }
  if (total !== 0n) throw new Error(`Unbalanced journal entry ${entry.paper}: off by ${total}`)
}

interface Had { own: string; net: Map<string, number> }
/** What every paper has to its name already. */
function hadOf(runs: readonly Journal[]): Map<string, Had> {
  const by = new Map<string, Had>()
  for (const run of runs) for (const one of run.entries) { const own = one.own ?? one.day, had = by.get(one.paper) ?? { own, net: new Map() }; had.own = own; for (const [to, cents] of one.lines) had.net.set(to, (had.net.get(to) ?? 0) + cents); by.set(one.paper, had) }
  return by
}
/** Papers of a month that is closed go into the first open one. But what was there as it closed is written into it still: the first night after that does so, and seals it. */
const sealed = (here: Here, runs: readonly Journal[]): string | undefined => { const now = closedUntil(here), last = runs.reduce<string | undefined>((day, one) => (one.closed && (!day || one.closed > day) ? one.closed : day), undefined); return now && last ? (now < last ? now : last) : undefined }

/** What has to be written so that the journal says what the papers say. `upto`: papers of that day and later wait, unless something stands there for them already. */
export function missing(here: Here, papers: readonly Paper[], upto: string, pay = true): JournalEntry[] {
  const runs = runsOf(here), had = hadOf(runs), shut = sealed(here, runs), out: JournalEntry[] = [], there = new Set<string>()
  const open = (own: string) => (shut && own <= shut ? nextDay(shut) : own), write = (paper: string, own: string, lines: Line[]) => { const day = open(own); if (lines.length) { assertBalanced({ paper, lines }); out.push({ paper, day, ...(day === own ? {} : { own }), lines }) } }
  const less = (net: ReadonlyMap<string, number>, turn: 1 | -1): Line[] => sorted([...net].map(([to, cents]) => [to, cents * turn]))
  for (const { key, day, lines } of papers) {
    there.add(key); const was = had.get(key)
    if (!was) { if (day < upto) write(key, day, lines); continue }
    // It went to another day: it leaves the one it stood on, and stands on the other.
    if (was.own !== day && open(was.own) !== open(day)) { write(key, was.own, less(was.net, -1)); write(key, day, lines); continue }
    const now = new Map(was.net); for (const [to, cents] of was.net) now.set(to, -cents); for (const [to, cents] of lines) now.set(to, (now.get(to) ?? 0) + cents)
    write(key, day, less(now, 1))
  }
  // Whoever may not see what people are paid does not know whether that changed: it stays as it was written.
  for (const [key, was] of had) if (!there.has(key) && (pay || whatOf(key) !== 'pay')) write(key, was.own, less(was.net, -1))
  return out.sort((a, z) => (a.day < z.day ? -1 : a.day > z.day ? 1 : a.paper < z.paper ? -1 : 1))
}

/** The pages of tonight, one for each month there is something to write in. */
export function nextRuns(here: Here, upto: string, by: string, at: number, today = upto): Journal[] {
  const all = missing(here, papersOf(here, today), upto), months = new Map<string, JournalEntry[]>(), runs = runsOf(here), closed = closedUntil(here); for (const one of all) { const month = one.day.slice(0, 7), had = months.get(month); if (had) had.push(one); else months.set(month, [one]) }
  const pages = [...months.values()]
  // A month was closed since: that is written down even when nothing else is, for it seals it.
  if (!pages.length && closed && closed !== sealed(here, runs)) pages.push([])
  const from = Number(runs.at(-1)?.id ?? 0)
  return pages.map((entries, n) => { for (const entry of entries) assertBalanced(entry); return { id: String(from + n + 1), upto, ...(closed ? { closed } : {}), entries, by, at } })
}
/** An entry somebody made up, a page that was changed or taken away, or one that another was faster with. */
export function wrongJournal(here: Here, changes: readonly Change[], today: string): boolean {
  const pages = changes.filter((one) => one.of === 'journal'); if (!pages.length) return false
  if (pages.some((one) => one.was || !one.now)) return true
  const now = pages.map((one) => one.now as Journal), { upto } = now[0]!; if (upto > today) return true
  if (now.some((page) => !Array.isArray(page.entries) || page.entries.some((entry) => !isBalanced(entry)))) return true
  try { return !same(nextRuns(here, upto, '', 0, today), now.map((one) => ({ ...one, by: '', at: 0 }))) } catch { return true }
}

/** All that stands in the journal and what tonight will add, the oldest first: as if it had been written this minute. */
export function entriesOf(here: Here, today: string, { pay = true }: { pay?: boolean } = {}): Entry[] {
  const kept = runsOf(here).flatMap((run) => run.entries.map((one, n): Entry => ({ ...one, no: `${run.id}-${n + 1}` })))
  return [...kept, ...missing(here, papersOf(here, today, { pay }), '9999-12-31', pay)].sort((a, z) => (a.day < z.day ? -1 : a.day > z.day ? 1 : 0))
}
export function balancesAt(entries: readonly JournalEntry[], until: string): Map<string, number> { const by = new Map<string, number>(); for (const one of entries) if (one.day <= until) for (const [to, cents] of one.lines) by.set(to, (by.get(to) ?? 0) + cents); return by }

export interface TrialRow { no: string; name: string; sort: Sort; /** What stood there before, what came to either side, and what stands there. */ first: number; debit: number; credit: number; last: number }
export interface Trial { rows: TrialRow[]; sums: { debit: number; credit: number; /** Of what stands there at the end. */ has: number; owes: number }; /** Nothing, or something is wrong. */ off: number }
export function trialOf(here: Here, entries: readonly JournalEntry[], span: Span): Trial {
  const accounts = accountsOf(here), by = new Map<string, TrialRow>()
  for (const one of entries) { if (one.day > span.until) continue; for (const [to, cents] of one.lines) { const { no, name, sort } = accounts.of(to), row = by.get(no) ?? { no, name, sort, first: 0, debit: 0, credit: 0, last: 0 }; if (one.day < span.from) row.first += cents; else if (cents > 0) row.debit += cents; else row.credit -= cents; row.last += cents; by.set(no, row) } }
  const rows = [...by.values()].filter((one) => one.first || one.debit || one.credit || one.last).sort((a, z) => (a.no < z.no ? -1 : 1)), sum = (of: (one: TrialRow) => number) => rows.reduce((n, one) => n + of(one), 0)
  return { rows, sums: { debit: sum((one) => one.debit), credit: sum((one) => one.credit), has: sum((one) => Math.max(0, one.last)), owes: sum((one) => Math.max(0, -one.last)) }, off: sum((one) => one.last) }
}
/** One account in some days: what stood there, each entry with what it did to it and what stood there after, and what stands there now. `others`: where the rest of it went. */
export interface AccountRow { entry: Entry; cents: number; left: number; others: Account[] }
export interface AccountPage { account?: Account; first: number; last: number; rows: AccountRow[] }
export function accountPage(here: Here, entries: readonly Entry[], no: string, span: Span): AccountPage {
  const accounts = accountsOf(here), rows: AccountRow[] = []; let left = 0, first = 0
  for (const entry of entries) {
    if (entry.day > span.until) continue
    const mine = entry.lines.filter(([to]) => accounts.of(to).no === no), cents = mine.reduce((n, [, one]) => n + one, 0); if (!mine.length) continue
    left += cents; if (entry.day < span.from) { first = left; continue }
    rows.push({ entry, cents, left, others: [...new Map(entry.lines.map(([to]) => accounts.of(to)).filter((one) => one.no !== no).map((one) => [one.no, one])).values()] })
  }
  const account = accounts.no(no); return { ...(account ? { account } : {}), first, last: left, rows }
}
