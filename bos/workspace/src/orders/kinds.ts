// origin: siso build. Kinds and menu metadata for Orders. Browser-safe, zero React/server imports.
import { defineModuleKinds, kind, to, type Lang } from '../base/kind.ts'
import type { Came, Net, Off } from '../base/model.ts'

/** Let through without the part that is paid ahead: who, why, and what had to be there then (`trade/ahead.ts`). */
export interface Passed { by: string; at: number; why: string; need: number }
/** One part of what an order comes to. */
export interface DuePart { on: string; cents: number }
/** One question after a sale. `key`: the address it is answered at. `score`: 1 to 5, once; `wrote`: who wrote it down, when they did not themselves. */
export interface HowWas { key: string; by: string; at: number; score?: number; words?: string; got?: number; wrote?: string
  /** Pictures they put with it ("kept:…"), and that the shop may show all of it under their first name. */ photos?: string[]; may?: true
  /** Somebody here read it: it stands in the shop, or it does not and why. And what we answered under it. */ show?: { yes: boolean; why?: string; by: string; at: number }; reply?: { words: string; by: string; at: number } }
/** An order a marketplace took (`deliver/market.ts`): which one, its number there, how far it is by our words and by theirs, and what they keep of it. */
export interface MarketSale { at: string; id: string; state: MarketState; said: string; bought: string; /** What they keep of it, one figure for each kind. */ fees?: MarketFees; /** What they took off for the customer and pay back to us: nothing in the end, and both are said. */ gave?: number; /** The number of the parcel, and whose it is. */ code?: string; carrier?: string }
export interface MarketFees { fixed?: number; service?: number; paying?: number; ship?: number; other?: number }
export type MarketState = 'wait' | 'send' | 'sent' | 'over' | 'off' | 'back'
export type OrderFrom = 'chat' | 'web' | 'market' | 'trade'
/** `until`: the price holds until that day. `told`: when it went out to them, and `why` they said no. */
export interface Quote { step: 'new' | 'talk' | 'sent' | 'yes' | 'no'; title?: string; /** How near they are to buying. */ heat?: Heat; /** What they looked at: rows of what is sold. */ likes?: string[]; /** The advert somebody says it was. */ advert?: string; until?: string; told?: number; why?: string; at: number
  /** Decisions stay with the exact version that was reviewed. */
  reviews?: { n: number; by: string; at: number; approved: boolean; /** Why it may go under its lowest price. */ why?: string; /** Whom it was for: a yes for one customer is none for another. */ customer?: string }[]
  conversion?: string
  /** Each one that went out, as it went out. */ versions?: QuoteVersion[]; /** So many percent of it before we begin. */ deposit?: string; /** Paid in parts, by one of the plans of the house. */ plan?: string
  /** They said yes to this one on their own page. */ took?: { n: number; name: string; at: number }
  /** Owner's column on the sales board (`order-rules/board.ts`), deal certainty (0..100), and expected close month ("YYYY-MM"). */
  col?: string; sure?: number; closeMonth?: string }
/** A quote as it was sent: never changed, only followed by the next (`trade/versions.ts`). */
export interface QuoteVersion { discountReason?: string; group?: string; n: number; at: number; by: string; lines: OrderLine[]; off?: Off; taxIn?: boolean; currency: string; until?: string; deposit?: string; parts?: DuePart[]; all: number }
export type Heat = 'warm' | 'cold' | 'later'
export interface Placed { /** Checkout delivery amount already included in the order. */ buyerFee?: number; way: string; pickup?: boolean; to?: string; phone: string; email?: string; pay: 'delivery' | 'transfer' | 'card'; lang: Lang; thread: string; /** Which shop it came through, where it was not the main one (`shop/shops.ts`). */ shop?: string; /** What bringing it costs is still to be told. */ later?: boolean; days?: string
  /** It waits for our yes, and its goods are kept for it until then (`orders/waits.ts`). `ended`: they lie free again since. */ holds?: { until: number; ended?: number }
  /** Whose rewards card it counts for: a name only they and the shop know. What they had for points with it. */ card?: string; gift?: { id: string; points: number }
  /** What they drew in the shop's game, a day at a time, kept on the newest order that has reached them. */ won?: { day: string; points: number; /** Which jar they took. */ pick: number; at: number }[]
  /** It comes again every so many weeks, next on that day. `then`: the order that came after it, which goes on from there. `off`: they stopped it. `held`: the day it could not be made. */ again?: { weeks: number; next: string; then?: string; off?: true; held?: string } }
