// origin: a partner's rules, taken over and set on the box. What somebody writes into the cash book: money in or out that has no paper of its own, the
// row that takes a wrong one back, and what there was at the start. Nothing that is written is changed afterwards.
import { linesOf, isDone } from '../bank/books.ts'
import type { Box } from '../base/box.ts'
import { newId, type Bill, type Entry } from '../base/model.ts'
import { inDays } from '../money/sums.ts'
import { monthSays, openDay } from '../profit/closed.ts'
import { dayWords } from '../fields/values.ts'
import { bookOf, byHand, type Row, type Where } from './book.ts'
import { boxesOf, cashDay, safeOff } from './boxes.ts'
import { reasoned, type Because } from '../proof/reasons.ts'

export type Cant = 'amount' | 'heap' | 'day' | 'gone' | 'turned' | 'why' | 'bank'
export interface Said { /** The key of this row: the form makes it when it opens. */ id?: string; dir: 'in' | 'out'; cents: number; where: Where; day: string; heap: string; words: string }
const paper = (box: Box, { id, dir, cents, where, day, heap, words }: Said, more: Partial<Bill> = {}): Bill => ({ id: id ?? newId(), way: dir, number: '', who: '', heap: heap.trim(), ...(where === 'cash' ? { cash: true } : {}), lines: [{ id: newId(), words: words.trim() || heap.trim(), count: 1, price: cents }], tax: '0', currency: box.one('house', 'house')!.currency, sent: day, due: day, state: 'paid', paid: day, by: box.me, at: Date.now(), ...late(box, day, where), ...more })
/** It belongs to a month that is closed, or to a day whose cash was counted: it stands on the first day after it, and says where it came from. */
function late(box: Box, said: string, where: Where): Partial<Bill> {
  const held = where === 'cash' ? cashDay(box, said, inDays(0)) : { day: said }, { day: open, of } = openDay(box, held.day), lang = box.one('house', 'house')!.lang, from = of ? monthSays(of, lang) : held.of && dayWords(held.of, true)
  return from ? { sent: open, due: open, paid: open, ...(held.of ? { of: held.of } : {}), note: `${lang === 'vi' ? 'Chứng từ đến muộn, của' : 'Came late, belongs to'} ${from}` } : {}
}

export const cantWrite = (said: Said): Cant | undefined => (!Number.isSafeInteger(said.cents) || said.cents <= 0 ? 'amount' : !said.heap.trim() ? 'heap' : !said.day || said.day > inDays(0) ? 'day' : undefined)
/** Pressed twice in one breath it is one thing: the second press gets what the first one wrote. */
const TWICE = 2000
export function writeDown(box: Box, said: Said): Cant | Bill {
  const now = paper(box, said), had = box.one('bill', said.id) ?? box.all('bill').find((one) => one.by === now.by && now.at - one.at < TWICE && now.at >= one.at && byHand(one) && !one.turns && one.way === now.way && one.heap === now.heap && one.paid === now.paid && !!one.cash === !!now.cash && one.lines[0]?.price === said.cents && one.lines[0]?.words === now.lines[0]!.words)
  return cantWrite(said) ?? had ?? box.put('bill', now)
}

/** The line of the bank a bill stands beside. */
export const lineFor = (box: Pick<Box, 'all' | 'one'>, bill: string): Entry | undefined => linesOf(box).find((one) => one.did?.acts.some((act) => act.do === 'bill' && act.id === bill) && isDone(box, one))
export function cantTake(box: Pick<Box, 'all' | 'one'>, id: string): Cant | undefined {
  const was = box.one('bill', id)
  if (!was || was.state !== 'paid' || !byHand(was)) return 'gone'
  if (was.turns || box.all('bill').some((one) => one.turns === id && one.state === 'paid')) return 'turned'
  return lineFor(box, id) ? 'bank' : undefined
}
/** It takes back what was there when the safe was counted, so it is a part of that difference. */
const before = (box: Box, was: Bill): Partial<Bill> => { const on = box.one('house', 'house')?.safe?.on, day = was.of ?? was.paid; return was.cash && on && day && day <= on ? { of: day } : {} }
/** Another row of today, the other way round, with the reason. */
export function takeBack(box: Box, id: string, why: string | Because): Cant | Bill {
  const said = reasoned(box.one('house', 'house'), why), stop = cantTake(box, id); if (stop || !said) return stop ?? 'why'
  const was = box.one('bill', id)!, line = was.lines[0]!
  return box.put('bill', paper(box, { dir: was.way === 'in' ? 'out' : 'in', cents: line.price * line.count, where: was.cash ? 'cash' : 'bank', day: inDays(0), heap: was.heap!, words: line.words }, { ...before(box, was), who: was.who, turns: id, note: said.why, reason: said.reason }))
}
export const setOpening = (box: Box, on: string, cash: number, bank: number) => box.patch('house', 'house', { book: { on, cash, bank } })
/** Somebody counted the safe. What the books had there is kept beside it, so a later row never changes what was found. */
export function countSafe(box: Box, cents: number): void { const now = boxesOf(box, bookOf(box), inDays(0)).find((one) => one.kind === 'safe'); if (now && Number.isSafeInteger(cents) && cents >= 0) box.patch('house', 'house', { safe: { on: inDays(0), cents, was: now.now, by: box.me, at: Date.now() } }) }
/** Nobody finds it: the difference is written down as that, today, and the safe is right again. */
export function clearSafe(box: Box, words: string): Cant | Bill {
  const house = box.one('house', 'house')!, off = safeOff(box); if (!off || !house.safe) return 'amount'; if (!words.trim()) return 'why'
  return box.put('bill', paper(box, { dir: off > 0 ? 'in' : 'out', cents: Math.abs(off), where: 'cash', day: inDays(0), heap: house.lang === 'vi' ? 'Chênh lệch tiền mặt' : 'Cash difference', words }, { of: house.safe.on }))
}

/** What a row says about itself: why it was taken back (and by which paper), what the bill said, or the words it came with. */
export function noteOf(box: Box, row: Row) {
  const undo = row.key.startsWith('undone/'), bill = row.of === 'bill' ? box.one('bill', row.id) : undefined
  const correction = !undo && row.taken ? box.one(row.of === 'payment' ? 'payment' : 'bill', row.taken.split('/')[1]) : undefined
  if (row.taken) return { correction, why: correction ? ('note' in correction && correction.note) || ('why' in correction && correction.why) || null : null }
  if (bill?.turns) return { correction, why: bill.note }
  return { correction, why: undo || row.of === 'payment' || row.of === 'count' ? row.words : null }
}
