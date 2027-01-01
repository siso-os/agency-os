// origin: siso build. Kinds owned by Customers: trade buyers, yearly agreements (accord), debt set-offs (offset), and call logs.
import { defineModuleKinds, kind } from '../base/kind.ts'
import type { Off, Partner, Signed } from '../base/model.ts'

/** What a customer is to us (`trade/kind.ts`). */
export type BuyerIs = 'person' | 'firm' | 'dealer' | 'seller' | 'project'
/** What an invoice says of a firm: its legal name, its tax number, its address. */
export interface Firm { name: string; tax: string; place: string }
/** Purchasing role of one person at a buying company (`trade/company.ts`). */
export type BuyerRole = 'buyer' | 'approver' | 'admin'
/** Somebody at a customer, kept because they said yes to it (`yes`: when that was). Whoever is taken out is gone from the log as well. */
export interface BuyerPerson { id: string; name: string; does?: string; phone?: string; email?: string; main?: true; yes: number; /** Purchasing role on their own page (`trade/company.ts`). Left out: plain contact or buyer. */ role?: BuyerRole; /** Per-order spending limit in whole minor currency units. Left out: no limit. */ limit?: number; /** Paused: may not sign in or approve. */ off?: true }
/** Who sent a customer (`trade/sent.ts`): another customer or a partner (`row`), or a name somebody typed. Another one closes it (`until`). */
export interface Sender { id: string; row?: string; words?: string; by: string; at: number; until?: number }
export type PlaceKind = 'shop' | 'store' | 'site' | 'office' | 'home'
export interface BuyerPlace { id: string; kind: PlaceKind; name: string; place: string; who?: string; phone?: string }
/** Historical loyalty point ledger line carried over from a previous system (`loyal_so_diem`). */
export interface PointHistoryEntry { id: string; why: 'order' | 'back'; points: number; at: number; number: string; of?: string }
/** A customer who buys all year (`trade/`), under the id of their row. `code`: how a bank transfer names them. `page`: they may come in on their own page. `seller`: the supplier they are to us as well. */
export interface Buyer { id: string; code: string; group?: string; places?: BuyerPlace[]; page?: boolean; seller?: string; by: string; at: number
  /** What they are to us, when somebody said so, and what an invoice says of them. */ is?: BuyerIs; firm?: Firm; people?: BuyerPerson[]; /** Who sent them: the open one is the one that counts. */ sent?: Sender[]; /** They send us customers, for this share, over this link of ours (`trade/sent.ts`). */ partner?: Partner
  /** Carried-over loyalty point history before `house.points.since`. */ pointsHistory?: PointHistoryEntry[] }
/** What was agreed with one of them, from a day until a day. It changes only as a draft: `asks` waits for an owner, `sent` for their name. `prices`: by row, in cents; `limit` in cents. */
export interface Accord { id: string; number: string; row: string; who: string; group?: string; prices?: Record<string, number>; days?: number; limit?: number; /** With a partner: what they get of a sale, in hundredths of a percent. It says nothing of what they pay themselves. */ share?: number; currency: string; from: string; until: string; note?: string
  state: AccordState; /** An owner agreed to these very terms. */ yes?: { by: string; at: number; seal: string }; /** What they put their name to, as a SHA-256 of the terms. */ signed?: Signed & { seal: string }; off?: { by: string; at: number; why: string }; by: string; at: number }
export type AccordState = 'draft' | 'asks' | 'sent' | 'signed' | 'off'
/** What they owe us set against what we owe them (`trade/offset.ts`). `was`: both sides as they stood when it was proposed. */
export interface Offset { id: string; number: string; row: string; seller: string; who: string; cents: number; currency: string; was: { theirs: number; ours: number }; why: string; state: 'asks' | 'done' | 'no' | 'undo' | 'back'
  steps: { to: Offset['state']; by: string; at: number; why?: string }[]; /** What it wrote: the payments, and the bill that paid our side. */ did?: { pays: string[]; /** And what stands on debts from before this book, which keep their payments themselves. */ old?: { debt: string; pay: string }[]; bill: string }; by: string; at: number }
/** A customer was rung up, or did not answer, or it can wait. Who is next, and why: `calls/who.ts`. */
export interface Call { id: string; /** The row or the talk they are. */ to: string; name: string; /** The reason they stood there for. */ why: string; how: 'spoke' | 'missed' | 'later' | 'skip'; by: string; at: number; words?: string
  /** Not before this day. `word`: they said themselves that it is done by then. */
  again?: string; word?: boolean
  /** How far they are, where that cannot be read from what they bought: they are thinking about it, or they will not buy, each with why (`customers/stage.ts`). */
  stage?: 'talking/back' | 'talking/see' | 'talking/price' | 'no/wrong' | 'no/refused' | 'no/mistake' | 'no/asked'
  /** It was about what they owe (`debts/`): how it went, and what they promised to pay by `again`, in cents. */ owed?: { went: Went; promised?: number; currency: string }
  /** A promise to pay was cancelled with a reason; kept for the audit trail. */ off?: { by: string; at: number; why: string } }
