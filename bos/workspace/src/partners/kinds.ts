// origin: siso build. The kinds of data Partners keeps (`known`, `kit`, `query`) and the tiny facts the first page needs.
import { defineModuleKinds, kind } from '../base/kind.ts'

/** A person a partner registered ("I know somebody"), pointing at a customer row (`lead`), and opening a `reach` lead when that module is on. */
export interface Known { id: string; partner: string; lead: string; name: string; contact?: string; need?: string; knows: boolean; textOnly?: true; step: 'received' | 'talking' | 'bought' | 'closed'; until: number; steps: { to: Known['step']; by: string; at: number; note?: string }[]; by: string; at: number }
/** A piece of material on the partner shelf (`partners/`), sorted by moment, with an end date so nobody shares last year's price. */
export interface KitPiece { id: string; title: string; moment: 'before' | 'at' | 'after' | 'price'; kind: 'text' | 'post' | 'picture' | 'paper' | 'objections' | 'case'; body?: string; file?: string; doc?: string; until?: string; order?: number; by: string; at: number }
/** A questioned commission line ("This is not right"): pauses only that line on pay day, answer due in 5 days. */
export interface ShareQuery { id: string; partner: string; order: string; why: string; state: 'open' | 'answered' | 'resolved'; due: string; answer?: { words: string; by: string; at: number; deltaCents?: number }; by: string; at: number }

export const partners = defineModuleKinds({
  id: 'partners',
  page: { few: true, group: 'sell', after: 'reach' },
  asks: true,
  kinds: {
    known: kind<Known>('customers'),
    kit: kind<KitPiece>('marketing'),
    query: kind<ShareQuery>('orders'),
  },
})
