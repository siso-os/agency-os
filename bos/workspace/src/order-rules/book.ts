// origin: siso build. The cash book. Every payment is written on two sides that are equal, where the money is and whose it is, so all of
// it together is always nothing. The ledger is SISO Bedrock's (`packages/business-core`, brought in with `siso adopt`): it refuses what is not
// equal, is no whole number of cents or is there twice. Kept nowhere: it is read off the payments each time.
import { emptyLedger, postEntry, trialBalance, type JournalEntry, type Ledger } from '../server/foundation.ts'
import type { Payment, PayWay } from '../base/model.ts'

/** Where money can be, `customers`: what we have of theirs, less than nothing in the book, and `rounding`: what the smallest coin made of it. */
export type Account = PayWay | 'customers' | 'rounding'
export const WAYS: PayWay[] = ['cash', 'card', 'transfer', 'other']
/** What lay in the hand, what it counts for, and between them what rounding made: less than nothing stands on the other side. */
const entryOf = ({ id, dir, way, amount, round = 0, currency }: Payment): JournalEntry => {
  const come = dir === 'in' ? 1 : -1, sides: [Account, number][] = [[way, (amount + round) * come], ['customers', -amount * come], ['rounding', -round * come]]
  return { id, currency, lines: sides.flatMap(([account, n]) => (n ? [{ account, ...(n > 0 ? { debitMinor: n } : { creditMinor: -n }) }] : [])) }
}
export const bookOf = (payments: Payment[], currency: string): Ledger => payments.reduce((book, one) => postEntry(book, entryOf(one)), emptyLedger(currency))
/** An imported line that Bedrock cannot post stays in the order history and
 * the owner's trouble list. Do not round it or invent a balancing payment. */
export function readableBook(payments: Payment[], currency: string) {
  try { return bookOf(payments, currency) } catch {
    return bookOf(payments.filter(one => {
      try { bookOf([one], currency); return true } catch { return false }
    }), currency)
  }
}
export const balance = (book: Ledger, account: Account): number => book.balances.get(account) ?? 0
export const trial = trialBalance

/** Check an actual posting, never the outstanding invoice balance. A partial refund
 * is independent. Only an explicit reversal must cancel the original exactly. */
export function balances(one: Payment, find: (id: string) => Payment | undefined): boolean {
  const { amount, round = 0, given, way, dir, turns } = one
  if (!Number.isSafeInteger(amount) || amount <= 0 || !WAYS.includes(way) || (dir !== 'in' && dir !== 'back')) return false
  if (!Number.isSafeInteger(round) || amount + round < 0 || (round && way !== 'cash')) return false
  if (given !== undefined && (way !== 'cash' || dir !== 'in' || !Number.isSafeInteger(given) || given < amount + round)) return false
  try {
    const posting = bookOf([one], one.currency)
    if (trial(posting) !== 0 || balance(posting, way) !== (amount + round) * (dir === 'in' ? 1 : -1)) return false
    if (!turns) return true
    const was = find(turns)
    if (!was || was.turns || was.dir === dir || was.way !== way || was.currency !== one.currency || was.order !== one.order || was.bill !== one.bill) return false
    const pair = bookOf([was, one], one.currency)
    return trial(pair) === 0 && [...pair.balances.values()].every(value => value === 0)
  } catch { return false }
}

export class PaymentImbalance extends Error {
  constructor(row: string) { super('payment/' + row) }
}

/** Imported history stays readable. Report it in the owner's existing protection
 * row, recomputing from current records so a repair clears the warning. */
export function paymentTrouble(payments: Payment[]) {
  const rows = new Map(payments.map(one => [one.id, one]))
  const reversed = new Set<string>()
  return payments.filter(one => {
    if (!balances(one, id => rows.get(id))) return true
    if (!one.turns) return false
    if (reversed.has(one.turns)) return true
    reversed.add(one.turns)
    return false
  }).map(one => {
    const where = 'payment/' + one.id + (one.turns ? ' ↔ payment/' + one.turns : '')
    return { alert: true, en: 'Check the cash book · ' + where, vi: 'Kiểm tra sổ quỹ · ' + where }
  })
}