/** The way to pay was sent, they answered, nobody did, they promised a day, they refused, the number is wrong, they say it is paid. */
export type Went = 'sent' | 'answered' | 'silent' | 'promised' | 'refused' | 'wrong' | 'says'

/** State of a single-use customer coupon (`customers/coupons.ts`). */
export type CouponState = 'new' | 'used' | 'cancelled'
/** A single-use discount code minted from loyalty points or granted by an owner. Terms are frozen when minted. */
export interface Coupon {
  id: string
  code: string
  /** Customer row this coupon is locked to; omitted for a bearer coupon granted by an owner. */
  row?: string
  /** Reward id it was minted from, when bought with points. */
  gift?: string
  name: string
  off: Off
  most?: number
  least?: number
  /** Points spent to mint it; 0 for an owner free grant. */
  points: number
  /** Optional last valid day (YYYY-MM-DD, inclusive). */
  until?: string
  state: CouponState
  /** Order id where it was spent, set on transition new -> used. */
  usedOn?: string
  usedAt?: number
  /** Reason written when cancelled. */
  why?: string
  by: string
  at: number
}

export interface ContactKey {
  id: string; row: string; by: string; at: number; source: 'manual' | 'integration'
  kind: 'phone' | 'email' | 'fb_psid' | 'zalo_id' | 'pancake_id' | 'haravan_id' | 'market_buyer' | 'tiktok_id'
  value: string
}

export interface TierPlan {
  id: 'tiers'; currency: string; months: number; reviewMonth: number; days: number; policy: 'annual' | 'immediate'
  levels: { id: string; name: string; min: number }[]; by: string; at: number
}
export interface MemberTier {
  id: string; level: string; spend: number; since: string; checked: string
  history: { from?: string; level: string; name: string; direction: 'first' | 'up' | 'down'; day: string; spend: number }[]
}

export interface TriOffsetStep { to: 'asks' | 'done' | 'no' | 'undone'; by: string; at: number; why?: string }
/** Three-party debt offset: Customer A owes us, we owe Supplier C, settled by equal whole-cent amount with zero cash movement. */
export interface TriOffset {
  id: string
  number: string
  customerRow: string
  customerName: string
  supplierRow: string
  supplierName: string
  bridge?: string
  cents: number
  currency: string
  was: { customerOwes: number; supplierOwed: number }
  why: string
  state: 'asks' | 'done' | 'no' | 'undone'
  steps: TriOffsetStep[]
  settled?: { payments: string[]; bill?: string }
  by: string
  at: number
}

export const customers = defineModuleKinds({
  id: 'customers',
  source: ({ raw, send, doors }) => doors ? {
    triOffset: (body) => raw('/modules/customers/tri-offset', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), triParties: (currency) => raw(`/modules/customers/tri-offset?currency=${encodeURIComponent(currency)}`),
    trade: { link: (row) => send<{ link: string; until: number }>('/trade/link', { row }), inside: async (row) => (await send<{ in: { at: number; on: string }[] }>('/trade/in', { row })).in, shut: (row) => send('/trade/shut', { row }) },
    customerPortal: { link: (row) => send<{ path: string; url: string; until: number }>('/customers/portal-link', { row }), shut: (row) => send('/customers/portal-shut', { row }) },
  } : {},
  page: { group: 'sell', sideGroup: 'sell', after: 'till' },
  asks: true,
  kinds: {
    tierPlan: kind<TierPlan>('customers'),
    memberTier: kind<MemberTier>('customers'),
    contactKey: kind<ContactKey>('customers'),
    buyer: kind<Buyer>('orders'),
    accord: kind<Accord>('orders'),
    offset: kind<Offset>('bills'),
    triOffset: kind<TriOffset>('bills'),
    call: kind<Call>('customers'),
    coupon: kind<Coupon>('orders'),
  },
})

declare module '../base/kind.ts' {
  interface HouseFields {
    /** What trade customers pay and how. */ groups?: import('../base/model.ts').PriceGroup[]; days?: number; plans?: import('../base/model.ts').PartPlan[]
  }
  interface SourceFields {
    /** The page of a customer who buys all year (`trade/`): a link that lets one device in, who is in, and everybody out. */
    trade?: { link(row: string): Promise<{ link: string; until: number }>; inside(row: string): Promise<{ at: number; on: string }[]>; shut(row: string): Promise<unknown> }
    /** One-time self-service customer page link (`/k`): orders, open balance, warranties, and points. */
    customerPortal?: { link(row: string): Promise<{ path: string; url: string; until: number }>; shut(row: string): Promise<unknown> }
    /** One's debt to us set against ours to another (`customers/requests.ts`): asked for, answered, undone, and everybody there is to choose from. */
    triOffset?(body: object): Promise<Response>
    triParties?(currency: string): Promise<Response>
  }
}
