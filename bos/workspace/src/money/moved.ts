// origin: siso build. Did money move? A payment, or the paper of one, can also stand for something else: what we owed them, what somebody else owed
// us, or a thing they handed in. It is off the debt like any other, and no till, bank or forecast holds a cent of it. Every sum of money asks here, so
// the next way to settle without money is told in one place.
import type { World } from '../base/line.ts'
import type { Bill, Change, Payment } from '../base/model.ts'

type Here = Pick<World, 'all' | 'one'>
/** `offset`: set against what we owe them (`trade/offset.ts`). `three`: a set-off between three (`customers/tri-offset.ts`). `thing`: an old one taken in (`till/trade-in.ts`). */
export type Instead = 'offset' | 'three' | 'thing'
type Pay = Pick<Payment, 'id' | 'dir' | 'way' | 'offset' | 'instead' | 'turns'>
type Paper = Pick<Bill, 'id' | 'way' | 'offset' | 'instead' | 'lines'>
const isPay = (one: Pay | Paper): one is Pay => 'dir' in one
/** What it says of itself. Without the papers beside it, this is all there is to go by. */
export const marked = (one: Pick<Pay, 'offset' | 'instead'>): Instead | undefined => (one.offset ? 'offset' : one.instead)

/** What stood in the place of money, for a payment or a bill of this book, and nothing where money moved. Rows from before the mark are known by the
 *  paper that wrote them, and those papers are only read when such a row is there. */
export function insteadIn(here: Here): (one: Pay | Paper) => Instead | undefined {
  let papers: Map<string, Instead> | undefined
  const named = () => papers ??= new Map([
    ...here.all('tradeIn').flatMap((one) => (one.payment ? [[one.payment, 'thing'] as const] : [])),
    ...here.all('triOffset').flatMap((one) => (one.settled ? [...one.settled.payments, ...(one.settled.bill ? [one.settled.bill] : [])].map((id) => [id, 'three'] as const) : [])),
  ])
  const ask = (one: Pay | Paper): Instead | undefined => {
    const own = marked(one); if (own) return own
    if (!isPay(one)) return one.way === 'out' && one.lines?.some((line) => line.buy) ? named().get(one.id) : undefined
    // Somebody who hands over cash for a thing they gave back moves money: only a payment that is itself none takes one back without any.
    if (one.way !== 'other') return undefined
    const back = one.turns ? here.one('payment', one.turns) : undefined
    return back ? ask(back) : named().get(one.id)
  }
  return ask
}

type Step = Pick<Change, 'of' | 'item' | 'was' | 'now'>
/** A row may only say that no money moved beside the paper that says why, written in the same step: otherwise cash could be booked as if it never came.
 *  And what a row says of this never changes. */
export function wrongMark(here: Here, changes: readonly Step[]): boolean {
  const ask = insteadIn(here), fresh = changes.filter((one) => one.now && (one.of === 'payment' || one.of === 'bill') && marked(one.now as Payment | Bill) !== (one.was ? marked(one.was as Payment | Bill) : undefined))
  return fresh.some(({ of, item, was, now }) => {
    const one = now as Payment | Bill, says = one.instead
    if (was) return (was as Payment | Bill).instead !== says
    // A set-off between two is judged with its own paper (`wrongOffset`).
    if (!says) return false
    if (of === 'payment') {
      const pay = one as Payment; if (pay.way !== 'other' || pay.offset) return true
      if (pay.turns) { const back = here.one('payment', pay.turns); return !back || ask(back) !== says }
    }
    return !changes.some((each) => {
      const paper = each.now as { payment?: string; settled?: { payments: string[]; bill?: string } } | null
      return of === 'payment' ? (says === 'thing' ? each.of === 'tradeIn' && paper?.payment === item : each.of === 'triOffset' && !!paper?.settled?.payments.includes(item)) : says === 'three' && each.of === 'triOffset' && paper?.settled?.bill === item
    })
  })
}
