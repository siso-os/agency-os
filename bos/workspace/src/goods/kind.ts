// origin: siso build. Kinds owned by Goods (Products): imports (haul), barcode scans, competitor prices (rival), price tags, external stalls, and waitlists.
import type { Offer } from './offers.ts'
import { defineModuleKinds, kind, type Lang } from '../base/kind.ts'

/** One file of products brought in (goods/file.ts): what each line changed, what stood there before, and whether the whole of it was taken back. */
export interface Haul { partial?: {rows:string[];at:number;by:string}[]; addedLabels?: import('./gaps.ts').Approved[]; gaps?: string; id: string; file: string; table: string; lines: { row: string; made?: true; was: Record<string, unknown>; now: Record<string, unknown>; /** Its number in the system it came from. */ key?: string; /** What stood there for fields that were left as they are here. */ saw?: Record<string, unknown>; /** How the row stood before. */ had?: { at: number; by: string; done?: number; bin?: number }; /** Gone from the old system, and taken away here by a yes. */ binned?: true }[]; by: string; at: number; /** Runs with the same word here were one step, and go back as one. */ with?: string; /** Until then it can be taken back. Left out: for good. */ until?: number; /** Its table was made for it. */ fresh?: true; back?: { at: number; by: string; n: number }
  /** The old system it came from, its column with the numbers of its own, and which column went to which field: the next sheet from there is read the same way. */ source?: string; own?: string; to?: Record<string, string>; /** Choices a field got for it. */ grew?: Record<string, string[]>
  /** Conversion proof kept beside the run: unmapped columns and money totals (source vs landed, in minor units). */ proof?: { leftColumns?: string[]; money?: { field: string; name: string; currency: string; sourceCents: number; landedCents: number; diffCents: number; /** Of the difference: in lines that stayed out, and in what was kept as it is here. */ outCents?: number; keptCents?: number; /** What the file itself says it adds up to. */ toldCents?: number }[]; /** Why the sums need not agree, in the words of whoever brought it in. */ why?: string; /** Lines that stayed out. */ out?: number } }
/** What was scanned against a paper that waits for its goods (`store/against.ts`): `id` is `${of}.${doc}`, with `.in` for a load that arrives. Closed once
 *  the paper went on, with what differed. */
export interface Scan { id: string; of: 'buy' | 'slip' | 'order'; doc: string; scans: { id: string; row: string; n: number; by: string; at: number }[]; by: string; at: number; done?: { by: string; at: number; off: { row: string; words: string; want: number; n: number }[] } }
/** One of our things at another shop (`goods/others.ts`): where it stands there, what they call it, and what they asked on the days somebody looked.
 *  When `house.rivalFetch.on` is true, the server checks rival links daily (`prices/fetch.ts`). Failures never overwrite `seen`; they are kept on `failed`. */
export interface Rival { position?: import('../prices/alerts.ts').PositionState; variant?: string; tier?: 'daily' | 'weekly' | 'monthly'; id: string; row: string; shop: string; url?: string; /** What they call it, and their code for it: read against ours. */ title?: string; code?: string
  /** Somebody looked, and it is the same as ours, or it is not. */ said?: { same: boolean; by: string; at: number }; /** Carried over as awaiting human review (`needs_review`); never counts toward pricing until confirmed. */ needsReview?: true; seen: RivalSeen[]; /** Last failed fetch attempt. `lastOk` preserves the newest good reading time so UI shows "not read since <date>". */ failed?: { at: number; reason: string; lastOk?: number }; by: string; at: number }
/** `cents` left out: they had none that day. */
export interface RivalSeen { newLink?: true; cents?: number; currency: string; at: number; by: string }
/** What went on paper as price tags, in one go: what each said, and how many. It is never written over; the next print stands after it.
 *  `had`: nothing was printed, the shelves carried these already when somebody began to count. */
export interface PriceTag { id: string; table: string; /** The column the price was read from. */ price: string; lines: TagLine[]; had?: true; by: string; at: number }
export interface TagLine { row: string; cents: number; n: number }
/** Another shop our goods go out to (`goods/stalls.ts`). `way`: `feed`, it reads them at an address of ours with `key` in it; else a way out a block brought.
 *  `keep`: so many of each are held back. `price`: the place whose price it gets; left out, the one over the counter. `read` and `went` are the server's. */
