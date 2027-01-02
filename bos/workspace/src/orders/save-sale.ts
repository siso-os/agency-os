import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { newId, type Order } from '../base/model.ts'
import { trial } from '../hands/trial.ts'
import { editShot, stockStop, wrongOrder, type Stop } from '../order-rules/api.ts'
import { draftFigures, editsSales, issued, papersOf, soldDelta } from '../order-rules/sold.ts'
import { wrongStep } from '../order-rules/say.ts'
import { goBack, goOut } from '../stock/goods.ts'
import { isClosedAt } from './buyer-details.ts'

// Try the entire edit first. Box.together groups writes but cannot roll a failed stock move back.
export function saveSale(box: Box, was: Order, next: Order, why = '', at = Date.now()): Stop | undefined {
  if (!same(box.one('order', was.id), was)) return 'twice'
  const reason = why.normalize('NFC').trim()
  if (!reason || reason.length > 500) return 'why'
  const overAt = was.steps.findLast(step => step.to === 'over')?.at
  if (isClosedAt(box, was.at) || (overAt !== undefined && isClosedAt(box, overAt))) return 'closed'
  const papers = papersOf(box, was.id)
  const before = editShot(was), after = editShot({ ...next, number: was.number })
  if (same(before, after)) return undefined
  const recorded: Order = {
    ...next,
    number: was.number,
    edits: [...(was.edits ?? []), { id: newId(), by: box.me, at, why: reason, was: before, now: after }],
  }
  const stop = wrongOrder(was, recorded, { money: false, billed: !!papers.length,
    sold: editsSales(box.one('house', 'house')), locked: papers.some(issued) })
  if (stop) return stop
  // More of it than lies there free, once what is kept for other orders is left where it is.
  const few = stockStop(box, [{ of: 'order', item: was.id, was, now: recorded, by: box.me }])
  if (few) return few
  const { on, step } = trial(box, box.me)
  for (const [row, n] of soldDelta(on, was, recorded)) {
    if (n > 0 ? !goOut(on, row, n, { order: was.id, who: recorded.who }).ok :
      goBack(on, was.id, { row, n: -n }).n !== -n) return 'shelf'
  }
  on.put('order', recorded)
  for (const bill of papers) {
    if (bill.way === 'in' && bill.state === 'draft') {
      on.patch('bill', bill.id, { ...draftFigures(recorded), ...(recorded.who !== was.who ? { who: recorded.who } : {}), ...(recorded.row !== was.row ? { row: recorded.row } : {}) })
    }
  }
  const edits = step(), problem = wrongStep(box, edits)
  if (problem) return problem
  box.together(() => {
    for (const edit of edits) if (edit.now) box.put(edit.of, edit.now)
  })
}

export const sellerOptions = (box: Pick<Box, 'all'>) =>
  box.all('person').filter(p => !p.left && !p.agent).map(p => ({ value: p.id, label: p.name }))
