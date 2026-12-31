// origin: siso build. What the pages of Revenue share show, worked out of what is kept: in which order, what is still owed, what was agreed last time.
import { useMemo } from 'react'
import { useAll } from '../base/box.ts'
import type { Bill } from '../base/model.ts'
import { daysLate, inDays, isLate } from '../money/sums.ts'
import { agreedClaims, type ClaimRecord } from '../claims/index.ts'
import { billId, standing } from './kept.ts'
import type { ShareInvoice, ShareSale } from './kinds.ts'

/** Every invoice as it stands now, its bill in Money read with it. */
export function useInvoices(): ShareInvoice[] {
  const all = useAll('shareinvoice'), bills = useAll('bill')
  return useMemo(() => { const by = new Map(bills.map((bill) => [bill.id, bill])); return all.map((one) => standing(one, by.get(billId(one)))) }, [all, bills])
}
/** By how many days an invoice is late to be paid, read off its bill as Money does. Nought is in time, or settled. */
export function lateOf(bills: readonly Bill[], today: string): (one: Pick<ShareInvoice, 'id'>) => number {
  const late = new Map(bills.filter((bill) => isLate(bill, today)).map((bill) => [bill.id, daysLate(bill, today)]))
  return (one) => late.get(billId(one)) ?? 0
}
export function useLate() { const bills = useAll('bill'); return useMemo(() => lateOf(bills, inDays(0)), [bills]) }
export const newestInvoices = (all: readonly ShareInvoice[]) => all.slice().sort((a, z) => z.from - a.from || z.at - a.at)
export const owedIn = (all: readonly ShareInvoice[], currency: string) => all.filter((one) => one.state === 'issued' && one.currency === currency).reduce((n, one) => n + one.share, 0)
/** The share a client was billed with last. */
export const lastShare = (all: readonly ShareInvoice[], client: string): number | undefined => all.filter((one) => one.client === client).sort((a, z) => z.at - a.at)[0]?.bps
export const newestSales = (all: readonly ShareSale[]) => all.slice().sort((a, z) => z.on - a.on)
/** Agreed sale claims that stand in no ledger yet. */
export const freeClaims = (claims: readonly ClaimRecord[], sales: readonly ShareSale[]) => { const taken = new Set(sales.map((one) => one.claim)); return agreedClaims(claims).filter((one) => !taken.has(one.id)) }