export type OrderState = 'draft' | 'confirmed' | 'ready' | 'over' | 'cancelled'
export interface OrderStep { id: string; to: OrderState; by: string; at: number; why?: string }
/** `stock`: the row it is. When that lies on a shelf, it is taken from there as the order is handed over. `cost`: unit cost in whole minor units carried from an imported sale with no stock trips (hidden from cost-blind roles). */
export interface OrderLine { colour?: string; id: string; words: string; count: number; /** Rung up by the box of so many; how many and the price are of one piece all the same. */ by?: number; price: number; cost?: number; off?: Off; tax: string; stock?: string; /** Which ones, by their id, where each has a number of its own. */ pieces?: string[]; /** For a set (`making/`): the leaf parts per unit as the recipe stood when sold, so returns put back the same parts. */ parts?: { row: string; n: number }[]; /** "No sugar". */ note?: string }
export interface OrderBack { id: string; counter?: { drawer: string; replacement?: string; way?: 'cash' | 'transfer'; shelf: boolean }; by: string; at: number; why?: string; lines: { line: string; count: number }[]; /** Its money stays with us for the next time. */ credit?: number }
/** Immutable audit entry recorded whenever buyer details are corrected on an issued order/invoice (`orders/buyer-details.ts`). */
export interface OrderBuyerFix { id: string; by: string; at: number; why: string; was: { who: string; place?: string; to?: { name?: string; phone?: string }; note?: string } }
/** Snapshot of editable fields stored before and after an in-place edit of a finished sale (`orders/save-sale.ts`). */
export interface OrderEditShot {
  who: string
  row?: string
  seller?: string
  note?: string
  off?: Off
  taxIn?: boolean
  total: number
  lines: { id: string; words: string; count: number; price: number; off?: Off; tax: string; stock?: string }[]
}
/** Immutable audit entry recorded whenever a finished sale is edited in place (`orders/save-sale.ts`). */
export interface OrderEdit { id: string; by: string; at: number; why: string; was: OrderEditShot; now: OrderEditShot }
/** Something somebody ordered. Every price is in whole cents, `tax` is a percentage in words ("20"). What it comes to: `orders/order.ts`. */
export interface Order {
  /** Reference of an externally issued tax invoice. It stays on the sale even if a paper is voided. */
  einvoice?: string
  /** Its customer was one seller's, and was erased: whoever is named on it as well sees it no more than before. */
  unled?: true
  /** The private price comparison is kept in each owner's notice. */
  supplierReview?: { n: number; request: string; customer: string }
  /** Server links to purchases placed by the seller. No supplier identity or price. */
  supplierBuys?: string[]
  /** Its goods are ordered, or came. Only the server writes it, and it says neither from whom nor for how much. */
  supplied?: 'ordered' | 'here'
  /** The picks this order was made from, so a press whose answer got lost finds it again. */
  supplierPicks?: { id: string; by: string; line: string; colour?: string; stock?: string; press?: string; expires?: number; review?: true }[]
  id: string; number: string; who: string; /** The row they are, in whichever table. */ row?: string; lines: OrderLine[]; off?: Off; /** The prices have the tax in them already. */ taxIn?: boolean; currency: string
  discountReason?: string
  /** A manual reduction outside the delegated allowance. Never includes cost. */
  discountLog?: { by: string; at: number; cents: number; basisPoints: number; reason: string }
  /** Sold under its lowest price or its cost: who let it, why, and for each line what it went for before tax and what the least was. Only the server writes it,
   *  and `floor` is told to nobody who may not see what things cost. */
  marginLog?: { by: string; at: number; reason: string; lines: { line: string; price: number; floor?: number }[] }[]
  /** Sold while at least one stocked line had no known cost on file (`allowUnknownCost`). Server-written, owner-visible mark. */
  unknownCostLog?: { by: string; at: number; note: string; lines: { line: string; words: string; price: number }[] }[]
  state: OrderState; /** Every state it came to, and who brought it there. */ steps: OrderStep[]
  /** The day it is wanted for ("2026-12-24"), and the hour ("12:30"). */ day?: string; time?: string; note?: string; /** Who looks after it, when that is not who wrote it. */ whose?: string
  /** What came back, one entry each time. */ back?: OrderBack[]
  /** Ordered in the shop on the web: how it goes to them, how they pay, and the talk that is theirs. */ placed?: Placed
  /** Sold at the counter, in this drawer. A draft with one is a sale on hold. */ drawer?: string; /** A different ticket for every hold and every recall, including a second hold of the same bill. */ parked?: string; claim?: string; /** Its receipt, open to whoever has the link. */ web?: { key: string; by: string; at: number }; by: string; at: number
  /** How it reached us, when that was not over the counter. */ from?: OrderFrom
  /** Sales channel carried on every order and its invoice (e.g. shop, chat, web, market, trade, direct, wholesale). */ channel?: string
  /** Sub-source within the channel (e.g. storefront, chat account, branch, campaign). */ subSource?: string
  /** Seller who owns this sale (`person.id`); defaults to `whose ?? by`. */ seller?: string
  /** Where it has to go. */ place?: string; /** How they heard of us. */ heard?: string
  /** What somebody asked for, before it is an order: how far that is. */ quote?: Quote; /** Sold on somebody else's marketplace. */ market?: MarketSale
  /** Bought with their points: `off` is what that took off. */ gift?: { id: string; name: string; points: number }
  /** They were asked how it was, and what they said (`customers/how.ts`). */ asked?: HowWas
  /** Who receives it there, when that is not who ordered (`trade/`). */ to?: { name?: string; phone?: string }
  /** Paid in parts: what is due on which day, the first on the day it was agreed (`trade/parts.ts`). */ parts?: DuePart[]
  /** So much of it before we begin, in cents. */ deposit?: number
  /** What brought them, as their browser or their talk had it (`came/`). `heard` is what they said themselves, and goes before it. */ came?: Came
  /** The talk it was made from. */ thread?: string; /** The shift desk account it belongs to. */ desk?: string; /** Claimed on an evening live: which one, and until when its goods are kept without the money. */ evening?: { id: string; until?: number; /** When they were told what they have and how to pay it. */ told?: number }
  /** So many percent had to be paid ahead when it was confirmed. Only the server writes it (`people/stands.ts`). */ ahead?: string
  overLimitAtSubmit?: boolean
  creditOverride?: { override: true; by: string; at: number; reason: string }
  /** Packed before the part ahead was there. */ passed?: Passed; /** Sent in from their own page (`trade/`): what each line cost when they saw it, and the lines as they sent them. It stays so. */ saw?: { at: number; prices: Record<string, number>; lines?: OrderLine[] }
  /** Spoken partner code entered at the till, shop or chat (`partners/`), and buyer discount cents given by it. */ partnerCode?: string; partnerOff?: number
  /** Promo code applied (`goods-prices/promos.ts`), in whole cents, and optional owner yes when below cost. */ promo?: { code: string; cents: number; belowCostYes?: { by: string; at: number } }
  /** Internal approval inside a buying company (`trade/company.ts`): who placed it, whether it awaits a yes inside their company, and who said yes up to what sum. */ company?: { by: string; name?: string; need?: boolean; yes?: { by: string; name: string; at: number; total: number } }
  /** Approved one-time price-tier exception consumed by this order (`orders/price-exception.ts`). */ priceException?: string
  /** Cancelled order this replacement order was re-issued from (`orders/reissue.ts`). */ reissuedFrom?: string
  /** Replacement order created when this cancelled order was re-issued (once only). */ reissuedTo?: string
  /** Explicit payment mode declared at re-issue (never inherited from old payments). */ reissuePayMode?: 'cash' | 'transfer' | 'card' | 'cod' | 'credit'
  /** Order may be handed over ahead of incoming stock; its true cost is filled in once when the covering purchase arrives. */ sellAhead?: boolean
  /** Append-only audit history of post-issue buyer-detail corrections (never alters lines, prices, or payments). */ buyerFixes?: OrderBuyerFix[]
  /** Append-only audit history of in-place edits on finished sales (`orders/save-sale.ts`). */ edits?: OrderEdit[] }
