// origin: a partner's buying, taken over as code and set on the box. What is still owed on a purchase, and which request to pay it stands in. A request
// is a bill we were sent (`money/`), one line for each purchase, so who may agree to it is what it is for every other bill. Pure.
import type { World } from '../base/line.ts'
import type { Bill, Buy } from '../base/model.ts'
import type { BuyCredit } from './kinds.ts'
import { backsBy, backSum, type Back } from './back.ts'
import { activeBuyCredits, buyCreditSum } from './credits.ts'
import { sumOf } from './sums.ts'
import { unevenBuys } from './uneven.ts'

/** A request a purchase stands in. `asked`: it waits for a yes, or for the money to leave. */
export interface Ask { bill: string; number: string; state: 'asked' | 'agreed' | 'paid'; amount: number }
/** One request takes this many purchases at most. */
export const MOST = 100

const ORDER = { asked: 0, agreed: 1, paid: 2 } as const
/** Purchase → the requests it stands in, those that wait first, then the newest. A cancelled one is not there: the debt is as it was. */
export function asksBy(bills: readonly Bill[]): Map<string, Ask[]> {
  const all = new Map<string, Ask[]>()
  for (const bill of [...bills].sort((a, z) => z.at - a.at)) {
    if (bill.way !== 'out' || bill.state === 'void' || bill.state === 'draft') continue
    for (const line of bill.lines) if (line.buy) all.set(line.buy, [...(all.get(line.buy) ?? []), { bill: bill.id, number: bill.number, state: bill.state === 'paid' ? 'paid' : bill.yes ? 'agreed' : 'asked', amount: Math.round(line.price * line.count) }])
  }
  for (const [id, asks] of all) all.set(id, asks.sort((a, z) => ORDER[a.state] - ORDER[z.state]))
  return all
}
export interface Owed { all: number; /** Paid at once, and since. */ paid: number; /** Still to pay, whoever has been asked already. */ owes: number; /** Of that, somebody has been asked for so much. */ waits: number; /** Days past the day it was due. */ late: number; asks: Ask[]; /** Sent back to them, and taken off already. */ backs: Back[]; /** Supplier rebates / credit notes applied (no cash moved). */ credits: BuyCredit[]; /** More was paid than it comes to now: they owe us that. */ spare: number }
export const daysPast = (due: string, today: string) => Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${due}T12:00:00Z`)) / 86_400_000)
export function owedOn(buy: Buy, asks: readonly Ask[] = [], today: string, backs: readonly Back[] = []): Owed {
  const credits = activeBuyCredits(buy.credits), left = sumOf(buy).all - backSum(backs) - buyCreditSum(buy.credits), all = Math.max(0, left), since = asks.reduce((n, one) => (one.state === 'paid' ? n + one.amount : n), 0), paid = (buy.paid?.cents ?? 0) + since, owes = buy.state === 'in' ? Math.max(0, all - paid) : 0
  return { all, paid, owes, waits: asks.reduce((n, one) => (one.state === 'paid' ? n : n + one.amount), 0), late: owes && buy.due ? Math.max(0, daysPast(buy.due, today)) : 0, asks: [...asks], backs: [...backs], credits, spare: buy.state === 'in' ? Math.max(0, paid - left) : 0 }
}
/** It can be ticked while something is owed on it that nobody has been asked for: one debt, one request. */
export const canAsk = (owed: Owed): boolean => owed.owes > 0 && owed.waits === 0
/** A part of it: more than nothing, and no more than is owed. */
export const partWrong = (amount: number | null, owes: number): 'empty' | 'over' | null => (amount === null || amount <= 0 ? 'empty' : amount > owes ? 'over' : null)
/** A purchase this request asks more for than is still owed on it and in no other request: it was paid, cancelled, put right or asked for by somebody else
 *  since the list was read. Nor one whose entries do not add up (`uneven.ts`). Nobody files or agrees to a debt that is not there. */
export function staleIn(world: Pick<World, 'all' | 'one'>, bill: Pick<Bill, 'id' | 'lines'> & Partial<Pick<Bill, 'row' | 'who' | 'currency'>>): string | undefined {
  const wants = new Map<string, number>(); for (const line of bill.lines) if (line.buy) wants.set(line.buy, (wants.get(line.buy) ?? 0) + Math.round(line.price * line.count))
  if (!wants.size) return undefined
  const backs = backsBy(world)
  const uneven = unevenBuys(world, [...wants.keys()].flatMap((id) => world.one('buy', id) ?? []), { backs }); if (uneven.size) return [...uneven.keys()][0]
  const asks = asksBy(world.all('bill').filter((one) => one.id !== bill.id && one.lines.some((line) => line.buy && wants.has(line.buy))))
  return [...wants].find(([id, sum]) => { const buy = world.one('buy', id), owed = buy && owedOn(buy, asks.get(id), '', backs.get(id)); return !buy || !owed || (bill.currency !== undefined && bill.currency !== buy.currency) || (bill.row !== undefined ? bill.row !== buy.from : bill.who !== undefined && bill.who !== buy.who) || sum > owed.owes - owed.waits })?.[0]
}
/** When it has to be paid: its day has gone by, it falls in this month, or it can wait. One without a day can wait. */
export type Heap = 'late' | 'month' | 'later'
export const heapOf = (due: string | undefined, late: number, today: string): Heap => (late > 0 ? 'late' : due && due.slice(0, 7) <= today.slice(0, 7) ? 'month' : 'later')
/** What has to be paid first stands first: the longest late, then the next day to come, and those without a day last. */
export const byDue = (a: Pick<Buy, 'due' | 'day'>, z: Pick<Buy, 'due' | 'day'>): number => (a.due ?? '9').localeCompare(z.due ?? '9') || a.day.localeCompare(z.day)
