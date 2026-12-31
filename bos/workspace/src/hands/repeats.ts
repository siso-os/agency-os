// origin: siso build. An agent's way with a bill that repeats: begin it from an invoice, give it another rhythm, stop it. Said on the invoice itself, so there is no second thing to learn.
import type { Box } from '../base/box.ts'
import type { Bill } from '../base/model.ts'
import { changeRepeat, endRepeat, repeatBill } from '../repeats/acts.ts'
import { offWords } from '../own/block.ts'
import type { Every } from '../repeats/kinds.ts'
import { EVERY } from '../repeats/terms.ts'
import { Wrong } from './names.ts'

export const againWords = (box: Pick<Box, 'one'>, bill: Pick<Bill, 'repeat'>) => { const one = box.one('repeat', bill.repeat); return !one ? '' : one.state === 'on' ? `, again every ${one.every}, next ${one.next}` : one.state === 'rest' ? ', its repeating rests' : ', no longer repeats' }
/** Before anything is written: a word that means nothing, or an invoice that cannot go out again. */
export function refuseAgain(box: Box, bill: Pick<Bill, 'way' | 'state' | 'repeat'>, how: string): void {
  const one = box.one('repeat', bill.repeat)
  if (how === 'stop') { if (!one || one.state === 'end') throw new Wrong('It does not repeat.'); return }
  if (!EVERY.includes(how as Every)) throw new Wrong(`every is ${EVERY.join(', ')} or stop, not ${how}.`)
  if (bill.way === 'out') throw new Wrong('Only an invoice we send can repeat.')
  if (bill.state === 'void') throw new Wrong('It was cancelled. Repeat one that holds.')
}
export function again(box: Box, id: string, how: string, why: string): string {
  const bill = box.one('bill', id)!, one = box.one('repeat', bill.repeat)
  if (how === 'stop') { endRepeat(box, one!.id, why); return '. Stopped: no more go out' }
  if (one && one.state !== 'end') changeRepeat(box, one.id, { every: how as Every }); else repeatBill(box, bill, how as Every)
  const off = offWords(box.one('house', 'house'), 'repeats', 'Repeating bills'), words = againWords(box, box.one('bill', id)!)
  return off ? `${words}. ${off}` : words
}
