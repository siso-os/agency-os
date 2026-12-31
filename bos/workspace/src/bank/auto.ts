// Ingestion is already durable. Each booking has its own reversible write under the feed's serial writer.
import type { Box } from '../base/box.ts'
import type { Account, Entry } from '../base/model.ts'
import { closedUntil } from '../profit/closed.ts'
import { dayKey } from '../fields/values.ts'
import { onBill, tillOf } from '../order-rules/pay.ts'
import { book, waiting, type Asked } from './books.ts'

export const FEED_ACTOR = 'system:bank_feed'
// Older installations used the owner's account-wide switch for both files and feeds.
export const automatic = (account: Account) => account.autoFeed === true || (account.autoFeed === undefined && account.alone === true)

function exact(box: Box, { entry, guesses }: Asked, today: string) {
  const [guess] = guesses, until = closedUntil(box) ?? ''
  if (!entry.fed || !entry.mark || entry.cents <= 0 || entry.did || entry.was?.length || entry.on <= until || entry.on > today || entry.refIssue) return
  if (guesses.length !== 1 || !guess?.sure || !guess.acts.length || guess.habit) return
  const till = tillOf(box)
  for (const act of guess.acts) {
    if (act.do !== 'pay' || act.of !== 'bill') return
    const bill = box.one('bill', act.id)
    if (!bill || bill.state !== 'sent' || bill.way !== 'in' || bill.sent <= until || bill.sent > entry.on || onBill(till, bill).left !== act.cents) return
    // Scores in the general matcher are ranking points. Only an actual invoice reference plus the exact balance qualifies here.
    if (!bill.number || !guess.why.some(reason => reason.say === 'number' && reason.about === bill.number)) return
    if (guess.acts.length === 1 && !entry.words.toUpperCase().split(/[^\p{L}\p{N}-]+/u).includes(bill.number.toUpperCase())) return
    if (box.all('transit').some(one => !one.off && one.how === 'carrier' && (one.bill === bill.id || (!!bill.order && one.order === bill.order)))) return
    if (bill.order && box.all('parcel').some(one => one.order === bill.order && one.cod > 0)) return
  }
  return guess.acts
}

export async function settleFeed(box: Box, account: Account, made: Entry[], now: number) {
  if (!made.length || !automatic(account)) return
  const ids = new Set(made.map(line => line.id))
  for (const asked of waiting(box, account.id)) {
    if (!ids.has(asked.entry.id)) continue
    const actions = exact(box, asked, dayKey(now))
    if (!actions || book(box, asked.entry, actions, { alone: true, by: FEED_ACTOR })) continue
    // A refused transaction rolls back only this booking. The original statement and other lines remain available.
    if ((await box.settled()).state === 'waiting') break
  }
}
