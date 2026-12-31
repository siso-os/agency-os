// origin: siso build. The kinds of data Quests keeps (`quest`, `questdone`, `questswap`, `treat`) and its tiny first-page metadata.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { DayPart } from '../base/model.ts'

/** Something worth doing (`quests/`): for whom, how often, how many, and what counts it. `minutes`: how long the whole of it usually takes, which is what it is worth. */
export interface Quest { id: string; name: string; about?: string; for: QuestFor; per: QuestPer; need: number; counts: QuestCounts; minutes: number; /** The shape that is cut into its paper (`cuts.ts`), where whoever made it chose one. */ cut?: string; /** The first day it is there, and the last. */ from: string; until?: string; /** Taken out: nobody gets it any more, and what was done stays. */ off?: number; by: string; at: number }
export type QuestPer = 'day' | 'week' | 'month' | 'once'
/** Nothing said is everybody. Said together, all of it has to hold: "nights on the front desk". */
export interface QuestFor { /** A team by its name, as people carry it. */ team?: string; /** A department by its id. */ dept?: string; /** Whoever has a shift that begins then. */ part?: DayPart; who?: string[] }
/** The app counts it itself, or it is shown and somebody looks at it. */
export type QuestCounts = { by: 'app'; what: QuestWork; /** An answer counts within so many minutes. */ within?: number } | { by: 'eye' }
export type QuestWork = 'task' | 'check' | 'answer' | 'line' | 'order' | 'cover' | 'thanks' | 'clean' | 'show' | 'reach' | 'known' | 'handover' | 'commission'
/** One quest, done by one person in one round of it (`round`: a day, the Monday of a week, a month, "once"). What it gave stands here and never changes. */
export interface QuestDone { id: string; quest: string; name: string; who: string; team?: string; round: string; /** The day and the moment it was done. */ on: string; at: number; points: number; parts: QuestPart[]
  /** counted: by the app. shown: somebody has to look. again: not yet, and `said` says why. */
  state: 'counted' | 'shown' | 'yes' | 'again'; proof?: QuestProof[]; said?: string; seen?: { by: string; at: number } }
export interface QuestPart { what: 'time' | 'kept'; points: number; minutes?: number }
/** `file`: a picture, kept as a file that only they and whoever looks after them can open. */
export interface QuestProof { id: string; file?: string; link?: string; words?: string }
/** One quest of a day changed for another. Only whoever did it sees it; its id is the day and the person, so there is one a day. */
export interface QuestSwap { id: string; who: string; day: string; out: string; in: string; at: number }
/** Something small of the shelf (`GameRules.shelf`), asked for with points. What it was called and cost then stands here. */
export interface Treat { id: string; who: string; of: string; name: string; points: number; at: number; words?: string; answer?: { by: string; at: number; yes: boolean; words?: string }; /** Given is theirs until this moment, when they used it. */ used?: number }

export const quests = defineModuleKinds({
  id: 'quests',
  page: { few: true, group: 'team', after: 'wins' },
  asks: true,
  finds: true,
  kinds: {
    quest: kind<Quest>(null, { href: () => to('quests') }),
    questdone: kind<QuestDone>(null, {
      href: (id, box) => to('quests', ...((box.one('questdone', id) as QuestDone | undefined)?.who !== box.me ? ['look'] : [])),
    }),
    questswap: kind<QuestSwap>(null),
    treat: kind<Treat>(null, { href: () => to('quests', 'shop') }),
  },
})
