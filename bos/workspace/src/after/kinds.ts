// origin: siso build. The kinds of data After the sale keeps (`claim`, `care`, `errand`, `siteCheck`, `returnRequest`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { PayWay } from '../base/model.ts'
import type { Answer, Step } from '../checks/kinds.ts'

/** What was done about one of those, by the line that was sold, the care and how often it has come round (`after/care.ts`). Without one it only follows from the sale. */
export interface Care { id: string; order: string; line: string; rule: string; round: number; /** Whose page it stands on. */ row?: string; did: CareDeed[]; by: string; at: number }
export interface CareDeed { id: string; is: 'told' | 'called' | 'bought' | 'no' | 'never'; by: string; at: number; words?: string; /** Real completion date ("YYYY-MM-DD") that restarts the next care cycle clock (`after/care.ts`). */ doneOn?: string }
/** Something is wrong with what they have (`after/claim.ts`). `cover` is worked out from the sale and never typed; `fault`: looked at, it is their own doing. */
export interface Claim { id: string; number: string; who: string; row?: string; phone?: string; email?: string; what: string; good?: string; piece?: string; order?: string; line?: string; words: string; photos?: string[]
  /** A customer request. The original order remains the sole record of goods and money returned. */
  requested?: { way: 'refund' | 'swap' | 'credit'; count: number }
  state: ClaimState; steps: ClaimStep[]; cover: Cover; fault?: { why: string; by: string; at: number }; end?: ClaimEnd; quote?: ClaimQuote; parts?: UsedPart[]; /** The piece they got for it. */ swap?: string; /** The order a paid repair is. */ bill?: string
  /** The day we said. */ day?: string; whose?: string; /** Where it lies here. */ lies?: string; /** Their page of it. */ key: string; /** They wrote it down themselves. */ web?: true; by: string; at: number }
export type ClaimState = 'asked' | 'in' | 'seen' | 'parts' | 'ready' | 'back' | 'off'
export type ClaimEnd = 'mended' | 'replaced' | 'money' | 'no'
export interface ClaimStep { id: string; to: ClaimState; by: string; at: number; why?: string; end?: ClaimEnd }
/** Warranty until that day, asked on that one. Without `until` there is none, or nobody knows of a sale. */
export interface Cover { on: string; until?: string; from?: string }
/** What mending it costs them, in whole cents with the tax in it. `said`: their answer; without `by` they gave it themselves on their page. */
export interface ClaimQuote { lines: { id: string; words: string; count: number; price: number; /** Optional repair price-list rate ID (`house.care.rates`). */ rate?: string }[]; currency: string; by: string; at: number; said?: { yes: boolean; at: number; by?: string; why?: string } }
/** Off our shelf for this job. The trip says of which batch and what it cost. */
export interface UsedPart { id: string; row: string; n: number; by: string; at: number; back?: { by: string; at: number } }
/** Somebody goes to a customer: to fit, to mend, to measure or for the care that is due (`after/errand.ts`). When, and who goes, is the day in the calendar. */
export interface Errand { id: string; number: string; what: ErrandKind; about: string; who: string; row?: string; phone?: string; place: string; day: string; order?: string; claim?: string; piece?: string; good?: string; care?: string; note?: string
  /** Copied from a checklist when it was made. */ steps: Step[]; answers: Record<string, Answer>; /** Pictures beside a step. */ shots?: Record<string, string[]>; parts?: UsedPart[]
  state: ErrandState; trail: { id: string; to: ErrandState; by: string; at: number; why?: string }[]; /** What was done, for them to read. */ did?: string; sign?: { name: string; ink: string; by: string; at: number }; /** Their page of it. */ key: string; by: string; at: number }
export type ErrandKind = 'fit' | 'mend' | 'measure' | 'care'
export type ErrandState = 'open' | 'going' | 'there' | 'done' | 'missed' | 'off'

/** One required site photo slot (e.g. cutout dimensions, utility connection, installation space). */
export interface SiteCheckSlot { id: string; label: string; hint?: string; photo?: string; uploadedAt?: number }
/** One item on an order requiring pre-delivery site readiness verification. */
export interface SiteCheckItem { id: string; label: string; spec?: string; slots: SiteCheckSlot[] }
/** Pre-delivery site-readiness photo check (`after/site-check.ts`). Holds dispatch until photos are uploaded and staff approve. */
export interface SiteCheck {
  id: string
  order: string
  items: SiteCheckItem[]
  gen: number
  linkUntil: number
  approved?: { by: string; at: number; until: number; note?: string }
  rejected?: { by: string; at: number; why: string }
  by: string
  at: number
}

