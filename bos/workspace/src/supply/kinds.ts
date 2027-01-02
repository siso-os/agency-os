// origin: siso build. The kinds of data Supplier stock keeps (`supply`, `pair`) and the tiny facts the first page needs.
import { defineModuleKinds, kind } from '../base/kind.ts'
import type { HoldReason } from '../shop-rules/index.ts'

/** One supplier's own list of what they have and what they ask for it (`supply/`): a file somebody put in, or an address that is read each morning.
 *  What it said the last time it could be read stays, with when that was. Which of our things a line is stands in `Pair`. */
export interface HeldPrice { id: string; readId: string; code: string; name: string; /** The cost in use. Left out: there is none yet. */ was?: number; /** Its money, where the new one is in another. */ wasCurrency?: string; now: number; currency: string; /** Left out: nothing to measure it against. */ deltaPct?: number; status: 'pending' | 'accepted' | 'kept_old' | 'superseded'; decidedBy?: string; decidedAt?: number
  /** Why it waits (`shop-rules/price-swing.ts`), and the limit it was measured with, in hundredths of one percent. */ hold?: HoldReason; limit?: number
  /** Who brought the list in, and whoever stands behind it: who set up the address, or whom the agent works for. Neither may answer it. */ by?: string; fed?: string; at?: number; /** Why it was let through, or not. */ reason?: string }
export interface Stopped { code: string; name: string; price?: number; currency: string; stoppedSince: number }
export type StarReason = 'unreadable_colour' | 'ambiguous_bundle' | 'unit_mismatch' | 'price_outlier' | 'missing_code_or_name'
export type StarDecisionKind = 'map_colour' | 'single_sku' | 'bundle_kit' | 'unit_factor' | 'accept_price' | 'map_identity' | 'ignore_non_product'
export interface StarPattern { reason: StarReason; /** Canonical folded match key (normalized via `../base/fold.ts`). */ folded: string; /** Optional normalized supplier code key. */ code?: string; /** Original raw token for human review. */ raw?: string }
export interface StarDecision { kind: StarDecisionKind; colour?: string; unit?: string; pack?: number; code?: string; name?: string; /** Accepted minor-unit integer price for `price_outlier` (redacted for cost-blind roles). */ acceptedPrice?: number; currency?: string; note?: string }
export interface StarRuleUndo { by: string; at: number; note?: string }
/** Supplier-scoped, deterministic, audited, reversible classification rule (`supply/star-queue.ts`). */
export interface StarRule { id: string; supplier: string; pattern: StarPattern; decision: StarDecision; who: string; at: number; undo?: StarRuleUndo }
/** One-off audited star-flag resolution when not saved as a supplier-wide rule. */
export interface StarResolution { id: string; itemKey: string; reason: StarReason; decision: StarDecision; who: string; at: number; undo?: StarRuleUndo }
/** Non-empty malformed row preserved during sheet read so it is never silently dropped. */
export interface StarMalformedRow { row: number; code?: string; name?: string; colour?: string; unit?: string; pack?: number; price?: number; missingName?: true; raw?: string }
export interface Supply {
  /** Purchases since the supplier's last read, linked by code. Server only. */
  reservations?: { code: string; buy: string; at: number }[]
  originals?: import('./archive.ts').Original[]
  fileEvent?: { kind: 'supply_file_downloaded' | 'supply_file_mapped'; id: string; by: string; at: number; file: string }
  priceHoldPct?: number; missingHoldPct?: number; acceptFirstPrice?: boolean; heldPrices?: HeldPrice[]; heldPriceCount?: number; stopped?: Stopped[]
  id: string; name: string; /** Whose list: the row they are. */ seller: string; way: 'file' | 'link'; url?: string; currency: string; /** Which heading each part of a line stands under, once somebody said so. */ map?: SupplyMap
  /** Google Sheet live sync metadata when synced via service account (`google-sheets-sync.ts`). */
  sheetId?: string; tab?: string; headerRow?: number; decimalMark?: '.' | ','; pollIntervalMs?: number; lastChecksum?: string
  /** Last time automatic sync verified this source cleanly (including unchanged checksums). Never updated on error/no-key. */
  lastCheckedAt?: number
  /** Last time automatic sync attempted to poll this source, regardless of outcome. */
  lastAttemptAt?: number
  /** Explicit skip reason when an automatic Google Sheet check could not run. */
  lastSkipReason?: 'no_key' | 'invalid_key'
  /** It only says prices, never how many there are. */ prices?: boolean; /** Not looked at any more. */ off?: boolean; /** So many days after it was read it is old. Left out, never. */ days?: number
  lines: SupplyLine[]; /** When it was last read well. */ read?: number; reads: SupplyRead[]; changes: SupplyChange[]; /** Somebody asked for it to be read now. */ ask?: number; by: string; at: number
  /** It comes by itself, each morning or whenever it is sent: off until a person switches it on (`supply/hold.ts`). */ daily?: boolean; /** The end of the address it can be sent to, by a mail service or their own machine. */ drop?: string
  /** Who last set the address it comes from, or is sent to. Server only. */ feedBy?: string; /** What came last and looked wrong: it changes nothing until somebody says so. */ held?: SupplyHeld; /** How its lines become things of ours: the price, and whether their pictures may be used (`supply/make.ts`). */ makes?: SupplyMakes
  /** Supplier-scoped star-flag (⭐) learned classification rules (`supply/star-queue.ts`). */ starRules?: StarRule[]
  /** One-off audited star-flag resolutions on this list (`supply/star-queue.ts`). */ starResolutions?: StarResolution[]
  /** Non-empty malformed rows preserved during sheet read (`supply/star-queue.ts`). */ starMalformed?: StarMalformedRow[] }
