import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import type { Order } from '../base/model.ts'
import { trial } from '../hands/trial.ts'
import { stockStop, wrongOrder, type Stop } from '../order-rules/api.ts'
import { draftFigures, editsSales, issued, papersOf, soldDelta } from '../order-rules/sold.ts'
import { wrongStep } from '../order-rules/say.ts'
import { goBack, goOut } from '../stock/goods.ts'

// Try the entire edit first. Box.together groups writes but cannot roll a failed stock move back.
export function saveSale(box: Box, was: Order, next: Order): Stop | undefined {
  if (!same(box.one('order', was.id), was)) return 'twice'
  const papers = papersOf(box, was.id)
  const stop = wrongOrder(was, next, { money: false, billed: !!papers.length,
    sold: editsSales(box.one('house', 'house')), locked: papers.some(issued) })
  if (stop) return stop
  // More of it than lies there free, once what is kept for other orders is left where it is.
  const few = stockStop(box, [{ of: 'order', item: was.id, was, now: next, by: box.me }])
  if (few) return few
  const { on, step } = trial(box, box.me)
  for (const [row, n] of soldDelta(on, was, next)) {
    if (n > 0 ? !goOut(on, row, n, { order: was.id, who: was.who }).ok :
      goBack(on, was.id, { row, n: -n }).n !== -n) return 'shelf'
  }
  on.put('order', next)
  for (const bill of papers) if (bill.way === 'in' && bill.state === 'draft') on.patch('bill', bill.id, draftFigures(next))
  const edits = step(), problem = wrongStep(box, edits)
  if (problem) return problem
  box.together(() => {
    for (const edit of edits) if (edit.now) box.put(edit.of, edit.now)
  })
}
