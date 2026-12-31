// origin: siso build. The kinds of data Rota keeps (`post`, `duty`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { Tone } from '../base/model.ts'

/** What somebody is on a shift as: Bar, Till, Ward 3. `who` can do it; nobody named, anybody can. */
export interface Post { id: string; name: string; tone: Tone; order: number; who: string[]; by: string; at: number; bin?: number
  /** How many it takes in a usual week, and on single days ("2026-12-23") in place of that. */
  needs: Need[]; dates?: Record<string, Need[]> }
/** "Fri 18:00 to 23:00: 2". 1 is Monday; an end that is not after the start is the next morning. */
export interface Need { id: string; days: number[]; from: string; until: string; many: number }
/** Work that is planned: who, from when, until when. Time on the clock is a `Shift`. Without `who` it is open to whoever can. */
export interface Duty { id: string; who?: string; start: number; end: number; post?: string; place?: string; note?: string; by: string; at: number
  /** As everybody was told it: nobody sees more of it who does not plan (`rota/who.ts`). Left out, it is a draft. */
  told?: Told
  /** Taken out, and they have not been told yet. */
  off?: boolean
  /** Whose it was before somebody stepped in, this once: a copy of the week gives it back to them. */
  for?: string
  give?: Give }
export type Told = Pick<Duty, 'who' | 'start' | 'end' | 'post' | 'place' | 'note' | 'at'>
/** `by` cannot, or would rather not; nobody there, it was open. `to`: only this one is asked. `taker` would do it, and whoever plans has the last word. */
export interface Give { by?: string; at: number; cant?: boolean; why?: string; to?: string; taker?: string; /** What a rule says against the taker. */ wrong?: Wrong }
export type Wrong = 'off' | 'asked' | 'twice' | 'rest' | 'busy' | 'hours' | 'cannot' | 'holiday'

export const rota = defineModuleKinds({
  id: 'rota',
  page: { part: 'plan', group: 'team', after: 'coach' },
  asks: true,
  kinds: {
    post: kind<Post>('plan'),
    duty: kind<Duty>('plan', { href: (id) => to('rota', 'at', id) }),
  },
})