export interface SupplyHeld { id: string; at: number; by: string; lines: SupplyLine[]; map: SupplyMap; currency: string; file?: string; odd?: number; prices?: true; checksum?: string }
/** Their price and so much on top, in hundredths of one percent and in cents, then up to the next price that ends so: 90 is 4.90. */
export interface SupplyMakes { percent?: number; plus?: number; end?: number; pictures?: true }
export type SupplyPart = 'code' | 'name' | 'bars' | 'model' | 'brand' | 'group' | 'colour' | 'size' | 'unit' | 'pack' | 'left' | 'state' | 'price' | 'sell' | 'due' | 'note' | 'picture' | 'video' | 'link' | 'origin' | 'warranty'
export type SupplyMap = Partial<Record<SupplyPart, string>>
/** `left` how many they have, when they say a number; `has`, when they only say whether; `said`, their own words for it. Prices are in whole cents of the list. */
export interface SupplyLine { seenAt?: number; code: string; name: string; bars?: string; model?: string; brand?: string; group?: string; colour?: string; size?: string; unit?: string; pack?: number; left?: number; has?: boolean; said?: string; price?: number; sell?: number; due?: string; note?: string; /** Where their picture of it stands. */ picture?: string; section?: string; video?: string; link?: string; origin?: string; warranty?: string; /** Their code, where several colours have the same one: `code` has the colour behind it then. */ of?: string; /** The same code in the same colour stood there again, and said something else. */ twice?: true }
export interface SupplyRead { fileId?: string; replaceList?: boolean; id: string; at: number; by: string; many: number; file?: string; /** Lines that could not be read whole. */ odd?: number; wrong?: string; /** It was held, and somebody has answered it. */ no?: true }
export interface SupplyChange { id: string; at: number; code: string; name: string; what: 'new' | 'gone' | 'back' | 'out' | 'left' | 'price' | 'due'; was?: number | string; now?: number | string }
export interface Pair { id: string; seller: string; code: string; steps: PairStep[]; by: string; at: number }
/** `held`: it is this thing. `kept`: looked at again, and it is. `refused`: it is not. `off`: no longer. `how` and `score` say what it was taken on. `batch` groups one bulk run so it can be undone together. `waiting`: carried over awaiting review under Doubt. */
export interface PairStep { id: string; to: 'held' | 'kept' | 'refused' | 'off'; row: string; by: string; at: number; how?: 'hand' | 'barcode' | 'model' | 'code' | 'name'; score?: number; /** What was wrong about it. */ why?: ('colour' | 'size' | 'kind' | 'model' | 'brand')[]; batch?: string; note?: string; undoes?: string; waiting?: true }
/** What the night prepared for one supplier (`supply/night.ts`): what to look at in the morning. It has changed no match and no price. */
export interface NightItem { code: string; /** It looks like one of ours; the match looks wrong since; nothing of ours is like it, and it is new. */ what: 'match' | 'doubt' | 'new'; row?: string; at: number }
export interface Night { id: string; seller: string; by: string; at: number; items: NightItem[]; /** Put aside, by code: who and when. */ later?: Record<string, { by: string; at: number }>; /** Proven matches taken by itself, where the house has said so. */ took?: { batch: string; n: number; at: number } }

