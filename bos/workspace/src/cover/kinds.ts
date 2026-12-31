// origin: siso build. The kinds of data Shift desk keeps (`desk`, `cover`, `handover`) and the tiny facts the first page needs.
import { defineModuleKinds, kind } from '../base/kind.ts'
import type { Hours, ShiftKey, Tone, Wire } from '../base/model.ts'

/** An account we answer for on the shift desk: a brand, a shop, a talent or a customer. Points at them instead of copying. */
export interface Desk { id: string; name: string; /** Which account somebody means who writes: what stands behind `to=` in the address of the chat, the number of ours they wrote to, a word in how they begin. */ link?: string; number?: string; words?: string[]; of?: { of: 'person' | 'row'; id: string }; /** The wires its customers write on. */ channels: Wire[]; /** How it speaks, in three sentences. */ voice: string; /** Words it never says. */ never: string[]; /** Who answers for all of it. */ lead: string; /** When it must be covered, and how fast we promise to answer. */ hours: Hours; /** Who may be put on it. */ knows: string[]; tone?: Tone; off?: boolean; by: string; at: number }
/** Who answers for one desk on one day and shift. */
export interface CoverSlot { id: string; day: string; shift: ShiftKey; desk: string; who?: string; by: string; at: number }
/** One talk that goes over: what they were promised, since when they wait, what was said last, and whose it is from then on. `kept`: the promise is done. */
export interface HandoverItem { id: string; thread: string; desk?: string; owner?: string; promised?: string; waits?: number; said?: string; kept?: boolean }
/** What one shift leaves for the next. Once it is sent nothing in it changes; each reader ticks what they have read, by the id of the talk or `note`. */
export interface Handover { id: string; day: string; shift: ShiftKey; from: string; to: string[]; accounts: string[]; open: HandoverItem[]; note: string; sent?: number; read?: Record<string, Record<string, number>>; by: string; at: number }

export const cover = defineModuleKinds({
  id: 'cover',
  page: { part: 'plan', few: true, group: 'sell', after: 'care' },
  asks: true,
  kinds: {
    desk: kind<Desk>('customers'),
    cover: kind<CoverSlot>('plan'),
    handover: kind<Handover>('customers'),
  },
})
