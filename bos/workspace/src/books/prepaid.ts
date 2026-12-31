// origin: a partner's rules, taken over and set on the box. Costs paid ahead (annual rent, insurance, software licenses, tools/supplies):
// spread over their months by the day with cumulative rounding so monthly parts add up to the exact minor unit,
// dual-control early write-off (company expense or staff reimbursement receivable), and GL-vs-book check. Pure except writes.
import type { Box } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { newId, type Bill, type House, type JournalEntry, type Prepaid } from '../base/model.ts'
import { billSum } from '../money/sums.ts'
import { closedUntil } from '../profit/closed.ts'
import type { Here } from '../profit/earned.ts'
import { balancesAt } from './journal.ts'
import { dayBefore, lastDay, wornBy, type Charge } from './things.ts'

const monthNo = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1
const two = (n: number) => String(n).padStart(2, '0')
const named = (no: number) => `${Math.floor(no / 12)}-${two((no % 12) + 1)}`
const add = <T,>(list: readonly T[], of: (one: T) => number) => list.reduce((n, one) => n + of(one), 0)

/** Amount already allocated before the books began: explicit `openingAllocated`, else straight-line through `book.on` for unbilled items. */
export function beforePrepaid(one: Prepaid, book: House['book']): number {
  if (one.openingAllocated !== undefined) return Math.min(one.cents, Math.max(0, one.openingAllocated))
  return !one.bill && book && one.day <= book.on ? wornBy(one, book.on) : 0
}

/** Cumulative allocated by the end of `day`, never exceeding `one.cents` and stopping the day before an early write-off. */
export function allocatedBy(one: Prepaid, day: string, book?: House['book']): number {
  const stop = one.writtenOff && one.writtenOff.day <= day ? dayBefore(one.writtenOff.day) : day
  const bySchedule = wornBy(one, stop)
  const had = beforePrepaid(one, book)
  return Math.min(one.cents, Math.max(had, bySchedule))
}

/**
 * Each completed month's allocation on its last day, using cumulative rounding so the sum of monthly parts
 * plus `openingAllocated` (plus any early write-off) equals `one.cents` to the exact minor unit.
 * Never allocates future months or months ending after an approved write-off.
 */
export function allocationsOf(one: Prepaid, today: string, book?: House['book']): Charge[] {
  const out: Charge[] = []
  const had = beforePrepaid(one, book)
  const from = !one.bill && book && one.day <= book.on ? book.on : one.day
  const stopDay = one.writtenOff && one.writtenOff.day <= today ? dayBefore(one.writtenOff.day) : today
  if (stopDay < from) return out

  let sum = had
  for (let no = monthNo(from); no <= monthNo(stopDay); no += 1) {
    const month = named(no)
    const end = lastDay(month)
    // Only completed months (end <= stopDay) post their allocation
    if (end > stopDay) break
    const now = Math.min(one.cents, Math.max(sum, wornBy(one, end)))
    if (now > sum) {
      out.push({ month, day: end, cents: now - sum })
      sum = now
    }
    if (sum >= one.cents) break
  }
  return out
}

/** Remaining unallocated value of a paid-ahead cost on `today` (0 before start date or on/after early write-off). */
export function remainingOf(one: Prepaid, today: string, book?: House['book']): number {
  if (today < one.day) return 0
  if (one.writtenOff && one.writtenOff.day <= today) return 0
  const had = beforePrepaid(one, book)
  const allocated = add(allocationsOf(one, today, book), (c) => c.cents)
  return Math.max(0, one.cents - had - allocated)
}