/** "Xin bán": somebody who does not say what a code is asks for a line of a supplier that is none of ours yet to become a product (`supply/sell-ask.ts`). One for a line (its id is the line's), and no price in it:
 *  an owner or a deputy says yes, and it is made the way every product of a supplier's line is, or says no with a reason. `why` is what kept a yes from making it. */
export interface SellAsk { id: string; seller: string; code: string; name: string; state: 'open' | 'made' | 'refused'; by: string; at: number; row?: string; why?: string; decidedBy?: string; decidedAt?: number; note?: string }
export interface SupplierOfferSummary {
  seller: string; who: string; code: string; colour?: string
  left?: number; cents?: number; currency: string
  list: string; listName: string; readAt?: number; stale: boolean
  /** They have it, and say so of several colours together: whether this one is there has to be asked. */ ask?: true
}
export type SupplierAvailabilityEntry =
  | { hidden: true; orderable: boolean; stale?: true; ask?: true; readAt?: number }
  | {
      hidden: false; orderable: boolean; qty?: number; hasUnknownQty: boolean; readAt?: number
      staleOnly: boolean; staleQty?: number; staleHasUnknownQty: boolean; staleReadAt?: number
      sellers: string[]; lists: string[]; offers: SupplierOfferSummary[]
      /** Nobody is sure to have it, and somebody has one of its colours. */ ask?: true; askAt?: number
    }
export interface SupplierAvailability { hidden: boolean; now: number; rows: Record<string, SupplierAvailabilityEntry> }

export const supply = defineModuleKinds({
  id: 'supply',
  source: ({ get, raw }) => ({
    supplierShortage: () => get('/modules/supply/shortage'),
    supplierAvailability: () => get('/modules/supply/availability'),
    supplierBare: () => get('/modules/supply/bare'),
    supplierBareAsk: (body) => raw('/modules/supply/bare-ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    supplierFiles: (body) => raw('/modules/supply/files', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    supplierMatches: (body) => raw('/modules/supply/matches', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  }),
  page: { group: 'shelf', after: 'buying' },
  asks: true,
  kinds: {
    supply: kind<Supply>('rows'),
    pair: kind<Pair>('rows'),
    sellAsk: kind<SellAsk>('rows'),
    // Whoever sees the supplier's codes sees it (`said.ts`).
    night: kind<Night>(null),
  },
})

declare module '../base/kind.ts' {
  interface HouseFields {
    /** What we have none of is sold while a supplier has it, by their list of today (`supply/sells.ts`). Off unless somebody says so. */ sellsTheirs?: true
    /** How many days recent supplier matches stay in the quick-undo list (`supply/bulk.ts`). Default 7. */ matchRecentDays?: number
    /** Matches proven by a barcode or the maker's code are taken in the night, after a list was read (`supply/night.ts`). Off unless an owner says so. */ nightMatches?: true
  }
  interface RowFields {
    /** Sold while only a supplier has it, or never: said on the product, and it beats every rule (`supply/sells.ts`). */ theirs?: 'always' | 'never'
    /** The product this colour was parted from: it reads that one's supplier line for as long as it has none of its own (`supply/shares.ts`). */ colourOf?: string
  }
  interface SourceFields {
    supplierShortage?(): Promise<{ order: string; row: string; n: number }[]>
    supplierAvailability?(): Promise<SupplierAvailability>
    supplierBare?(): Promise<{ lines: import('./bare-types.ts').BareLine[] }>
    supplierBareAsk?(body: object): Promise<Response>
    supplierFiles?(body: object): Promise<Response>
    supplierMatches?(body: object): Promise<Response>
  }
}
