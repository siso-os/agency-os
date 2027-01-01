// origin: siso build. The kinds of data Checklists keeps (`list`, `round`) and the tiny facts the first page needs.
import type { Repeat } from '@siso-blocks/bos'
import { defineModuleKinds, kind, to } from '../base/kind.ts'

/** A list that comes round: opening up, closing, a weekly check. What is changed in it counts from the next round, never in one that was begun. */
export interface Step { id: string; words: string; help?: string
  /** What the person does: ticks it, or writes down a figure, one of some words, a line, a picture. */
  ask: 'tick' | 'number' | 'choice' | 'words' | 'photo'
  /** It may be left open. */
  free?: boolean
  unit?: string; /** Outside these a figure is wrong, and asks for a word about it. */ least?: number; most?: number; choices?: string[] }
export interface Checklist { id: string; name: string; icon: string; order: number; steps: Step[]; repeat: Repeat; /** The first day, "2026-12-23". */ start: string; /** To be finished by, "09:00". */ time?: string; /** Nobody named: everybody's. */ who: string[]; /** Everybody it is for does their own: one round for each of them on each day. */ each?: true; by: string; at: number; bin?: number
  /** The page it is done on: there it opens. */
  page?: string; /** As for a page: only these people see it. */ only?: string[] }
/** One time round. `id` is `${list}.${day}`, with `who` `${list}.${day}.${who}`, so making it twice makes one; one that nobody has begun is not kept, it follows from the list. */
export interface Round { id: string; list: string; day: string; who?: string; steps: Step[]; answers: Record<string, Answer>; at: number; /** When it was finished, and by whom. */ done?: number; by?: string; on?: { of: 'doc' | 'row' | 'person'; id: string } }
export interface Answer { value: unknown; by: string; at: number; note?: string }

export const checks = defineModuleKinds({
  id: 'checks',
  page: { part: 'checks', group: 'day', sideGroup: 'team', after: 'daily' },
  asks: true,
  finds: true,
  kinds: {
    list: kind<Checklist>('checks'),
    round: kind<Round>('checks', {
      href: (id, box) => {
        const round = box.one('round', id) as Round | undefined, list = round?.list ?? id.split('.')[0]!
        return to('checks', list, id.slice(list.length + 1))
      },
    }),
  },
})