export interface Stall {
  sync?: { shop?: string; revision: string; prices: boolean; stock: boolean; by: string; test?: { code: string; cents: number; expires: number; state: 'pending' | 'verified' | 'failed' } }
  id: string; name: string; way: string; key: string; on: boolean; keep: number; price?: string; by: string; at: number; read?: number; went?: { at: number; n: number; wrong: number; /** So many times in a row nothing got through at all. */ mute?: number } }
/** Somebody who wants to hear when a thing is back (`goods/back.ts`). `thing`: its row. `yes`: when they said so. `due`: since when it is their turn. */
export interface Wait { id: string; thing: string; n: number; who: { name: string; phone?: string; email?: string }; /** Their page. */ row?: string; thread?: string; from: 'web' | 'till' | 'chat'; lang: Lang; yes: number; by: string; at: number; due?: number; told?: { at: number; how: 'mail' | 'sms' | 'talk' | 'hand'; by: string }; off?: { at: number; by: string } }

/** Per-category minimum markup % over buying cost, kept on House (`goods/margin.ts`). */
export interface MarginFloors {
  /** Default minimum markup % over buying cost when no category rule matches. Default 15. */
  defaultPct: number
  /** Category id or folded label -> minimum markup % over buying cost. */
  byCategory: Record<string, number>
  /** Days before a waiting supplier retail price is flagged overdue. Default 3. */
  overdueDays?: number
  /** A price under its margin is marked as low and nobody is stopped. Without it only an owner gets under, and says why. */
  warns?: boolean
}
/** A supplier's suggested retail price held back until an owner/approver says yes (`goods/price-wait.ts`). */
export interface PriceWait {
  at: number
  by: string
  supplierRetail: number
  currency: string
  cost?: number
  provisional?: number
  seller?: string
  code?: string
}
export interface PriceWaitDismissed { seller: string; code: string; cents: number; by: string; at: number }
/** Web article status kept on a product row for staff own-AI article queue and batch updates. */
export interface ArticleState { state: 'writing' | 'done' | 'not_needed'; link?: string; writer?: string; day?: string }
/** A product data issue flagged for review without altering live prices or stock. */
export interface DataIssue { id: string; kind: string; note: string; by: string; at: number; open: boolean }
/** A staff selling note on a product (`key_ban`, `cau_hoi`, `kinh_nghiem`, `usp`, `cong_thuc`). Author stays private to own-AI reads. */
export interface SellingNote { id: string; kind: 'key_ban' | 'cau_hoi' | 'kinh_nghiem' | 'usp' | 'cong_thuc'; body: string; helpful?: number; day: string; by?: string; hidden?: boolean }

