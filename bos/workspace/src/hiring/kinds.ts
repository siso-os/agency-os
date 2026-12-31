// origin: siso build. Hiring: the jobs that are open, and everybody who applied for one, step by step until they start or are told no. Browser-safe, zero React/server imports.
import { defineModuleKinds, kind, to, type Lang } from '../base/kind.ts'

export type WorkAs = 'full' | 'part' | 'hours' | 'free' | 'learn'
export const WORK_AS: readonly WorkAs[] = ['full', 'part', 'hours', 'free', 'learn']
export type PayPer = 'hour' | 'month' | 'year'
/** Something whoever applies is asked. `must`: it does not go without. */
export interface JobAsk { id: string; words: string; as: 'line' | 'text' | 'yes'; must?: true }
export interface JobStep { id: string; name: string }
/** A job. The words about it are a page in Docs for each language; it stands on the web while `on`. */
export interface Opening {
  id: string; title: string; slug: string; on: boolean; work: WorkAs; where?: string; /** From anywhere. */ far?: true
  /** In cents of the house's money. `hidden`: only we see it. */
  pay?: { from?: number; to?: number; per: PayPer; hidden?: true }
  docs: Partial<Record<Lang, string>>; asks: JobAsk[]; steps: JobStep[]
  /** Whoever looks after it, and who else may read of the people. Nobody but them and the owners does. */
  lead: string; team?: string[]
  /** The last day somebody may apply, "2027-01-20". */ until?: string
  /** Since when nobody is looked for any more. */ shut?: number
  by: string; at: number
}
/** What one of us thinks of them, one to five. */
export interface HopefulMark { stars: number; words?: string; at: number }
export type LetterIs = 'got' | 'meet' | 'no' | 'yes' | 'free'
/** Words to them. The server mails it and writes down when it went; `hand`: one of us sent it another way. */
export interface HopefulLetter { id: string; is: LetterIs; head: string; words: string; by: string; at: number; went?: number; hand?: true; /** It cannot go there: the address is wrong, or they asked for no more mail. */ not?: 'address' | 'stopped' }
/** Somebody who applied. Only whoever looks after the job and the owners read this, never an agent. */
export interface Hopeful {
  id: string; opening: string; name: string; email?: string; phone?: string; words?: string; answers?: Record<string, string>; files?: string[]
  /** One of the job's steps. */ step: string
  /** `first`: the day they begin. A yes without `person` waits for an owner to let them in. */ end?: { is: 'yes' | 'no' | 'away'; at: number; by: string; why?: string; first?: string }
  past?: { step: string; at: number; by: string }[]; marks?: Record<string, HopefulMark>; letters?: HopefulLetter[]
  /** The time in the calendar we meet at. */ day?: string
  /** They said we may keep it for another job. */ keep?: true
  /** Who works here now because of it. */ person?: string
  /** How they found it. */ came?: string
  /** The language they wrote to us in. */ lang?: Lang
  /** `''`: they wrote in by themselves. */ by: string; at: number
}

export const hiring = defineModuleKinds({
  id: 'hiring',
  page: { few: true, group: 'team', after: 'people' },
  asks: true,
  finds: true,
  kinds: {
    opening: kind<Opening>(null, { href: (id) => to('hiring', id), name: (one) => one.title }),
    hopeful: kind<Hopeful>(null, { href: (id) => to('hiring', 'who', id), name: (one) => one.name }),
  },
})
