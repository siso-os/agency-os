// origin: siso build. Kinds and menu metadata for Stock. Browser-safe, zero React/server imports.
import { defineModuleKinds, kind } from '../base/kind.ts'

export type OwnIs = 'shown' | 'opened' | 'used'
/** Shown in the shop, opened or used: what is wrong with it, its own pictures, price and warranty. Without a price it is known and not for sale. */
export interface OwnPiece { is: OwnIs; fault?: string; photos?: string[]; cents?: number; months?: number; by: string; at: number }
/** What came in together (`stock/lots.ts`). What is left of it is added up from its trips. `cents` is what one cost, `total` is the exact whole-cent total of the initial batch when it does not divide evenly, `first` what lay there before batches. */
export interface ReceiptRevision { on: string; by: string; why: string; was: number; before: number; n: number; cents: number; issued: number }
export interface Batch { receipt?: { n: number; cents: number; edits: ReceiptRevision[] }; id: string; row: string; code: string; came: string; until?: string; from?: string; cents?: number; total?: number; first?: boolean; /** Warehouse shelf bin (`ShelfBin.id`) where this batch is stored (`stock/bins.ts`). */ shelfBin?: string; by: string; at: number }
export interface PieceTransfer { id: string; phone: string; name?: string; at: number; state: 'pending' | 'approved' | 'rejected'; by?: string; doneAt?: number }
/** Signed authenticity sticker & owner registration (`outside/genuine.ts`, `server/genuine.ts`). */
export interface PieceGenuine { /** Current sticker generation, starting at 1; reprinting bumps it and invalidates older QRs. */ gen: number; /** Registered owner (staff-only, never shown on the public QR page). */ owner?: { phone: string; name?: string; row?: string; at: number }; /** Pending/settled ownership transfer requests from a second phone. */ pending?: PieceTransfer[] }
/** One single thing with a number of its own. Where it is, its trips say. */
export interface Serial { id: string; row: string; batch: string; code: string; by: string; at: number; /** It is sold as itself and not as new (`stock/own.ts`). */ own?: OwnPiece; /** Authenticity QR generation and registered owner. */ genuine?: PieceGenuine }
/** What happened to goods: never changed, only turned back by another. `count` found so many too many or too few, `name` says which pieces an earlier one was.
 *  An `in` of less than nothing: that many of a delivery were written down and never came. */
export interface Trip { id: string; row: string; batch: string; do: 'in' | 'out' | 'move' | 'keep' | 'free' | 'stop' | 'go' | 'cost' | 'count' | 'name'; n: number; on: string; at: number; by: string
  place?: string; /** Where it was moved. */ to?: string; order?: string; /** Whom it went to. */ who?: string; why?: string; /** What one cost after all. */ cents?: number; pieces?: string[]; /** The trip it turns back, or names. */ undoes?: string
  correct?: { qty: number; revision: number }
  /** The ledger still owes these units. No physical batch is taken until delivery. */
  ahead?: { currency: string; supplier: string; order: string; awaiting: boolean; revenue?: number }
  /** Cost information on a supplier allocation, projected for owners only. */
  cover?: { currency: string; order: string; cost: number; profit?: number; closed: boolean; recorded: string }
  /** How many somebody counted. */ found?: number
  /** Read off the row or the slip `order`, and right as long as that says so. */ read?: boolean }
/** So many of one thing: how many go, or how many were found. `was`: how many should have been there when it was counted. */
export interface StoreLine { row: string; words: string; n: number; was?: number
  /** Original balance when a moved line was checked again. An empty row is never a counted zero. */
  draftWas?: number; uncounted?: true; lossCost?: number | null }
/** A slip of the store (`store/`): goods that go out without a sale, a count, or goods carried to another store. A draft moves nothing; a carried one is
 *  on its way from `sent` until it is `done`. What moved stands in the trips that name it. */
export interface StoreSlip { id: string; number: string; do: 'out' | 'count' | 'carry'; state: 'draft' | 'sent' | 'done' | 'off'; /** Why goods go out. */ why?: 'back' | 'waste' | 'own'; /** The supplier they go back to. */ who?: string
  /** The store, and for goods carried the one they go to. */ store: string; to?: string; /** Where they lie on the way. */ way?: string; note?: string
  /** A count somebody handed in who may not finish it: still a draft, and an owner says yes. `back`: to be counted again, and why. */
  handed?: { by: string; at: number; back?: { by: string; at: number; why?: string } }
  lines: StoreLine[]; steps: { to: StoreSlip['state']; by: string; at: number }[]; by: string; at: number }

/** A physical shelf place in a warehouse: zone, aisle and bin (`stock/bins.ts`). */
export interface ShelfBin {
  id: string
  /** Warehouse / store id (`Store.id`, empty string for the main store). */
  store: string
  /** Unique uppercase code within `store`, e.g. `A-01-B2`. */
  code: string
  zone: string
  aisle: string
  /** Bin / shelf slot identifier (kept off `bin`, which is reserved for the workspace recycle bin). */
  slot: string
  name?: string
  off?: true
  by: string
  at: number
}

export const stock = defineModuleKinds({
  id: 'stock',
  source: ({ raw }) => ({
    shelfBins: (body) => raw('/modules/stock/bins', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  }),
  page: { group: 'shelf', sideGroup: 'shelf', after: 'goods' },
  asks: true,
  kinds: {
    shelfBin: kind<ShelfBin>(null),
    batch: kind<Batch>('rows'),
    piece: kind<Serial>('rows'),
    trip: kind<Trip>('rows'),
    slip: kind<StoreSlip>('rows'),
  },
})

declare module '../base/kind.ts' {
  interface RowFields {
    /** Default warehouse shelf bin (`ShelfBin.id`) per store id (`stock/bins.ts`). */
    bins?: Record<string, string>
  }
  interface SourceFields {
    shelfBins?(body: object): Promise<Response>
  }
}
