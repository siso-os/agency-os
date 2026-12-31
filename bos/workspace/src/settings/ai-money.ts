// origin: siso build. How this business pays for its AI, worked out from what it already keeps: the month's cap, what jobs and answers cost, whether a key
// is connected, the credit or the plan it is paid from, and what the month brought. The house keeps its own money and AI is billed in dollars, so without a dollar rate there is nothing to show.
import { fundingOf, payBy, readBook, refusedFunding, standOf, topUpBook, type BillingBook, type BookTopUp, type WayToPay, projectFunding, projectReceipt, type FundingProjection, type ReceiptProjection } from '../ai-billing/api.ts'
import { bookAt, costIn, hasUnknownCost, purseOf, usesIn, WARN } from '../agents/purse.ts'
import { monthIn, monthOf } from '../agents/worth.ts'
import type { Box } from '../base/box.ts'
import { AI_SERVICE_IDS, type Joined } from '../keys/index.ts'
import { dollarCents } from '../pay/index.ts'

const CENT = 10_000n
/** Null: the services could not be asked, which is not the same as having none. */
export const keyOf = (joined: readonly Joined[] | null): 'connected' | 'missing' | 'unknown' => !joined ? 'unknown' : joined.some((one) => one.on && (AI_SERVICE_IDS as readonly string[]).includes(one.id)) ? 'connected' : 'missing'

/** The credit as it stands, for whoever pays beforehand. `owed`: used beyond it by work that was already going; the next top-up pays that first. */
export interface Wallet { left: bigint; owed: bigint; at: bigint | null; refill: bigint | null; topUps: readonly BookTopUp[] }
export interface AiMoney { funding: FundingProjection; receipt: ReceiptProjection; /** Nothing where it cannot be read: then every call is refused until it is put right. */ book: BillingBook | null; wallet?: Wallet }

export function aiMoney(box: Box, joined: readonly Joined[] | null, now: number): AiMoney | null {
  const cents = dollarCents(box, now)
  if (!cents) return null
  const usd = (minor: number) => BigInt(cents(minor)) * CENT
  const month = monthIn(box, now), purse = purseOf(box, null, month), is = monthOf(box, month)
  const spent = purse?.spent ?? box.all('job').reduce((sum, job) => sum + costIn(box, job, month), 0) + usesIn(box, null, month).reduce((sum, one) => sum + one.cents, 0)
  const costUnknown = hasUnknownCost(box, null, month), nearBps = (box.one('house', 'house')?.ai?.warn ?? WARN) * 100
  const receipt = projectReceipt({ costMicroUsd: usd(is.cost), hours: is.hours ?? null, worthMicroUsd: is.worth === undefined ? null : usd(is.worth), foundMicroUsd: usd(is.money) })
  const stand = bookAt(box, now), kept = stand.micros?.(purse?.kept ?? 0) ?? 0n
  // A book that does not come out is no money: refused, and said so.
  const refused = (): AiMoney => ({ funding: { ...refusedFunding(box.one('house', 'house')?.ai?.billing), costUnknown }, receipt, book: null })
  if (!stand.ok) return refused()
  const { book, day } = stand
  if (book.mode !== 'byok') try {
    const is = standOf(book, day, kept), funding = { ...fundingOf(book, day, kept, nearBps), costUnknown }
    return { funding, receipt, book, ...(book.mode === 'prepaid_wallet' ? { wallet: { left: is.availableMicroUsd, owed: is.owedMicroUsd, at: book.wallet?.at == null ? null : BigInt(book.wallet.at), refill: book.wallet?.refill == null ? null : BigInt(book.wallet.refill), topUps: book.topUps } } : {}) }
  } catch { return refused() }
  return {
    funding: projectFunding({
      mode: 'byok', credential: keyOf(joined), costUnknown, nearBps,
      periods: [{ settledMicroUsd: usd(spent), keptMicroUsd: usd(purse?.kept ?? 0), capMicroUsd: purse ? usd(purse.most) : null }],
    }),
    receipt, book,
  }
}

