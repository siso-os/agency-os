// origin: siso build. The kinds of data Cases keeps (`flow`, `case`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { Answer, Step } from '../checks/kinds.ts'

/** One step of work that goes from hand to hand. `who`: people, `@role`, `*owners`, `*opener`, `*above`; nobody named is everybody. `fill`: what has to be
 *  written down in it. `yes`: somebody says yes or no to what was done before it. `beside`: open at the same time as the one before. */
export interface FlowField extends Step {
  personal?: boolean
  sendToAi?: boolean
  format?: 'money' | 'date'
}
export interface LateRule { /** Minutes past the due time. */ after: number; tell: 'holder' | '*above' | '*owners' | '*opener'; takeover?: string }
export interface FlowStep { late?: LateRule; personal?: boolean; sendToAi?: boolean; returnToLastDoer?: boolean; id: string; words: string; help?: string; who: string[]; /** To be finished in so many hours. */ hours?: number; fill: FlowField[]; yes?: boolean; beside?: boolean }
/** Work that always goes the same way, written down once (`flow/run.ts`). `opens`: who may begin one, everybody when it is empty. */
export interface Flow { id: string; name: string; icon: string; order: number; line?: string; steps: FlowStep[]; opens: string[]; by: string; at: number; bin?: number }
/** One piece of such work. It keeps the steps as they were when it began. Where it stands follows from `trail`, which is only added to. */
export interface Case { id: string; flow: string; name: string; steps: FlowStep[]; /** What it is about. */ on?: { of: 'row' | 'order' | 'person' | 'thread'; id: string }; trail: CaseDeed[]; /** What is filled in but not finished, by step and how often that was open. */ drafts?: Record<string, Record<string, Answer>>; by: string; made: number; at: number }
/** Took a step, passed it on to somebody, took it over from somebody, gave it back, finished it, said yes or no to it; or stopped all of it. */
export interface CaseDeed { attempt?: number; stage?: number; id: string; did: 'late' | 'take' | 'hand' | 'over' | 'free' | 'done' | 'yes' | 'no' | 'stop'; step?: string; by: string; at: number; why?: string; /** Whom it was taken from. */ from?: string; /** Whom it was passed on to. */ to?: string; answers?: Record<string, Answer> }

export const flow = defineModuleKinds({
  id: 'flow',
  page: { part: 'checks', group: 'day', sideGroup: 'team', after: 'checks' },
  asks: true,
  finds: true,
  kinds: {
    flow: kind<Flow>('checks'),
    case: kind<Case>('checks', { href: (id) => to('flow', id) }),
  },
})
