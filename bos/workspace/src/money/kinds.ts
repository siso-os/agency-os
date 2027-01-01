// origin: siso build. Kinds and menu metadata for Money. Browser-safe, zero React/server imports.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { Off } from '../base/model.ts'

/** The paper that shows it: a photo, a file or a mail that was kept (`proof/papers.ts`). `id` is the file. */
export interface PaperAt { id: string; how?: 'photo' | 'file' | 'mail'; by: string; at: number }
export interface Undone { id: string; paid: string; why: string; reason?: string; by: string; at: number }
/** Immutable audit entry recorded whenever buyer details are corrected on an issued invoice. */
export interface BillBuyerFix { id: string; by: string; at: number; why: string; was: { who: string; address?: string; email?: string } }
export interface ChaseSent { id: string; step: string; days: number; way: 'email' | 'sms'; to: string; at: number; words: string }
export interface BillChase { off?: { by: string; at: number }; disputed?: { by: string; at: number; why?: string }; sent?: ChaseSent[] }
/** An invoice of yours (`in`) or a bill you were sent (`out`). Every amount is in whole cents, `tax` is a percentage in words ("20"). */
export interface Bill { /** What stood under the name of the house when it was sent. */ ours?: string; id: string; way: 'in' | 'out'; number: string; who: string; phone?: string; taxCode?: string; company?: string; address?: string; email?: string; row?: string; lines: { id: string; words: string; sku?: string; stock?: string; count: number; price: number; off?: Off; /** Its own rate, where the lines have different ones. */ tax?: string; /** The purchase this line pays for, or a part of it (`buying/`). */ buy?: string }[]; tax: string; /** The prices have the tax in them already. */ taxIn?: boolean; /** Off all of it. */ off?: Off; /** The order it was made from: what is paid for one is paid for the other (`orders/pay.ts`). */ order?: string; currency: string; sent: string; due: string; state: 'draft' | 'sent' | 'paid' | 'void'; paid?: string; note?: string; by: string; at: number
  /** Its customer was one seller's, and was erased: whoever wrote it sees it no more than before. */
  unled?: true
  /** Server projection only. The empty list of lines has no monetary value. */
  amountHidden?: true
  /** Automatic reminders (`debts/chase.ts`): muted, disputed, and what went out. */
  chase?: BillChase
  /** Promo code applied on this bill (`goods-prices/promos.ts`). */
  promo?: { code: string; cents: number }
  /** One to pay: who said that it may be, and when (`people/line.ts` says who may). */
  yes?: { by: string; at: number }; /** Why it is not paid after all, and who said so. The paper itself stays as it was. */ no?: { by: string; at: number; why: string }
  /** What it was for, in a word of the house: Software, Rent (`bank/`). */ heap?: string; /** Paid from the drawer: no bank knows of it. */ cash?: boolean; /** The day it belongs to: it came after that one was counted. */ of?: string; /** It takes back another one that was written by hand and was wrong (`cash/`). The note says why. */ turns?: string
  /** No money left for it: it was set against what they owed (`trade/offset.ts`). */ offset?: string; /** Nor for this one: a set-off between three (`money/moved.ts`). */ instead?: 'three'; /** The share of somebody who sent us customers (`trade/sent.ts`). */ shares?: true
  /** Asked for in one go with the bills of other suppliers: they are one payment run, and get one answer (`cash/runs.ts`). */ run?: string
  /** Seen payout sum on a partner pay-day run (`partners/`): refused if the due sum changed since it was seen. */ shareRun?: { month: string; seen: number; at: number; by: string; yes?: { by: string; at: number; seen: number } }
  /** It was said to be paid and was not: when it had been, who took that back and why. */ undone?: Undone[]
  /** The one it comes from, when it goes out again and again (`repeats/`), and the days it is for. */ repeat?: string; span?: { from: string; until: string }
  /** Sales channel carried from the order or chosen on a direct invoice. */ channel?: string
  /** Sub-source within the sales channel (storefront, chat account, branch, campaign). */ subSource?: string
  /** Seller who owns this sales invoice (`person.id`). */ seller?: string
  /** Append-only audit history of post-issue buyer-detail corrections (never alters lines, prices, or payments). */ buyerFixes?: BillBuyerFix[]
  /** Imported payment method from legacy system (e.g. 'cod', 'chuyen_khoan', 'tien_mat'). */ payMethod?: string
  /** Whether a COD invoice has been reconciled (settled or returned back into customer debt). */ reconciled?: boolean
  /** Carrier name/code holding cash on delivery for this invoice. */ carrier?: string
  /** Awaited bank transfer amount (minor units) tracked outside customer debt until cleared. */ awaitedTransfer?: number
  papers?: PaperAt[]; again?: string; key?: string; reason?: string }
export type PayWay = 'cash' | 'card' | 'transfer' | 'other'
/** Money that came in, or went back. It is never changed: a wrong one is turned back by another (`turns`), which says why. */
export interface Payment { id: string; dir: 'in' | 'back'; way: PayWay; for: 'deposit' | 'part' | 'rest'; amount: number; currency: string; order?: string; bill?: string; turns?: string; why?: string; by: string; at: number
  /** No money moved: it was set against what we owed them (`trade/offset.ts`). */ offset?: string
  /** Nor here: somebody else owed it to us, or they handed something in (`money/moved.ts`). */ instead?: 'three' | 'thing'
  /** The day it was at the bank ("2026-12-24"), when that is not the day it was written down. */ on?: string
  /** The drawer that was open where it was taken. */ drawer?: string; /** The cash that was handed over, before the change. */ given?: number
  /** Cash goes in steps: so much more, or less, lay in the drawer than it counts for. */ round?: number
  papers?: PaperAt[]; /** Another one looks just like it, and somebody said that this is one more: that one. */ again?: string; /** What makes it the same one when it is asked twice (`proof/twice.ts`). */ key?: string; /** Why it is turned back: one of the list of the house. */ reason?: string
  /** Whoever took it knew that it is more than was owed. */ over?: true }
/** An account money goes to. */
export interface PayTo { id: string; holder: string; number: string; bank?: string; by: string; at: number; why?: string; /** A second person looked at it. */ seen?: { by: string; at: number } }
/** Where a supplier or one of us is paid: `id` is that row or person. The last account counts; the ones before stay readable (`proof/payee.ts`). */
export interface Payee { id: string; of: 'row' | 'person'; accounts: PayTo[]; by: string; at: number }

export const money = defineModuleKinds({
  id: 'money',
  page: { part: 'bills', group: 'purse', sideGroup: 'purse', after: '^' },
  asks: true,
  finds: true,
  kinds: {
    bill: kind<Bill>('bills', { href: (id) => to('money', id) }),
    payment: kind<Payment>('bills'),
    payee: kind<Payee>('bills', { href: (id) => to('money', 'payee', id) }),
  },
})
