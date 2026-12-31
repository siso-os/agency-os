// origin: siso build. The kinds of data Coach keeps (`rubric`, `score`, `focus`, `practice`) and its tiny first-page metadata.
import { defineModuleKinds, kind } from '../base/kind.ts'

/** What good looks like for one kind of work (`coach/`): each line with what it is worth, and which one alone fails the whole. `miss`: what is said, kindly, to whoever missed it. */
export type RubricFor = 'talk' | 'call' | 'sale' | 'show' | 'guest'
export interface RubricLine { id: string; words: string; worth: number; miss: string; fails?: true }
/** Changing its lines makes a new version; the one before is kept, since an old score speaks of it. */
export interface Rubric { id: string; name: string; fit: RubricFor; lines: RubricLine[]; version: number; before?: { version: number; lines: RubricLine[] }[]; off?: true; by: string; at: number }
/** One line of a score. `ok` left out: it did not come up. `at`: the exact place, a turn of the talk or a moment of the film in milliseconds. `unsure`: an agent could not tell. */
export interface ScoreLine { ok?: boolean; why?: string; at?: string; unsure?: true }
export type ScoredOf = 'thread' | 'call' | 'practice' | 'file' | 'seen'
/** One look by one person or agent (`judge`) at one piece of somebody's work. Until it is `done` it is the judge's own. An agent's never counts. `twice`: a second look that measures the lines and not the person;
 *  `again`: the person asked for it, and it stands instead. What `who` answers is written here and nothing else changes. */
export interface Score { id: string; on: { of: ScoredOf; id: string; name?: string }; who: string; judge: string; rubric: string; version: number; lines: Record<string, ScoreLine>; how?: 'twice' | 'again'; done?: number; /** They have read it. */ seen?: number; said?: { words: string; at: number }; /** How they would say it now, by line. */ better?: Record<string, string>; asks?: { why: string; at: number }; by: string; at: number }
/** The one thing somebody works on now. `words`: a kind sentence. `lesson`: a page that shows how. `until`: when it is looked at again. */
export interface Focus { id: string; who: string; rubric: string; line: string; words: string; from?: string; lesson?: string; until: string; over?: { at: number; by: string; better: boolean }; by: string; at: number }
export interface PracticeSaid { id: string; by: 'them' | 'me'; words: string; at: number }
export interface PracticeMark { id: string; at: number; words: string }
/** Something practised that was sent to be looked at: a talk with somebody who was played, or a film of oneself with the marks that were pressed. Nothing is here before it is sent. */
export interface Practice { id: string; who: string; rubric: string; name: string; how: 'talk' | 'film'; said?: PracticeSaid[]; film?: string; marks?: PracticeMark[]; long: number; by: string; at: number }

export const coach = defineModuleKinds({
  id: 'coach',
  page: { part: 'checks', few: true, group: 'team', after: 'talent' },
  asks: true,
  finds: true,
  kinds: {
    rubric: kind<Rubric>('checks'),
    score: kind<Score>('checks'),
    focus: kind<Focus>('checks'),
    practice: kind<Practice>('checks'),
  },
})
