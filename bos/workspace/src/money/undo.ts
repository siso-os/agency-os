// origin: siso build. It was said to be paid and was not. The bill waits for its money again, and says who took that back, when, and why: nobody has to ask what
// happened to the money that stood in the book.
import type { Box } from '../base/box.ts'
import { newId, type Bill, type Undone } from '../base/model.ts'
import { OTHER, reasoned, type Because } from '../proof/reasons.ts'

export function undoneOf(box: Pick<Box, 'one' | 'me'>, bill: Bill, said: string | Because): Undone[] {
  const vi = box.one('house', 'house')?.lang === 'vi', why = reasoned(box.one('house', 'house'), said) ?? { reason: OTHER, why: vi ? 'Ghi nhầm' : 'Written by mistake' }
  return [...(bill.undone ?? []), { id: newId(), paid: bill.paid ?? bill.sent, ...why, by: box.me, at: Date.now() }]
}
/** Not paid after all. Without a reason nothing happens. */
export function notPaid(box: Box, id: string, said: Because): 'gone' | 'why' | undefined {
  const bill = box.one('bill', id)
  if (bill?.state !== 'paid') return 'gone'
  if (!reasoned(box.one('house', 'house'), said)) return 'why'
  box.quietly(() => { box.patch('bill', id, { state: 'sent', paid: undefined, undone: undoneOf(box, bill, said) }) })
  return undefined
}
