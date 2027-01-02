// origin: siso build. The kinds of data Deliveries keeps (`parcel`, `report`) and the tiny facts the first page needs.
import { defineModuleKinds, kind } from '../base/kind.ts'
import type { OrderBack, PaperAt } from '../base/model.ts'

/** Why free delivery was suggested when a parcel was made. */
export type FreeShipReason = 'over_amount' | 'web_paid_online' | 'none'
/** Recorded free-delivery suggestion and any seller override with reason (immutable once created). */
export interface FreeShip { free: boolean; suggested: boolean; reason: FreeShipReason; override?: { by: string; at: number; why: string } }

/** One box on its way to whoever ordered (`deliver/`). An order has one that is alive, and a new one when it goes out again. `number` is what we call
 *  it and what a carrier is told, `code` what they call it. `cod` is what they take at the door for us, fixed once it is made. */
export interface Parcel { id: string; order: string; number: string; /** One of `House.carriers`, or our own driver. */ carrier: string; code?: string; driver?: string; state: ParcelState; steps: ParcelStep[]; to: { name: string; phone?: string; place?: string }
  cod: number; buyerFee?: number; /** Free-delivery suggestion and decision kept for audit. */ freeShip?: FreeShip; currency: string; /** What they ask for bringing it. */ fee?: number; grams?: number; /** Lines that lie ready. */ picked?: string[]; packed?: { by: string; at: number }; /** Of a part that comes back: which lines, and how many. Without it all of it does. */ part?: OrderBack['lines']; /** What the store found in one that came back. */ got?: ParcelGot; note?: string; by: string; at: number }
export type ParcelState = 'made' | 'taken' | 'out' | 'over' | 'back' | 'off'
/** `on`: the day it was so, which is not always the day somebody wrote it down. `from`: somebody saw it, the carrier told us, or their file said so. */
export interface ParcelStep { id: string; to: ParcelState; on: string; from: 'hand' | 'carrier' | 'file'; by: string; at: number; why?: string }
export interface ParcelGot { how: 'whole' | 'broken' | 'short'; then: 'shelf' | 'again'; why?: string; by: string; at: number }
/** A file of a carrier or a marketplace, read once and kept (`deliver/statement.ts`, `deliver/payout.ts`): what each line of it was held against. */
export interface Report { reference?: string; id: string; of: 'carrier' | 'orders' | 'payout'; from: string; file: string; /** Made of what stands in it: the same file again is this one. */ mark: string; on: string; currency: string; lines: ReportLine[]; /** What they kept for their work, all of it, and our paper for that. */ fees?: number; bill?: string; by: string; at: number }
/** `cents`: what they say they took, `should`: what we say. `right`: paid with it. Only a matched line moves money. Reviews never do. */
export type Resolution = 'theirs' | 'claim' | 'other'
export type ReviewRole = 'owner' | 'chief' | 'accountant'
export interface ReviewStep { by: string; role: ReviewRole; at: number; why: string; action: Resolution | 'approve' | 'return' }
export interface ReportLine { buyerFee?: number; goodsNet?: number; reviews?: ReviewStep[]; row: number; name: string; parcel?: string; order?: string; cents?: number; should?: number; fee?: number; is: 'ready' | 'right' | 'differs' | 'unknown' | 'known' | 'moved' | 'refused'; why?: string; closed?: { how: Resolution; why: string; by: string; at: number } }

export interface CarrierQuoteOffer { id: string; name: string; by: 'own' | 'hand' | 'ghn' | 'easypost' | 'ghtk' | 'vtp'; price?: { cents: number; currency: string; by?: string }; wrong?: string; cheapest: boolean; soonest: boolean }
export interface CarrierQuoteResult { order: string; currency: string; offers: CarrierQuoteOffer[] }
export interface CarrierQuoteAsk { order: string; grams?: number; cod?: number; to?: { name?: string; phone?: string; place?: string; code?: string; city?: string; state?: string; zip?: string; country?: string }; from?: { name?: string; phone?: string; place?: string; code?: string; city?: string; state?: string; zip?: string; country?: string } }

