// origin: siso build. The kinds of data Screens keeps (`screen`, `part`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { Drawn, Question, Test } from '../base/model.ts'

/** A page of the app that somebody said in a sentence: `screens/read.ts` makes parts of the words. Nobody in `who`: for everybody. */
export interface Screen { id: string; name: string; icon: string; order: number; ground?: string; who?: string[]; /** It stands in the bar at the top, for whom it is. */ top?: boolean; /** An agent made it, and nobody has opened it to the others yet: only whoever made it and the owners see it. */ draft?: boolean; by: string; at: number }
/** One part of a screen. `wide` is of twelve, `tall` stands as high as two low ones. */
export interface Part { id: string; screen: string; order: number; what: PartOf; wide: number; tall?: boolean; /** Somebody has drawn its height: it keeps it, however little is on it. */ set?: boolean; by: string; at: number }
export type RowsAs = 'queue' | 'tickets' | 'board' | 'calendar' | 'gallery' | 'timeline' | 'grid'
export type PartOf =
  | { is: 'rows'; table: string; as: RowsAs; tests: Test[]; sort?: { field: string; down?: boolean }; group?: string }
  /** The row somebody has picked in the rows of this table on the same screen. */
  | { is: 'picked'; table: string }
  | { is: 'number'; ask: Question; as?: Drawn }
  | { is: 'form'; table: string }
  | { is: 'talk'; room: string } | { is: 'round'; list: string } | { is: 'page'; doc: string }
  /** Who is at work, what is on today, what waits for whoever looks, which customers wait. */
  | { is: 'team' } | { is: 'today' } | { is: 'asks' } | { is: 'waits' }
  | { is: 'words'; words: string }
  | { is: 'press'; words: string; does: Press }
/** What one press does. */
export type Press = { way: 'row'; table: string; set?: Record<string, unknown> } | { way: 'say'; room: string; words: string } | { way: 'go'; to: string } | { way: 'clock' }

export const screens = defineModuleKinds({
  id: 'screens',
  page: { part: 'screens', group: 'keep', after: 'boards' },
  asks: true,
  finds: true,
  kinds: {
    screen: kind<Screen>('screens', { href: (id) => to('screens', id) }),
    part: kind<Part>('screens'),
  },
})