/** Next calendar month's expected allocation for an active item (0 if finished or written off). */
export function nextMonthCharge(one: Prepaid, today: string, book?: House['book']): { month: string; cents: number } | null {
  if (one.writtenOff && one.writtenOff.day <= today) return null
  const rem = remainingOf(one, today, book)
  if (rem <= 0) return null
  const startMonth = today.slice(0, 7) < one.day.slice(0, 7) ? one.day.slice(0, 7) : today.slice(0, 7)
  const end = lastDay(startMonth)
  const had = beforePrepaid(one, book) + add(allocationsOf(one, today, book), (c) => c.cents)
  const target = Math.min(one.cents, Math.max(had, wornBy(one, end)))
  if (target > had) return { month: startMonth, cents: target - had }
  const nextM = named(monthNo(end) + 1)
  const nextTarget = Math.min(one.cents, Math.max(had, wornBy(one, lastDay(nextM))))
  return nextTarget > had ? { month: nextM, cents: nextTarget - had } : null
}

/** All paid-ahead items and the total paid-ahead cents funded by each bill. */
export function prepaidsIn(here: Here): { all: Prepaid[]; bought: Map<string, number> } {
  const all = here.all('prepaid')
  const bought = new Map<string, number>()
  for (const one of all) if (one.bill) bought.set(one.bill, (bought.get(one.bill) ?? 0) + one.cents)
  return { all, bought }
}

/** Side-by-side GL check: sum of remaining values of active paid-ahead items vs GL `prepaid` debit balance. */
export function prepaidGlCheck(here: Here, entries: readonly JournalEntry[], today: string): { bookRemaining: number; glBalance: number; diff: number } {
  const book = here.one('house', 'house')?.book
  const bookRemaining = add(here.all('prepaid'), (one) => remainingOf(one, today, book))
  const glBalance = balancesAt(entries, today).get('prepaid') ?? 0
  return { bookRemaining, glBalance, diff: bookRemaining - glBalance }
}

/** Paid outgoing bills eligible to fund a paid-ahead cost (in house currency, non-purchase). */
export function billsForPrepaid(here: Here): Bill[] {
  const currency = here.one('house', 'house')!.currency
  return here.all('bill')
    .filter((one) => one.way === 'out' && one.state === 'paid' && one.currency === currency && !!one.heap && !one.turns && !one.lines.some((line) => line.buy))
    .sort((a, z) => ((a.paid ?? a.sent) > (z.paid ?? z.sent) ? -1 : 1))
}

export type PrepaidError = 'name' | 'much' | 'closed' | 'gone' | 'done' | 'day' | 'why' | 'own' | 'owner' | 'stale'
export type PrepaidInput = Pick<Prepaid, 'name' | 'day' | 'cents' | 'months' | 'cost'> & { code?: string; bill?: string; openingAllocated?: number }

export function wrongPrepaidInput(here: Here, said: PrepaidInput, id?: string): PrepaidError | undefined {
  if (!said.name.trim() || !said.cost.trim() || !Number.isSafeInteger(said.cents) || said.cents <= 0 || !Number.isInteger(said.months) || said.months < 1 || said.months > 600) return 'name'
  if (said.openingAllocated !== undefined && (!Number.isSafeInteger(said.openingAllocated) || said.openingAllocated < 0 || said.openingAllocated >= said.cents)) return 'name'
  const until = closedUntil(here), had = id ? here.one('prepaid', id) : undefined
  if (had?.writtenOff) return 'done'
  if (until && (said.day <= until || (had && had.day <= until)) && !(had && had.day === said.day && had.cents === said.cents && had.months === said.months && had.cost === said.cost && had.bill === said.bill && had.openingAllocated === said.openingAllocated)) return 'closed'
  if (said.bill) {
    const bill = here.one('bill', said.bill)
    const currency = here.one('house', 'house')?.currency
    if (!bill || bill.way !== 'out' || bill.state !== 'paid' || bill.turns || (currency && bill.currency !== currency)) return 'gone'
    const otherPrepaids = add(here.all('prepaid'), (one) => (one.bill === bill.id && one.id !== id ? one.cents : 0))
    const otherAssets = add(here.all('asset'), (one) => (one.bill === bill.id ? one.cents : 0))
    if (said.cents + otherPrepaids + otherAssets > billSum(bill).net) return 'much'
  }
  return undefined
}

