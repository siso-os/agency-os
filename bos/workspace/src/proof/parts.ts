// origin: siso build. Paid in parts: a deposit by transfer on Monday, the rest in cash and by card today, written down in one go. Every part is asked about
// as it would stand after the ones before it, and one that is wrong means that none is written.
import type { Box } from '../base/box.ts'
import type { Payment, PayWay } from '../base/model.ts'
import type { Stop } from '../order-rules/order.ts'
import { dayKey } from '../fields/values.ts'
import { draftParts, writeParts } from '../order-rules/acts.ts'

export interface Part { id: string; way: PayWay; amount: number; /** The day it came. */ on: string }
export type PartsStop = { /** Which one, counted from nothing. */ at: number; stop: Stop | 'day' | 'sum' }
export interface Said { order?: string; bill?: string; parts: readonly Part[]; /** What the page said is owed: when that has changed since, nobody read the right sum. */ owes: number; drawer?: string }
export const partsSum = (parts: readonly Pick<Part, 'amount'>[]) => parts.reduce((n, one) => n + one.amount, 0)
export function wrongParts(box: Box, said: Said, today = dayKey(Date.now())): PartsStop | undefined {
  const day = said.parts.findIndex((one) => !/^\d{4}-\d{2}-\d{2}$/.test(one.on) || one.on > today)
  if (day >= 0) return { at: day, stop: 'day' }
  const drafts = draftParts(box, said)
  if (!Array.isArray(drafts)) return drafts
  const over = partsSum(said.parts) - said.owes
  return over > 0 ? { at: said.parts.length - 1, stop: 'sum' } : undefined
}
export function payParts(box: Box, said: Said): PartsStop | Payment[] {
  const stop = wrongParts(box, said); if (stop) return stop
  const drafts = draftParts(box, said); if (!Array.isArray(drafts)) return drafts
  writeParts(box, said, drafts)
  return drafts
}