/** A brand-new product proposed on the spot by a seller while fulfilling a buy-for-sale order. */
export interface ProductProposal {
  id: string
  name: string
  code?: string
  supplierRow: string
  supplierName: string
  supplierCode?: string
  sellPrice: number
  currency: string
  order?: string
  state: 'pending' | 'approved' | 'refused'
  createdRow?: string
  decidedBy?: string
  decidedAt?: number
  note?: string
  by: string
  at: number
}
/** One line as it stood when a yes was asked for: `price` as it is sold, `net` before tax, both for the whole line in whole cents. */
export interface AskedPrice { line: string; stock?: string; words: string; count: number; price: number; net: number }
/** One-time approval allowing a seller to sell specific items to a customer below their usual price tier. */
export interface PriceException {
  id: string
  seller: string
  row?: string
  who?: string
  tier: string
  items: string[]
  /** The draft it was asked on. The yes is for that order, at these prices or better, and for no more pieces than these. */
  forOrder?: string
  asked?: AskedPrice[]
  currency?: string
  reason: string
  state: 'pending' | 'approved' | 'refused' | 'used'
  decidedBy?: string
  decidedAt?: number
  note?: string
  order?: string
  usedAt?: number
  by: string
  at: number
}
/** Seller's daily end-of-day handover report with sales summary and chat reply-time metrics. */
export interface SellerEodReport {
  id: string
  day: string
  seller: string
  currency: string
  orders: number
  gross: number
  returns: number
  net: number
  byChannel: Record<string, number>
  bySubSource: Record<string, number>
  chatsHandled: number
  unansweredChats: number
  medianReplyMin?: number
  maxReplyMin?: number
  note?: string
  by: string
  at: number
}
/** `price`: what it costs that evening, when that is less. `most`: so many and no more. */
export interface Shown { id: string; code: string; good: string; price?: number; most?: number }
/** One comment, read once: its `id` is its name where it was written, so the same one brought in twice is one. `got`: what each claim came to. */
export interface LiveWord { id: string; who: string; words: string; at: number; is: 'claim' | 'cancel' | 'asks' | 'phone' | 'much' | 'other'; got?: { show: string; n: number; order?: string; /** Why there was none. */ no?: 'gone' | 'most' | 'price' }[] }
/** An evening live (`evening/`): what is shown, each with a short code, and what people wrote. `minutes`: so long a claim is kept without the money. `strict`: a code alone is no claim. */
export interface Evening { id: string; name: string; net?: Net; state: 'plan' | 'on' | 'over'; shows: Shown[]; said: LiveWord[]; minutes: number; most: number; strict?: boolean; began?: number; ended?: number; by: string; at: number }

