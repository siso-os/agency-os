// origin: a partner's screen, taken over as code and set on the box. What is done about a debt, each as one step: a call and what they promised, money
// that came, money that is on its way, and a counted opening balance from before this book began.
import type { Box } from '../base/box.ts'
import { newId, type Call, type Chased, type PayWay, type Transit, type Went } from '../base/model.ts'
import { rang } from '../calls/who.ts'
import { mayPay, pay } from '../order-rules/acts.ts'
import type { Stop as OrderStop } from '../order-rules/order.ts'
import { isDay } from '../fields/comes.ts'
import { dayKey } from '../fields/values.ts'
import type { OpeningDebt } from './kinds.ts'
import { openingBalance, spread, type Debtor, type Piece } from './owed.ts'
import { unevenDebts, unevenOpening } from './uneven.ts'
import { onTheWay, paysOn, type Way } from './way.ts'

/** `uneven`: what was entered on it does not add up (`uneven.ts`), so nothing more is written there. */
export type Stop = OrderStop | 'uneven'

// Stored outcomes double as reporting keys. Houses can narrow the picker without hiding old history.
const disposition = {
  sent: 'spoke', answered: 'spoke', silent: 'missed', promised: 'spoke',
  refused: 'spoke', wrong: 'missed', says: 'spoke',
} satisfies Record<Went, Call['how']>
export const WENT = Object.keys(disposition) as Went[]
declare module '../base/kind.ts' {
  interface HouseFields {
    collections?: { outcomes?: Went[]; carrierChannels?: Chased['how'][]; restDays?: number; deferPromises?: boolean }
  }
}
const onOf = ({ of, id }: Pick<Piece, 'of' | 'id'>) => (of === 'bill' ? { bill: id } : of === 'opening' ? { opening: id } : { order: id })

