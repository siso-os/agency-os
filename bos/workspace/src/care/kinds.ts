// origin: siso build. The kinds of data Safety keeps (`guard`, `incident`) and its tiny first-page metadata.
import { defineModuleKinds, kind, to } from '../base/kind.ts'

/** What about somebody must never leave the house (`care/private.ts`). `whole`: only all of it, because a part of it is a word of every day. */
export type SealedSort = 'street' | 'name' | 'family' | 'school' | 'car' | 'number' | 'account' | 'other'
export interface Guarded { id: string; sort: SealedSort; text: string; whole?: true; by: string; at: number }
/** The sealed list of one person, by their id, or of the house (`house`). Nobody reads it but them and the one who keeps it. */
export interface Guard { id: string; things: Guarded[]; by: string; at: number }
/** What was seen in what somebody wrote (`care/signs.ts`). `hush`: tell nobody, last chance. `private`: they said something from the sealed list. */
export type CareSign = 'threat' | 'demand' | 'knows' | 'private' | 'code' | 'pay' | 'hush'
export type CareTask = 'block' | 'proof' | 'platform' | 'police' | 'after'
export type CareDid = 'called' | 'again' | 'signs' | 'seen' | 'coming' | 'there' | 'wrote' | 'mistake' | 'closed' | CareTask
/** One thing that happened. Nothing here is changed later: what was wrong is answered by a new one. `until`: when they said they would be there. */
export interface CareStep { id: string; at: number; by: string; did: CareDid; words?: string; until?: number }
/** Somebody needs somebody. `who`: whom it is about. `proof`: what was written to them, as it stood and when. */
export interface Incident { id: string; how: 'button' | 'signs' | 'person'; who: string; thread?: string; called: string[]; steps: CareStep[]; signs?: CareSign[]; proof?: { id: string; at: number; from: string; words: string }[]; /** Only practised. */ drill?: true; /** The page they pressed it on. */ page?: string; closed?: number; by: string; at: number }

export const care = defineModuleKinds({
  id: 'care',
  page: { few: true, always: true, group: 'self', sideGroup: 'sell', after: 'partners' },
  asks: true,
  finds: true,
  kinds: {
    guard: kind<Guard>(null),
    incident: kind<Incident>(null, { href: (id) => to('care', 'case', id) }),
  },
})
