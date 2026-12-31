// origin: siso build. What is due in a month of pay, and what has been paid of it. Small and alone, because the first page asks it too. Pure.
import type { PayLine, PayRun, PayRunPayment } from '../base/model.ts'

export const sumDue = (lines: readonly PayLine[]) => lines.reduce((n, one) => n + one.due, 0)

export interface PersonPayBalance { due: number; paid: number; left: number; over: number }
export interface RunBalance { due: number; paid: number; left: number; over: number; byPerson: Map<string, PersonPayBalance> }

/** Every payment as a line of its own. A month paid in one go has none written down: it reads as one line for each person, by whoever paid, on that day.
 *  The first line that is added to such a month writes these out before it, or a refund to one would read as if nobody had been paid. */
export const paidLines = (run: Pick<PayRun, 'id' | 'lines' | 'paid' | 'payments'>): PayRunPayment[] => {
  const { paid } = run
  return run.payments?.length || !paid ? run.payments ?? [] : run.lines.filter((one) => one.due > 0).map((one) => ({ id: `${run.id}.${one.who}`, who: one.who, kind: 'part', cents: one.due, on: paid.on, by: paid.by, at: paid.at }))
}
/** How much of an agreed month's pay run has been paid to each person and overall. */
export function runBalance(run: Pick<PayRun, 'id' | 'lines' | 'paid' | 'payments'>): RunBalance {
  const byPerson = new Map<string, PersonPayBalance>()
  const paidBy = new Map<string, number>()
  for (const one of paidLines(run)) paidBy.set(one.who, (paidBy.get(one.who) ?? 0) + one.cents)
  let due = 0, paid = 0, left = 0, over = 0
  for (const line of run.lines) {
    const lineDue = Math.max(0, line.due)
    const linePaid = paidBy.get(line.who) ?? 0
    const lineLeft = Math.max(0, lineDue - linePaid)
    const lineOver = Math.max(0, linePaid - lineDue)
    byPerson.set(line.who, { due: lineDue, paid: linePaid, left: lineLeft, over: lineOver })
    due += lineDue; paid += linePaid; left += lineLeft; over += lineOver
  }
  return { due, paid, left, over, byPerson }
}

/** What a month comes to, what of it is asked for or still to be paid now, and what has been paid. One sum for the question on the first page, for the button that
 *  answers it and for the figure over the month: whoever goes from one to the other reads the same number. */
export interface Stands { all: number; due: number; paid: number; /** To how many people it still goes. */ many: number }
export function standsOf({ agreed, open, count }: { agreed: readonly PayRun[]; open?: Pick<PayRun, 'state' | 'lines'>; count: Pick<PayRun, 'lines'> }): Stands {
  const last = agreed.at(-1), asked = open?.state === 'asked' ? open.lines : last ? undefined : count.lines, all = (asked ?? last!.lines).reduce((n, one) => n + one.sum, 0)
  const left = agreed.map(runBalance), owed = left.reduce((n, one) => n + one.left, 0), asks = asked ? sumDue(asked) : 0
  return { all, due: asked ? asks : owed, paid: all - asks - owed, many: asked ? asked.filter((one) => one.due).length : new Set(left.flatMap((one) => [...one.byPerson].flatMap(([who, each]) => (each.left ? who : [])))).size }
}