export type ReturnReason = 'defect' | 'damaged' | 'wrong_item' | 'size' | 'colour' | 'changed_mind' | 'other'
export type ReturnRequestState = 'asked' | 'approved' | 'refused' | 'settled' | 'cancelled'
export type ReturnInspectCondition = 'good' | 'damaged' | 'not_ours'
export interface ReturnLinePick { line: string; count: number; words: string; price: number }
export interface ReturnExchangeChoice { row: string; name: string; count: number; price: number; currency: string }
export interface ReturnHold { key: string; row: string; count: number; until: number; ended?: number }
export interface ReturnInspectItem { line: string; count: number; condition: ReturnInspectCondition; note?: string }
export interface ReturnStep { id: string; to: ReturnRequestState | 'changed' | 'inspected'; by: string; at: number; why?: string }
export interface ReturnSettled { key: string; by: string; at: number; backIds: string[]; paymentId?: string; refundCents: number; debtReduced: number; exchangeOrderId?: string }
export interface ReturnMoneyPreview {
  worth: number
  tillRefund: number
  debtReduced: number
  parts: { way: PayWay; amount: number }[]
  replacementTotal: number
  shippingPayer: 'shop' | 'customer'
  shippingFee: number
  netRefund: number
  stillOwes: number
  pointsReversed: number
  pointsRestored: number
  giftWithPurchase?: { hasFreeGift: boolean; unreturnedGifts: { line: string; name: string; count: number }[]; requiresGiftReturn: boolean }
  currency: string
}
/** A customer's self-service online return or exchange request (`after/returns.ts`). */
export interface ReturnRequest {
  id: string
  number: string
  order: string
  row: string
  who: string
  kind: 'return' | 'exchange'
  lines: ReturnLinePick[]
  reason: ReturnReason
  words: string
  photos?: string[]
  exchange?: ReturnExchangeChoice
  hold?: ReturnHold
  shippingPayer: 'shop' | 'customer'
  shippingFee: number
  state: ReturnRequestState
  approveKey?: string
  refuseWhy?: string
  inspection?: { by: string; at: number; items: ReturnInspectItem[] }
  settled?: ReturnSettled
  steps: ReturnStep[]
  by: string
  at: number
}

export const after = defineModuleKinds({
  id: 'after',
  source: ({ get, send }) => ({
    after: {
      siteCheckLink: (id, reissue) => get<{ path: string; url: string; gen: number; until: number }>(`/after/site-check-link?id=${encodeURIComponent(id)}${reissue ? '&reissue=1' : ''}`),
      approveReturn: (id, body = {}) => send<ReturnRequest>(`/after/returns/${encodeURIComponent(id)}/approve`, body),
      refuseReturn: (id, body) => send<ReturnRequest>(`/after/returns/${encodeURIComponent(id)}/refuse`, body),
      editReturn: (id, body) => send<ReturnRequest>(`/after/returns/${encodeURIComponent(id)}/edit`, body),
      inspectReturn: (id, body) => send<ReturnRequest>(`/after/returns/${encodeURIComponent(id)}/inspect`, body),
    },
  }),
  page: { part: 'orders', group: 'sell', after: 'deliver' },
  finds: true,
  kinds: {
    claim: kind<Claim>('orders', { href: (id) => to('after', 'claim', id) }),
    care: kind<Care>('customers'),
    errand: kind<Errand>('orders', { href: (id) => to('after', 'visit', id) }),
    siteCheck: kind<SiteCheck>('orders'),
    returnRequest: kind<ReturnRequest>('orders', { href: (id) => to('after', 'returns', id) }),
  },
})

declare module '../base/kind.ts' {
  interface HouseFields {
    /** Pre-delivery site-readiness photo gate (off by default; turning it off releases waiting orders). */
    siteCheck?: { on?: boolean; approvalDays?: number; linkDays?: number; limitPerHour?: number }
    /** Online customer self-service returns & exchanges (OFF by default until `days > 0` is set). */
    returns?: { days?: number; holdHours?: number; customerShipFee?: number }
  }
  interface SourceFields {
    after?: {
      siteCheckLink(id: string, reissue?: boolean): Promise<{ path: string; url: string; gen: number; until: number }>
      approveReturn(id: string, body?: { key?: string; note?: string }): Promise<ReturnRequest>
      refuseReturn(id: string, body: { why: string }): Promise<ReturnRequest>
      editReturn(id: string, body: { lines?: { line: string; count: number }[]; exchange?: { row: string; count: number } | null; shippingPayer?: 'shop' | 'customer'; shippingFee?: number; note?: string }): Promise<ReturnRequest>
      inspectReturn(id: string, body: { key: string; items: ReturnInspectItem[]; way?: PayWay }): Promise<ReturnRequest>
    }
  }
}