export const orders = defineModuleKinds({
  id: 'orders',
  source: ({ raw }) => {
    const ask = (path: string) => (body: object) => raw(`/modules/orders/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    return { orderBuyer: ask('buyer-details'), orderCustomer: ask('chat-customer'), orderDay: ask('eod-report'), orderFromSupplier: ask('buy-for-sale'), orderLowPrice: ask('price-exception'), orderReissue: ask('reissue') }
  },
  page: { part: 'orders', group: 'sell', sideGroup: 'sell', after: '^' },
  asks: true,
  finds: true,
  kinds: {
    order: kind<Order>('orders', { href: (id) => to('orders', id) }),
    evening: kind<Evening>('orders'),
    priceException: kind<PriceException>('orders'),
    productProposal: kind<ProductProposal>('orders'),
    eodReport: kind<SellerEodReport>('orders'),
  },
})

declare module '../base/kind.ts' {
  interface HouseFields {
    /** Optional selling policy overrides. Defaults: prices agreed per order down to cost with no approval step; sellAhead off unless enabled or linked to a purchase. */
    sellingPolicy?: { editSoldInvoice?: boolean; manualBuying?: boolean; fixedPriceList?: boolean; priceExceptionApproval?: boolean; sellAhead?: boolean; allowUnknownCost?: boolean; /** Since when (ms) a sale beyond the stock has a draft purchase written by itself, for whoever buys to confirm (`supply/sells.ts`). None or 0: it has not. */ buyShort?: number; /** Who needs no second person for money back, a wrong payment, a paid sale that is called off, paying a supplier and a cost that jumps: `owner` and role ids. Only they say yes to money back of others. Never an AI, never a set-off. Empty or left out: nobody (`base/line.ts`). */ alone?: string[] }
  }
  interface SourceFields {
    orderBuyer?(body: object): Promise<Response>
    orderCustomer?(body: object): Promise<Response>
    orderDay?(body: object): Promise<Response>
    orderFromSupplier?(body: object): Promise<Response>
    orderLowPrice?(body: object): Promise<Response>
    orderReissue?(body: object): Promise<Response>
  }
}