const AMOUNT = /^(\d{1,9})(?:[.,](\d{1,2}))?$/
/** Dollars as somebody types them, whole cents and no more: "20", "20.50", "20,5". Null for anything else, so no amount is ever guessed. */
export function dollarsIn(typed: string): bigint | null { const got = AMOUNT.exec(typed.trim()); return got ? BigInt(got[1]!) * 1_000_000n + BigInt((got[2] ?? '').padEnd(2, '0')) * CENT : null }
/** What it says in such a field again. */
export const dollarsOut = (micro: bigint): string => { const cents = micro / CENT, part = cents % 100n; return `${cents / 100n}${part ? `.${String(part).padStart(2, '0')}` : ''}` }

/** What was used up to now stays under the way it was paid; from here on it is the new one. False: nothing could be counted (no dollar rate, or a book nobody can read). */
export function setPay(box: Box, way: WayToPay, now: number): boolean {
  const stand = bookAt(box, now), house = box.one('house', 'house'); if (!stand.ok || !house || !dollarCents(box, now)) return false
  // The first time there is no book yet, so what this month already cost is written down under the old way before the new one starts.
  const first = house.ai?.billing ? stand : bookAt({ one: (of, id) => { const one = box.one(of, id); return of === 'house' && one ? { ...one, ai: { ...house.ai, billing: stand.book } } : one }, all: (of) => box.all(of) }, now)
  if (!first.ok) return false
  box.patch('house', 'house', { ai: { ...house.ai, billing: payBy(first.book, way) } }); return true
}
export type ToppedUp = 'done' | 'again' | 'other' | 'refused'
/** Credit that was paid for, by the reference of its payment. `again`: that payment is in already and counts once. `other`: it is in with another amount, so nothing changed. */
export function topUp(box: Box, { reference, micro }: { reference: string; micro: bigint }, now: number): ToppedUp {
  const house = box.one('house', 'house'), read = readBook(house?.ai?.billing); if (!house || !read.ok) return 'refused'
  try {
    const { book, again } = topUpBook(read.book, { id: reference.trim(), micro, at: now, by: box.me }); if (again) return 'again'
    box.patch('house', 'house', { ai: { ...house.ai, billing: book } }); return 'done'
  } catch (error) { return (error as { code?: string }).code === 'TOPUP_EVENT_CONFLICT' ? 'other' : 'refused' }
}

/** What stands in the fields of a way to pay, as it was typed. */
export interface Typed { mode: BillingBook['mode']; at: string; refill: string; month: string; day: string }
export type Wrong = Partial<Record<'at' | 'refill' | 'month' | 'day', 'sum' | 'both'>>
/** The way those fields say, or which of them say nothing anybody can use. */
export function wayOf({ mode, ...typed }: Typed): { way: WayToPay } | { wrong: Wrong } {
  const sum = (one: string) => (one.trim() ? dollarsIn(one) : null), off = (one: string) => !!one.trim() && dollarsIn(one) === null, wrong: Wrong = {}
  if (mode === 'byok') return { way: { mode } }
  if (mode === 'managed_cap') {
    if (!sum(typed.month)) wrong.month = 'sum'
    if (off(typed.day)) wrong.day = 'sum'
    return Object.keys(wrong).length ? { wrong } : { way: { mode, month: sum(typed.month)!, day: sum(typed.day) } }
  }
  if (off(typed.at)) wrong.at = 'sum'
  if (off(typed.refill)) wrong.refill = 'sum'; else if (typed.at.trim() && !sum(typed.refill)) wrong.refill = 'both'
  return Object.keys(wrong).length ? { wrong } : { way: { mode, at: sum(typed.at), refill: sum(typed.refill) || null } }
}
/** The last payments, the newest first. */
export const lastPaid = (wallet: Wallet, most = 12): BookTopUp[] => [...wallet.topUps].sort((a, z) => z.at - a.at).slice(0, most)
/** Where somebody puts right why a call is refused: another page, or a field on this one. */
export const FIX: Record<string, { page: readonly string[] } | { form: string }> = {
  PAYMENT_REQUIRED_BYOK_KEY_MISSING: { page: ['settings', 'services'] }, PAYMENT_REQUIRED_BYOK_CAP_EXCEEDED: { page: ['agents', 'costs'] },
  PAYMENT_REQUIRED_MANAGED_CAP_EXCEEDED: { form: 'ai-pay-limits' }, PAYMENT_REQUIRED_INSUFFICIENT_FUNDS: { form: 'ai-pay-top' },
}