export const goods = defineModuleKinds({
  id: 'goods',
  source: ({ raw }) => ({
    priceWait: (body) => raw('/modules/goods/price-wait', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  }),
  page: { group: 'shelf', sideGroup: 'shelf', after: '^' },
  kinds: {
    productRun: kind<import('./receipt.ts').ProductRun>(null),
    priceRun: kind<import('../prices/batch.ts').PriceRun>(null),
    factOffer: kind<Offer>(null),
    factNight: kind<import('./night-facts.ts').FactNight>(null),
    haul: kind<Haul>(null),
    scan: kind<Scan>(null),
    rival: kind<Rival>('rows'),
    tag: kind<PriceTag>('rows'),
    stall: kind<Stall>('outside'),
    wait: kind<Wait>('customers'),
  },
})

/** Opt-in daily rival price fetching (`prices/fetch.ts`). Strictly OFF unless `on === true`. */
export interface RivalFetchConfig {
  on?: boolean
  maxPerHost?: number
  minDelayMs?: number
  lastRunAt?: number
  /** Last time a fetch pass succeeded (`ok` or `partial`). Never overwritten on failure or skip. */
  lastWorkAt?: number
  lastStatus?: 'ok' | 'partial' | 'failed'
  lastReason?: 'ok' | 'partial' | 'failed' | 'off' | 'empty' | 'zero_egress' | 'error'
  lastError?: string
  lastChecked?: number
  lastFailed?: number
}

export type RivalSearchReason = 'shop_minh' | 'trung_shop' | 'khac_sp' | 'khong_ma' | 'khong_gia' | 'het_hang' | 'tin_thap'
export type RivalSearchOutcome = 'ok' | 'rong' | 'lac_de' | 'tu_choi' | 'loi'

/** Opt-in daily search-rank pass (`prices/search.ts`). Strictly OFF unless `on === true`, search env is set, and `ownDomains` is non-empty. */
export interface RivalSearchConfig {
  on?: boolean
  ownDomains?: string[]
  engines?: string[]
  dailyCap?: number
  perRun?: number
  minGapS?: number
  restHours?: number
  dailyDefault?: number
  restingEngines?: Record<string, number>
  askedDay?: string
  askedCount?: number
  lastAskedAt?: number
  lastRunAt?: number
  /** Last time a search pass succeeded (`ok` or `partial`). Never overwritten when offline or failed. */
  lastWorkAt?: number
  lastStatus?: 'ok' | 'partial' | 'skipped_offline' | 'failed'
  lastReason?: 'ok' | 'partial' | 'skipped_offline' | 'failed' | 'off' | 'no_domains' | 'no_source' | 'zero_egress' | 'error'
  lastError?: string
  lastStop?: 'cap' | 'resting' | 'refused' | 'source_down' | 'timeout' | null
}

/** One ranked organic result kept from the newest answered search pass (`<= 10` per product). */
export interface RivalSearchResult {
  rank: number
  domain: string
  title: string
  url: string
  price?: number
  compareAt?: number
  available?: boolean | null
  counted: boolean
  reason?: RivalSearchReason | null
  flags?: string[]
  engine: string
  method?: string
  confidence?: 'high' | 'low'
  at: number
}

/** Compact snapshot kept for day-ago and week-ago comparisons. */
export interface RivalSearchSnapshot {
  at: number
  engine?: string
  outcome: RivalSearchOutcome
  ownRank: number | null
  low: number | null
  mid: number | null
  high: number | null
  shops: number
  low5: number | null
  high5: number | null
  shops5: number
  low10: number | null
  high10: number | null
  shops10: number
}

/** Search-pass state carried on one product row. Off-topic/empty/refused replies never overwrite `results` or `lastOkAt`. */
export interface RivalSearchRow {
  key?: boolean
  query?: string
  code?: string
  lastAskedAt?: number
  lastOutcome?: RivalSearchOutcome
  lastEngine?: string
  lastOkAt?: number
  results?: RivalSearchResult[]
  history?: RivalSearchSnapshot[]
  ask?: { by: string; at: number }
}

/** One historical human decision carried from the old match review log (`dt_quyet_dinh`). */
export interface RivalDecision {
  shop: string
  kind: 'pick' | 'not_sold' | 'manual_url'
  rank?: number
  systemState?: string
  systemUrl?: string
  chosenUrl?: string
  by: string
  at: number
}

declare module '../base/kind.ts' {
  interface HouseFields {
    /** Lowest markup % over buying cost per category (`goods/margin.ts`). */
    marginFloors?: MarginFloors
    /** Opt-in daily rival price fetching; read and show only, never changes selling prices. */
    rivalFetch?: RivalFetchConfig
    /** Opt-in daily search-rank pass; read and show only, never changes selling prices. */
    rivalSearch?: RivalSearchConfig
  }
  interface RowFields {
    /** Per-product override of the category minimum margin % over buying cost (`goods/margin.ts`). */
    marginFloorPct?: number
    /** Supplier retail price waiting for owner/approver yes before becoming our selling price (`goods/price-wait.ts`). */
    priceWait?: PriceWait
    /** Previous waiting record kept on the row when approved, so batch undo restores it. */
    priceWaitFrom?: { runId: string; was?: PriceWait }
    /** Supplier retail quotes explicitly dismissed ("keep our price") so they do not reappear unchanged. */
    priceWaitDismissed?: PriceWaitDismissed[]
    /** Web article progress (`writing`, `done`, `not_needed`). */
    article?: ArticleState
    /** Flagged data problems waiting for review. */
    dataIssues?: DataIssue[]
    /** Staff selling notes (keys, FAQs, order lessons, USPs, content formulas). */
    sellingNotes?: SellingNote[]
    /** Search-rank pass readings and manual ask state (`prices/search.ts`). */
    rivalSearch?: RivalSearchRow
    /** Historical human match review decisions carried from the old database. */
    rivalDecisions?: RivalDecision[]
  }
  interface SourceFields {
    priceWait?(body: object): Promise<Response>
  }
}