/** How it went. A promise is kept in mind by the calls of the day as well; "already paid" waits for the bank. */
export function reached(box: Box, one: Debtor, said: { went: Went; words?: string; by?: string; cents?: number; expected?: string }): void {
  const words = said.words?.trim(), more = { ...(words ? { words } : {}), ...(said.went === 'promised' && said.by ? { again: said.by, word: true } : {}), owed: { went: said.went, currency: one.currency, ...(said.went === 'promised' && said.cents ? { promised: said.cents } : {}) } }
  box.together(() => {
    rang(box, { id: one.to, name: one.name, why: 'late', row: one.row }, disposition[said.went], more)
    if (said.went === 'says' && said.cents) for (const { on, amount } of spread(one.pieces, said.cents)) setOut(box, { how: 'transfer', cents: amount, currency: one.currency, ...onOf(on), ...(said.expected ? { expected: said.expected } : {}) })
  })
}
/** Cancel an open promise to pay with a reason. Kept on the call log for audit; returns the debtor to the call list. */
export function cancelPromise(box: Box, id: string, why: string): 'gone' | 'why' | 'already' | undefined {
  const call = box.one('call', id)
  if (!call || !call.word || !call.again) return 'gone'
  if (call.off) return 'already'
  if (!why.trim()) return 'why'
  box.patch('call', id, { off: { by: box.me, at: Date.now(), why: why.trim() } })
}
export const setOut = (box: Box, one: Pick<Transit, 'how' | 'cents' | 'currency' | 'order' | 'bill' | 'opening' | 'holder' | 'code' | 'expected'> & { on?: string }): Transit => {
  const at = Date.now(), before = paysOn(box, one).filter((each) => each.at >= at).map((each) => each.id)
  return box.put('transit', { on: dayKey(at), ...one, id: newId(), by: box.me, at, ...(before.length ? { before } : {}) })
}
/** Set or clear the expected bank arrival day on a pending transfer. */
export function setExpected(box: Box, id: string, expected: string | undefined): 'gone' | 'fixed' | 'unfit' | undefined {
  const one = box.one('transit', id)
  if (!one) return 'gone'
  if (one.off || one.how !== 'transfer') return 'fixed'
  if (expected !== undefined && (!isDay(expected) || expected < one.on)) return 'unfit'
  box.patch('transit', id, { expected })
}
/** Record a payment directly against an opening balance row (not an invoice). */
export function payOpening(box: Box, id: string, amount: number, way: PayWay, on?: string, why?: string): Stop | undefined {
  const one = box.one('openingDebt', id)
  if (!one || one.off) return 'gone'
  if (!Number.isSafeInteger(amount) || amount <= 0) return 'amount'
  if (unevenOpening(one)) return 'uneven'
  if (amount > openingBalance(one)) return 'over'
  const note = why?.trim()
  box.patch('openingDebt', id, { paid: [...(one.paid ?? []), { id: newId(), amount, way, ...(on ? { on } : {}), ...(note ? { why: note } : {}), by: box.me, at: Date.now() }] })
}
/** Money that is here: the oldest paper first, one payment for each. Nothing is written unless all of it can be. */
export function took(box: Box, pieces: readonly Piece[], cents: number, way: PayWay, more?: { on?: string; why?: string }): Stop | undefined {
  const parts = spread(pieces, cents)
  if (!parts.length || !Number.isSafeInteger(cents) || cents <= 0) return 'amount'
  if (unevenDebts(box, { only: new Set(parts.map(({ on }) => on.id)) }).length) return 'uneven'
  for (const { on, amount } of parts) {
    if (on.of === 'opening') {
      const opening = box.one('openingDebt', on.id)
      if (!opening || opening.off) return 'gone'
      if (amount > openingBalance(opening)) return 'over'
    } else {
      const stop = mayPay(box, { ...(on.of === 'bill' ? { bill: on.id } : { order: on.id }), way, amount })
      if (stop) return stop
    }
  }
  const onDay = more?.on, why = more?.why?.trim()
  box.quietly(() => {
    for (const { on, amount } of parts) {
      if (on.of === 'opening') payOpening(box, on.id, amount, way, onDay, why)
      else pay(box, { ...(on.of === 'bill' ? { bill: on.id } : { order: on.id }), way, amount, ...(onDay ? { on: onDay } : {}), ...(why ? { why } : {}) })
    }
  })
}
function reconcileCod(box: Box, transit: Pick<Transit, 'how' | 'bill' | 'order'>) {
  if (transit.how !== 'carrier') return
  const direct = transit.bill ? box.one('bill', transit.bill) : undefined
  if (direct && direct.payMethod === 'cod' && !direct.reconciled) box.patch('bill', direct.id, { reconciled: true })
  if (transit.order) for (const one of box.all('bill')) if (one.order === transit.order && one.payMethod === 'cod' && !one.reconciled) box.patch('bill', one.id, { reconciled: true })
}
/** It is here. What it still was is asked again: a page that stood open while somebody else said so writes nothing a second time. */
export function comesIn(box: Box, { transit }: Way, way: PayWay): Stop | undefined {
  const now = onTheWay(box, dayKey(Date.now())).find((one) => one.transit.id === transit.id); if (!now) return 'gone'
  if (transit.opening) return payOpening(box, transit.opening, now.left, way)
  if (unevenDebts(box, { only: new Set([(transit.order ?? transit.bill)!]) }).length) return 'uneven'
  const said = pay(box, { ...(transit.order ? { order: transit.order } : { bill: transit.bill! }), way, amount: now.left })
  if (typeof said === 'string') return said
  reconcileCod(box, transit)
}
/** The same for the carriers' page, which has the words of the orders only: there, what does not add up is a book that may not be written on. */
export const arrived = (box: Box, one: Way, way: PayWay): OrderStop | undefined => { const stop = comesIn(box, one, way); return stop === 'uneven' ? 'entry' : stop }
export const chase = (box: Box, id: string, how: Chased['how'], words: string, again?: string) => box.patch('transit', id, { chased: [...(box.one('transit', id)?.chased ?? []), { id: newId(), by: box.me, at: Date.now(), how, ...(words.trim() ? { words: words.trim() } : {}), ...(again ? { again } : {}) }] })
export const willNot = (box: Box, id: string, why: string) => box.together(() => {
  const transit = box.one('transit', id)
  box.patch('transit', id, { off: { by: box.me, at: Date.now(), why: why.trim() } })
  if (transit) reconcileCod(box, transit)
})
const nextOpeningNumber = (all: readonly OpeningDebt[]) => `OB-${String(Math.max(0, ...all.map((one) => Number(/(\d{1,9})$/.exec(one.number)?.[1] ?? 0))) + 1).padStart(4, '0')}`
/** Record an opening balance from before this book began as its own counted row, never a dated invoice. */
export const writeOld = (box: Box, said: { who: string; row?: string; cents: number; on: string; due: string; words: string; currency?: string }): OpeningDebt => {
  const currency = said.currency ?? box.one('house', 'house')!.currency
  const one: OpeningDebt = { id: newId(), number: nextOpeningNumber(box.all('openingDebt')), who: said.who, ...(said.row ? { row: said.row } : {}), cents: said.cents, currency, on: said.on, due: said.due, words: said.words.trim(), by: box.me, at: Date.now() }
  return box.put('openingDebt', one)
}
