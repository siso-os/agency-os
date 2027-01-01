// origin: siso build. The kinds of data How we do it keeps (`amend`) and the tiny facts the first page needs.
import { defineModuleKinds, kind } from '../base/kind.ts'

/** A change to a guide (`ways/`), proposed by somebody who reads it, until whoever writes it says yes or no. */
export interface Amend { id: string; doc: string; title: string; body: unknown[]; note?: string; by: string; at: number; from: number; state: 'draft' | 'open' | 'yes' | 'no' | 'back'; said?: { by: string; at: number; why?: string; /** Laid over a page that had moved since. */ over?: true }; guide?: string }

export const ways = defineModuleKinds({
  id: 'ways',
  page: { group: 'team', after: 'daily', aside: true },
  asks: true,
  kinds: {
    amend: kind<Amend>(null),
  },
})
