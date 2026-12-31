// origin: siso build. What Revenue share keeps (`sharesale`, `fxrate`, `shareinvoice`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'

/** One line of a client's ledger: a sale of theirs we have a share in. `net` is in the smallest unit of its money. `claim`: it was a sale claim somebody said yes to. */
export interface ShareSale { id: string; client: string; on: number; currency: string; net: number; words: string; state: 'settled' | 'pending' | 'refunded' | 'voided'; claim?: string; by: string; at: number }
/** What one of `from` was worth in `into`, as it was written ("1.0825"), when, and who says so. It never changes: a new day is a new one. */
export interface FxRate { id: string; from: string; into: string; rate: string; asOf: number; source: string; by: string; at: number }
export interface ShareLine { sale: string; on: number; currency: string; net: number; converted: number; share: number; words?: string; fx?: string }
/** An invoice for our share of one client's sales from `from` until just before `until`. Worked out by the rules and never typed; what it stands on is kept in it. */
export interface ShareInvoice { id: string; client: string; from: number; until: number; currency: string; bps: number; gross: number; share: number; lines: ShareLine[]; /** `auto`: fetched for that day, not typed. */ rates: { id: string; from: string; into: string; rate: string; asOf: number; source: string; auto?: true }[]; state: 'issued' | 'paid' | 'void'; closed?: { by: string; at: number; why?: string }; by: string; at: number }

export const revshare = defineModuleKinds({
  id: 'revshare',
  page: { few: true, group: 'purse', after: 'claims' },
  kinds: {
    sharesale: kind<ShareSale>('bills', { href: () => to('revshare', 'sales'), name: (one) => one.words }),
    fxrate: kind<FxRate>('bills', { href: () => to('revshare', 'rates'), name: (one) => `${one.from}/${one.into}` }),
    shareinvoice: kind<ShareInvoice>('bills', { href: (id) => to('revshare', id) }),
  },
})