export function setPrepaid(box: Box, said: PrepaidInput, id?: string): PrepaidError | Prepaid {
  const err = wrongPrepaidInput(box, said, id)
  if (err) return err
  const had = id ? box.one('prepaid', id) : undefined
  const { bill, code, openingAllocated, ...rest } = said
  return box.put('prepaid', {
    ...(had?.asks ? { asks: had.asks } : {}),
    ...(had?.steps ? { steps: had.steps } : {}),
    id: had?.id ?? newId(),
    ...rest,
    name: said.name.trim(),
    cost: said.cost.trim(),
    ...(code?.trim() ? { code: code.trim() } : {}),
    ...(bill ? { bill } : {}),
    ...(openingAllocated !== undefined && openingAllocated > 0 ? { openingAllocated } : {}),
    by: had?.by ?? box.me,
    at: had?.at ?? Date.now(),
  })
}

/** Remaining unallocated value just before a write-off effective date (matches `allocationsOf`'s `dayBefore` cutoff). */
function unallocatedBeforeWriteOff(one: Prepaid, writeOffDay: string, book?: House['book']): number {
  const allocated = add(allocationsOf(one, dayBefore(writeOffDay), book), (c) => c.cents)
  return Math.max(0, one.cents - beforePrepaid(one, book) - allocated)
}

/** Propose an early write-off of a paid-ahead cost (broken/lost/ended). Awaits owner approval. */
export function proposePrepaidWriteOff(
  box: Box,
  id: string,
  said: { day: string; borneBy: 'company' | 'reimbursement'; reason: string },
  today: string,
): PrepaidError | Prepaid {
  const one = box.one('prepaid', id)
  if (!one) return 'gone'
  if (one.writtenOff) return 'done'
  if (!said.reason.trim()) return 'why'
  if (said.day > today || said.day < one.day) return 'day'
  const until = closedUntil(box)
  if (until && said.day <= until) return 'closed'

  const book = box.one('house', 'house')?.book
  const remaining = unallocatedBeforeWriteOff(one, said.day, book)
  if (remaining <= 0) return 'done'

  return box.put('prepaid', {
    ...one,
    asks: { kind: 'writeoff', day: said.day, borneBy: said.borneBy, remaining, reason: said.reason.trim(), by: box.me, at: Date.now() },
    steps: one.steps ?? [],
  })
}

/** Owner approves or rejects (with mandatory reason) a pending early write-off. A second person is optional. */
export function answerPrepaidWriteOff(
  box: Box,
  id: string,
  yes: boolean,
  why = '',
  _today = '',
): PrepaidError | Prepaid {
  const one = box.one('prepaid', id)
  const asks = one?.asks
  if (!one || !asks) return 'gone'
  if (asks.by === box.me && (!isOwner(box.one('person', box.me)) || box.one('house', 'house')?.ledger?.separateWriteOffApproval)) return 'own'
  if (!isOwner(box.one('person', box.me))) return 'owner'
  if (!yes && !why.trim()) return 'why'

  const at = Date.now()
  const { asks: _drop, ...rest } = one
  const stepBase = { kind: 'writeoff' as const, day: asks.day, borneBy: asks.borneBy, remaining: asks.remaining, reason: asks.reason, by: asks.by, at: asks.at }
  if (!yes) {
    return box.put('prepaid', { ...rest, steps: [...(one.steps ?? []), { ...stepBase, no: { by: box.me, at, why: why.trim() } }] })
  }

  const until = closedUntil(box)
  if (until && asks.day <= until) return 'closed'
  const book = box.one('house', 'house')?.book
  const currentRemaining = unallocatedBeforeWriteOff(one, asks.day, book)
  if (currentRemaining !== asks.remaining || currentRemaining <= 0) return 'stale'

  return box.put('prepaid', {
    ...rest,
    writtenOff: { day: asks.day, borneBy: asks.borneBy, remaining: currentRemaining, reason: asks.reason, proposedBy: asks.by, approvedBy: box.me, at },
    steps: [...(one.steps ?? []), { ...stepBase, yes: { by: box.me, at } }],
  })
}