export type PaperKind = 'registration' | 'inspection' | 'insurance' | 'licence' | 'other'
export interface VehiclePaper { id: string; kind: PaperKind; number?: string; issued?: string; expires: string; /** Person id when `kind === 'licence'`. */ driver?: string; note?: string; by: string; at: number }
/** One of the shop's own delivery vehicles (`deliver/fleet.ts`). */
export interface Vehicle { id: string; plate: string; name: string; kind: 'truck' | 'van' | 'bike' | 'other'; driver?: string; startKm: number; state: 'active' | 'service' | 'retired'; papers: VehiclePaper[]; note?: string; by: string; at: number }
export interface FleetStop { id: string; seq: number; parcel?: string; order?: string; name?: string; place: string; state: 'waiting' | 'delivered' | 'failed'; note?: string; doneAt?: number; doneBy?: string }
/** A multi-stop delivery trip by one of the shop's own vehicles, tied to parcels/orders (`deliver/fleet.ts`). */
export interface FleetTrip { id: string; number: string; vehicle: string; driver: string; on: string; state: 'planned' | 'running' | 'done' | 'cancelled'; stops: FleetStop[]; kmStart?: number; kmEnd?: number; startedAt?: number; endedAt?: number; warning?: string; cancelWhy?: string; note?: string; by: string; at: number }
export type FleetCostKind = 'fuel' | 'repair' | 'toll' | 'parking' | 'insurance' | 'inspection' | 'other'
/** A fuel or repair cost on a shop vehicle; waits for an owner's yes (`deliver/fleet.ts`). */
export interface FleetCost { id: string; vehicle: string; trip?: string; kind: FleetCostKind; on: string; cents: number; currency: string; ml?: number; km?: number; fullTank?: boolean; note?: string; /** The receipt: pictures kept with `of: 'fleetCost/<id>'`, so whoever answers can open them. */ papers?: PaperAt[]; state: 'waiting' | 'approved' | 'declined'; decided?: { by: string; at: number; yes: boolean; why?: string }; by: string; at: number }

export type CodDiscrepancyState =
  | 'matched'
  | 'pending_cod'
  | 'overdue_cod'
  | 'short_remit'
  | 'over_remit'
  | 'return_missing'
  | 'return_received'
  | 'unknown_tracking'
  | 'duplicate_batch'

export type ReturnCondition = 'good' | 'damaged' | 'missing_items'

export interface CodPayoutInputRow {
  carrier: string
  trackingCode: string
  remittedMinor: number | bigint
  shippingFeeMinor?: number | bigint
  returnFeeMinor?: number | bigint
  settledAt: string
  batchRef: string
}

export interface CodPayoutBatchLine {
  row: number
  carrier: string
  trackingCode: string
  parcelId?: string
  orderId?: string
  expectedMinor: number
  remittedMinor: number
  shippingFeeMinor: number
  returnFeeMinor: number
  deltaMinor: number
  feeDeltaMinor?: number
  settledAt: string
  batchRef: string
  state: CodDiscrepancyState
  why?: string
}

/** Audited carrier COD payout batch persisted once per unique batch/tracking pair (`deliver/cod-reconcile.ts`). */
export interface CodBatch {
  id: string
  batchRef: string
  carrier: string
  currency: string
  settledAt: string
  file?: string
  lines: CodPayoutBatchLine[]
  expectedTotalMinor: number
  remittedTotalMinor: number
  shippingFeeTotalMinor: number
  returnFeeTotalMinor: number
  deltaTotalMinor: number
  by: string
  at: number
}

export interface CodDisputeEntry {
  status: 'disputed' | 'resolved'
  reason: string
  by: string
  at: number
}

