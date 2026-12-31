// origin: siso build. What an order from a chat does once it is one: it is confirmed, its goods are kept, and what they paid is written beside it. Or it
// is a quote: the same order, not agreed yet.
import type { Box } from '../base/box.ts'
import type { Order } from '../base/model.ts'
import { bring, pay } from '../order-rules/acts.ts'
import { isFilled, sumOf, type Stop } from '../order-rules/order.ts'
import { newOrder } from '../order-rules/new.ts'
import { wrongSplit } from '../till/split.ts'
import { repriced } from '../trade/terms.ts'
import { wayOf, type Draft } from './draft.ts'

/** The prices at the counter and in a chat are the same, with the tax in them where the house says so. */
export const taxIn = (box: Box) => box.one('house', 'house')?.till?.taxIn !== false
export const sumFor = (box: Box, { lines, off }: Pick<Draft, 'lines' | 'off'>) => sumOf({ lines, ...(off ? { off } : {}), ...(taxIn(box) ? { taxIn: true } : {}) })
/** What was paid for it so far, way by way. When it is brought, nothing is yet. */
export function paidIn(draft: Draft, all: number): { way: 'cash' | 'transfer' | 'card'; amount: number }[] {
  if (draft.pay === 'cash' || draft.pay === 'transfer') return all ? [{ way: draft.pay, amount: all }] : []
  return draft.pay === 'split' ? (['cash', 'transfer', 'card'] as const).flatMap((way) => (draft.split[way] > 0 ? [{ way, amount: draft.split[way] }] : [])) : []
}
/** For somebody else than before (`was`): whoever has prices of their own gets them. */
export const soldTo = (box: Box, draft: Draft, was: string | undefined): Draft => ({ ...draft, lines: repriced(box, draft.lines, was, draft.row) })
export type Wrong = 'empty' | 'who' | 'place' | 'over'
export function wrongDraft(box: Box, draft: Draft): Wrong | undefined {
  const all = sumFor(box, draft).all, paid = paidIn(draft, all).reduce((n, one) => n + one.amount, 0)
  if (!isFilled(draft)) return 'empty'
  if (draft.pay === 'split' && wrongSplit(all, { ...draft.split, debt: Math.max(0, all - paid) }, { who: draft.who || '-', coins: 0 }) === 'over') return 'over'
  if (!draft.who?.trim()) return 'who'
  return wayOf(draft) === 'bring' && !draft.place.trim() ? 'place' : undefined
}
const written = (box: Box, draft: Draft, cash: string): Order => newOrder(box, {
  id: draft.id, from: 'chat', channel: draft.channel?.trim() || 'chat', ...(draft.subSource?.trim() ? { subSource: draft.subSource.trim() } : {}), seller: draft.seller?.trim() || box.me, who: draft.who!.trim(), lines: draft.lines, taxIn: taxIn(box), currency: box.one('house', 'house')!.currency, ...(draft.row ? { row: draft.row } : {}), ...(draft.off ? { off: draft.off } : {}), ...(draft.discountReason?.trim() ? { discountReason: draft.discountReason.trim() } : {}), ...(draft.place.trim() ? { place: draft.place.trim() } : {}), ...(draft.day ? { day: draft.day } : {}), ...(draft.time ? { time: draft.time } : {}), ...(draft.heard ? { heard: draft.heard } : {}), ...(draft.thread && box.one('thread', draft.thread) ? { thread: draft.thread } : {}),
  ...([draft.note.trim(), draft.pay === 'brought' ? cash : ''].filter(Boolean).length ? { note: [draft.note.trim(), draft.pay === 'brought' ? cash : ''].filter(Boolean).join('\n') } : {}),
})
/** Pressed twice it is there already: the order has the id of the draft. `cash`: what the note says when it is paid at the door. */
export function place(box: Box, draft: Draft, cash: string): Stop | Order {
  if (box.one('order', draft.id)) return 'twice'
  if (wrongDraft(box, draft)) return 'empty'
  const all = sumFor(box, draft).all
  // One step, so an order never arrives without the deposit that came with it.
  return box.together(() => {
    box.put('order', written(box, draft, cash)); const stop = bring(box, draft.id, 'confirmed'); if (stop) return stop
    for (const one of paidIn(draft, all)) { const done = pay(box, { order: draft.id, ...one }); if (typeof done === 'string') return done }
    return box.one('order', draft.id)!
  })
}
/** The same words and prices, not agreed yet. */
export function quote(box: Box, draft: Draft, until: string): Stop | Order {
  if (box.one('order', draft.id)) return 'twice'
  if (!isFilled(draft) || !draft.who?.trim()) return 'empty'
  return box.put('order', { ...written(box, { ...draft, pay: 'none' }, ''), id: draft.id, quote: { step: 'new', until, at: Date.now() } })
}
