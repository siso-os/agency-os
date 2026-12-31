// origin: siso build. Kinds owned by Profit: costs, budgets, closings, transfers, journal, assets, handed files, sales plans.
import { defineModuleKinds, kind, to } from '../base/kind.ts'

/** What money is spent on, once a house sorts its own: one of ours moved or renamed, or one it made (`profit/costs.ts`). A step holds from its day on, so what was paid before stays where it stood. */
export interface Cost { id: string; name: string; /** What it was called before: a paper keeps the word it was written with. */ was?: string[]; steps: { from: string; /** The one it is a part of; without it, it is one of the large ones. */ under?: string; /** Money that goes and is no cost: stock, a loan, tax. */ aside?: true }[]; off?: true; by: string; at: number }
/** What may be spent on one thing in one month. `id` is `${month} ${cost}`. `cents` holds; `asks` waits for a yes. */
export interface Budget { id: string; month: string; cost: string; cents?: number; asks?: { cents: number; by: string; at: number; why?: string }; /** What was said to it, the oldest first. */ steps: { cents: number; by: string; at: number; yes?: { by: string; at: number }; no?: { by: string; at: number; why: string } }[]; by: string; at: number }
/** A month whose books are closed, or that somebody asks to close. `id` is the month, "2026-11". `print` is what stood in it then. */
export interface Closing { id: string; state: 'asked' | 'closed' | 'open'; print: string; /** What it came to. */ sums: Record<string, number>; by: string; at: number; steps: { to: 'asked' | 'closed' | 'open' | 'back'; by: string; at: number; why?: string; print: string }[] }
/** Money moved from one place of ours to another: a drawer or a safe (`cash`), or an account by its id. One record, so both sides are the same amount. */
export interface Transfer { id: string; day: string; from: string; to: string; cents: number; currency: string; why?: string; /** It takes that one back. */ turns?: string; again?: string; key?: string; reason?: string; by: string; at: number }
/** One night's page of the journal (`books/journal.ts`). `id` counts up from 1, and it never changes: a wrong entry is put right by another. `upto`: papers of the days before
 *  that one. `closed`: the last day of the last closed month, as it was then. */
export interface Journal { id: string; upto: string; closed?: string; entries: JournalEntry[]; by: string; at: number }
/** What a paper did to the accounts: more than nothing is a debit, less a credit, together nothing. `own`: the day of the paper, when its month was closed already. */
export interface JournalEntry { paper: string; day: string; own?: string; lines: [account: string, cents: number][] }
/** A thing we own, bought to last: what it cost is worn off over so many months (`books/things.ts`). `bill`: the paper it was bought with; without one we had it before.
 *  `gone`: it was sold, with the paper of that money, or thrown away. */
export interface Asset { id: string; name: string; day: string; cents: number; months: number; bill?: string; gone?: { day: string; cents: number; bill?: string; why?: string; by: string; at: number }; by: string; at: number }
/** A file that went to the accountant, kept as it was sent. `print`: the entries of those days as they stood, `sum` the SHA-256 of its bytes, `packed` the bytes, deflated. */
export interface Handed { id: string; as: string; name: string; from: string; until: string; many: number; size: number; print: string; sum: string; packed: string; by: string; at: number }
/** A written explanation for a gap between plan and actual on a P&L or cash-flow line. Append-only. */
export interface PlanReason { body: string; by: string; at: number }
/** A proposed change to a month's plan, waiting for an owner's yes. */
export interface PlanAsk { cents?: number; cogsBps?: number; by: string; at: number; why?: string }
/** One answered proposal on a month's plan. */
export interface PlanStep { cents?: number; cogsBps?: number; by: string; at: number; yes?: { by: string; at: number }; no?: { by: string; at: number; why: string } }
/** What we mean to sell in a month: all of it (`channel` left out), or in one channel. `id` is `${month} ${channel}`. `n`: how many pieces. `why`: said afterwards.
 *  `cogsBps`: planned cost of goods in basis points of net revenue (0..20000). `reasons`: append-only gap notes per statement line. */
export interface SalesPlan { id: string; month: string; channel?: string; cents: number; n?: number; why?: string; cogsBps?: number; reasons?: Record<string, PlanReason[]>; asks?: PlanAsk; steps?: PlanStep[]; by: string; at: number }
/** One step in a sale's verification chain: accountant (or auto-reconciled bank/COD) -> optional chief accountant -> owner. */
export type SaleCheckStep = 'accountant' | 'chief' | 'owner'
/** One append-only tick or undo on a sale's verification chain (`profit/sale-checks.ts`). */
export interface SaleCheckEvent { id: string; step: SaleCheckStep; action: 'tick' | 'undo'; fingerprint: string; inSample?: true; undoes?: string; reason?: string; by: string; at: number }
/** Verification chain log for one sale (`id` is `${of}/${sale}`). Append-only events. */
export interface SaleCheck { id: string; of: 'order' | 'bill'; sale: string; events: SaleCheckEvent[]; by: string; at: number }
/** A pending proposal to write off a paid-ahead cost early, waiting for an owner's yes. */
export interface PrepaidAsk { kind: 'writeoff'; day: string; borneBy: 'company' | 'reimbursement'; remaining: number; reason: string; by: string; at: number }
/** One answered write-off proposal on a paid-ahead cost. */
export interface PrepaidStep { kind: 'writeoff'; day: string; borneBy: 'company' | 'reimbursement'; remaining: number; reason: string; by: string; at: number; yes?: { by: string; at: number }; no?: { by: string; at: number; why: string } }
/** A cost paid ahead (annual rent, insurance, software license, tools/supplies), spread over its months (`books/prepaid.ts`). */
export interface Prepaid { id: string; code?: string; name: string; day: string; cents: number; months: number; cost: string; bill?: string; openingAllocated?: number; writtenOff?: { day: string; borneBy: 'company' | 'reimbursement'; remaining: number; reason: string; proposedBy: string; approvedBy: string; at: number }; asks?: PrepaidAsk; steps?: PrepaidStep[]; by: string; at: number }

export const profit = defineModuleKinds({
  id: 'profit',
  page: { part: 'bills', group: 'purse', sideGroup: 'purse', after: 'bank' },
  kinds: {
    cost: kind<Cost>('bills'),
    budget: kind<Budget>('bills', { href: (id) => to('profit', 'budget', id.slice(8)) }),
    closing: kind<Closing>('bills', { href: () => to('profit', 'closing') }),
    transfer: kind<Transfer>('bills'),
    journal: kind<Journal>('bills'),
    asset: kind<Asset>('bills'),
    handed: kind<Handed>('bills'),
    plan: kind<SalesPlan>('bills'),
    saleCheck: kind<SaleCheck>('bills', { href: () => to('profit', 'checks') }),
    prepaid: kind<Prepaid>('bills', { href: () => to('profit', 'books', 'prepaid') }),
  },
})