/** Audited dispute or resolution recorded against a COD or return discrepancy (`deliver/cod-reconcile.ts`). */
export interface CodDispute {
  id: string
  key: string
  carrier: string
  trackingCode: string
  parcelId?: string
  orderId?: string
  batchRef?: string
  discrepancy: CodDiscrepancyState
  deltaMinor: number
  currency: string
  status: 'disputed' | 'resolved'
  reason: string
  history: CodDisputeEntry[]
  by: string
  at: number
}

export interface CodReconcileQuery {
  carrier?: string
  state?: CodDiscrepancyState | 'actionable' | 'all'
  overdueDays?: number
  today?: string
}

export interface CodImportAsk {
  rows?: CodPayoutInputRow[]
  csv?: string
  carrier?: string
  batchRef?: string
  settledAt?: string
  file?: string
  preview?: boolean
  overdueDays?: number
}

export interface CodReturnConfirmAsk {
  parcelId?: string
  trackingCode?: string
  condition: ReturnCondition
  note?: string
  action?: 'shelf' | 'again'
}

export interface CodDisputeAsk {
  key?: string
  parcelId?: string
  trackingCode?: string
  carrier?: string
  batchRef?: string
  status: 'disputed' | 'resolved'
  reason: string
}

export const deliver = defineModuleKinds({
  id: 'deliver',
  source: ({ get, send }) => ({
    deliver: {
      quotes: (ask) => send<CarrierQuoteResult>('/modules/deliver/quotes', ask),
      trackLink: (id) => get<{ path: string; url: string }>(`/deliver/track-link?id=${encodeURIComponent(id)}`),
      codSummary: (ask) => {
        const params = new URLSearchParams()
        if (ask?.carrier) params.set('carrier', ask.carrier)
        if (ask?.state) params.set('state', ask.state)
        if (ask?.overdueDays !== undefined) params.set('overdueDays', String(ask.overdueDays))
        if (ask?.today) params.set('today', ask.today)
        const qs = params.toString()
        return get<unknown>(`/modules/deliver/cod-reconcile${qs ? `?${qs}` : ''}`)
      },
      codImport: (ask) => send<unknown>('/modules/deliver/cod-reconcile/import', ask),
      codReturnConfirm: (ask) => send<unknown>('/modules/deliver/cod-reconcile/return', ask),
      codDispute: (ask) => send<unknown>('/modules/deliver/cod-reconcile/dispute', ask),
    },
  }),
  page: { part: 'orders', group: 'sell', after: 'orders' },
  kinds: {
    parcel: kind<Parcel>('orders'),
    report: kind<Report>('bills'),
    codBatch: kind<CodBatch>('bills'),
    codDispute: kind<CodDispute>('bills'),
    vehicle: kind<Vehicle>('orders'),
    fleetTrip: kind<FleetTrip>('orders'),
    fleetCost: kind<FleetCost>('bills'),
  },
})

declare module '../base/kind.ts' {
  interface HouseFields {
    /** Free-delivery rules: free from a set goods subtotal (`over`, minor units) and/or for web orders paid online in full. */
    deliveryFree?: { over?: number; webPaidOnline?: boolean }
    /** Hourly per-IP read cap for public signed parcel tracking links (default 60). */
    parcelTrackLimit?: number
    /** Default COD overdue days threshold for carrier reconciliation (default 3). */
    codOverdueDays?: number
    /** Own-fleet rules: paper expiry warning days, required papers, paper gate mode (`block` | `warn`), and max km per trip. */
    fleet?: { warnDays?: number; requiredPapers?: PaperKind[]; paperMode?: 'block' | 'warn'; maxTripKm?: number }
  }
  interface SourceFields {
    deliver?: {
      quotes(ask: CarrierQuoteAsk): Promise<CarrierQuoteResult>
      trackLink(id: string): Promise<{ path: string; url: string }>
      codSummary(ask?: CodReconcileQuery): Promise<unknown>
      codImport(ask: CodImportAsk): Promise<unknown>
      codReturnConfirm(ask: CodReturnConfirmAsk): Promise<unknown>
      codDispute(ask: CodDisputeAsk): Promise<unknown>
    }
  }
}
