// origin: siso build. The kinds of data Outreach keeps (`chase`, `reach`, `optout`) and the tiny facts the first page needs.
import { defineModuleKinds, kind } from '../base/kind.ts'

/** A channel a message goes out on (`reach/`). */
export type ReachChannel = 'email' | 'whatsapp' | 'dm' | 'call'
export interface ChaseStep { id: string; waitDays: number; channel: ReachChannel; label: string; body: string; end?: true }
/** A reusable row of steps for reaching out (`reach/steps.ts`). */
export interface Chase { id: string; name: string; channel: ReachChannel; off?: boolean; dailyCap: number; steps: ChaseStep[]; by: string; at: number }
export type ReachState = 'open' | 'booked' | 'won' | 'lost' | 'stopped'
export type ReachWonAs = 'customer' | 'talent' | 'colleague'
/** One outreach touch, draft or reply. Kept append-only. */
export interface ReachPitch { id: string; at: number; by: string; channel: ReachChannel; step?: string; opener: string; words: string; draft?: string; status: 'draft' | 'sent' | 'reply' | 'later' | 'note'; watched?: number; until?: number }
/** Outreach state attached to an existing row in the customers/leads table (`id` is the `row` id). Never a second lead list. */
export interface ReachLead { id: string; state: ReachState; whose?: string; finder?: string; source?: string; zone?: string; zoneConfirmed?: boolean; quietFrom?: string; quietUntil?: string; chase?: string; stepAt?: number; paused?: 'replied' | 'stopped' | 'booked' | 'won' | 'manual'; snooze?: number; pitchSent?: number; pitchWatched?: number; handed?: { from: string; to: string; at: number; note: string }; callDay?: string; callAt?: number; callEnd?: number; callDone?: { at: number; by: string; outcome: 'good' | 'think' | 'no' | 'missed'; note: string }; won?: { as: ReachWonAs; at: number; by: string; refId: string }; log: ReachPitch[]; ver?: number; by: string; at: number }
/** Somebody who said no: never written to again, by anybody, on any channel. Enforced on the server (`reach/check.ts`). */
export interface Optout { id: string; keys: string[]; row?: string; name: string; channel: ReachChannel | 'any'; reason: string; by: string; at: number }

export const reach = defineModuleKinds({
  id: 'reach',
  page: { part: 'customers', few: true, group: 'sell', after: 'customers' },
  finds: true,
  kinds: {
    chase: kind<Chase>('customers'),
    reach: kind<ReachLead>('customers'),
    optout: kind<Optout>('customers'),
  },
})
